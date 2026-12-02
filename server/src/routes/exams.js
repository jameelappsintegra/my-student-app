// Exams: the subjects of each class, exam timetables (papers with date,
// time, room and maximum marks) and hall tickets.
const router = require("express").Router();
const { z } = require("zod");
const db = require("../db");
const { validate, validateId } = require("../middleware/validate");
const { requirePermission: perm, familyIds, isFamily } = require("../middleware/authorize");
const { objectId, academicYear, optionalText } = require("../validators/common");
const { CLASS_CODES } = require("../constants");
const { inSchool, assertSchool } = require("../services/schoolAccess");
const { notify, parentsOf } = require("../services/notificationService");
const { can } = require("../constants/permissions");
const ApiError = require("../utils/ApiError");
const h = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");
const { toPublic } = require("../utils/serialize");

const classCode = z.enum(CLASS_CODES, { errorMap: () => ({ message: "Choose a class" }) });
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 09:30");
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2027-03-10");
const subjectName = z.string().trim().min(1, "Name the subject").max(60);
const staffOnly = (req) => { if (isFamily(req.user)) throw new ApiError(403, "You don't have permission to do that."); };

// ---- Subjects ------------------------------------------------------------

router.get("/subjects", validate(z.object({ school: objectId, className: classCode }).strict(), "query"), h(async (req, res) => {
  const { school, className } = req.valid.query;
  staffOnly(req);
  assertSchool(req.user, school);
  const rows = await db("subjects as s").leftJoin("users as u", "u.id", "s.teacherId")
    .where({ "s.schoolId": school, "s.className": className })
    .orderBy([{ column: "s.sort" }, { column: "s.name" }])
    .select("s.*", "u.name as teacherName");
  sendSuccess(res, { message: "Subjects", data: rows.map(({ teacherName, ...r }) => ({ ...toPublic(r), teacher: r.teacherId ? { id: r.teacherId, name: teacherName } : undefined })) });
}));

// Replaces a class's subject list (keeps the order given).
router.put("/subjects", perm("subjects.manage"), validate(z.object({
  school: objectId,
  className: classCode,
  subjects: z.array(z.object({ name: subjectName, maxMarks: z.coerce.number().int().min(1).max(1000).default(100), teacher: objectId.nullable().optional() }).strict()).max(20),
}).strict()), h(async (req, res) => {
  const { school, className, subjects } = req.valid.body;
  assertSchool(req.user, school);
  const names = subjects.map((s) => s.name.toLowerCase());
  if (new Set(names).size !== names.length) throw ApiError.badRequest("Each subject can be listed only once.");
  const teachers = subjects.map((s) => s.teacher).filter(Boolean);
  if (teachers.length) {
    const ok = await db("users").whereIn("id", teachers).where({ role: "teacher" }).select("id");
    if (ok.length !== new Set(teachers).size) throw ApiError.badRequest("Choose teachers from the list.");
  }
  await db.transaction(async (trx) => {
    await trx("subjects").where({ schoolId: school, className }).del();
    if (subjects.length) {
      await trx("subjects").insert(subjects.map((s, i) => ({ schoolId: school, className, name: s.name, maxMarks: s.maxMarks, teacherId: s.teacher || null, sort: i })));
    }
  });
  req.log.info({ event: "subjects.save", schoolId: school, className, count: subjects.length }, "Subjects saved");
  sendSuccess(res, { message: `${subjects.length} subjects saved` });
}));

// ---- Exams ---------------------------------------------------------------

const paper = z.object({
  subject: subjectName,
  date: isoDay,
  startTime: time,
  endTime: time,
  room: optionalText(30),
  maxMarks: z.coerce.number().int().min(1).max(1000).default(100),
}).strict().refine((p) => p.endTime > p.startTime, "A paper must end after it starts");

const examBody = z.object({
  school: objectId,
  name: z.string().trim().min(2, "Name the exam, e.g. Term 1").max(60),
  academicYear,
  className: classCode,
  instructions: optionalText(1000),
  papers: z.array(paper).min(1, "Add at least one paper").max(20),
}).strict().superRefine((b, ctx) => {
  const subjects = b.papers.map((p) => p.subject.toLowerCase());
  if (new Set(subjects).size !== subjects.length) ctx.addIssue({ code: "custom", message: "Each subject can have only one paper" });
  // Two papers on the same day must not overlap.
  for (let i = 0; i < b.papers.length; i++) {
    for (let j = i + 1; j < b.papers.length; j++) {
      const a = b.papers[i];
      const c = b.papers[j];
      if (a.date === c.date && a.startTime < c.endTime && c.startTime < a.endTime) {
        ctx.addIssue({ code: "custom", message: `${a.subject} and ${c.subject} overlap on ${a.date}` });
      }
    }
  }
});

const papersOf = async (examIds) => {
  if (!examIds.length) return new Map();
  const rows = await db("examPapers").whereIn("examId", examIds).orderBy([{ column: "date" }, { column: "startTime" }]);
  const m = new Map();
  for (const r of rows) m.set(r.examId, [...(m.get(r.examId) || []), { subject: r.subject, date: r.date.toISOString().slice(0, 10), startTime: r.startTime, endTime: r.endTime, room: r.room || undefined, maxMarks: r.maxMarks }]);
  return m;
};
const present = (e, papers, schoolName) => ({ ...toPublic(e), school: { id: e.schoolId, name: schoolName }, papers: papers || [] });

router.get("/", validate(z.object({ school: objectId.optional(), className: classCode.optional(), academicYear: academicYear.optional() }).strict(), "query"), h(async (req, res) => {
  const q = db("exams as e").join("schools as sc", "sc.id", "e.schoolId").select("e.*", "sc.name as schoolName");
  const { school, className, academicYear: year } = req.valid.query;
  if (isFamily(req.user)) {
    // Families see published exams for their children's classes.
    const kids = await db("students").whereIn("id", familyIds(req.user)).whereNull("deletedAt").select("schoolId", "className");
    if (!kids.length) return sendSuccess(res, { message: "Exams", data: [] });
    q.where("e.status", "published").where((w) => { for (const k of kids) w.orWhere({ "e.schoolId": k.schoolId, "e.className": k.className }); });
  } else {
    if (school) assertSchool(req.user, school);
    if (school) q.where("e.schoolId", school);
    else if (req.user.role !== "admin") {
      const ids = require("../middleware/authorize").schoolIds(req.user);
      q.whereIn("e.schoolId", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
    }
    if (!can(req.user, "exams.manage")) q.where("e.status", "published");
  }
  if (className) q.where("e.className", className);
  if (year) q.where("e.academicYear", year);
  const rows = await q.orderBy([{ column: "e.createdAt", order: "desc" }]).limit(100);
  const papers = await papersOf(rows.map((r) => r.id));
  sendSuccess(res, { message: "Exams", data: rows.map(({ schoolName, ...e }) => present(e, papers.get(e.id), schoolName)) });
}));

async function saveExam(req, existing) {
  const b = req.valid.body;
  assertSchool(req.user, b.school);
  const values = { schoolId: b.school, name: b.name, academicYear: b.academicYear, className: b.className, instructions: b.instructions || null };
  try {
    return await db.transaction(async (trx) => {
      let exam;
      if (existing) {
        [exam] = await trx("exams").where({ id: existing.id }).update({ ...values, updatedAt: db.fn.now() }).returning("*");
        await trx("examPapers").where({ examId: exam.id }).del();
      } else {
        [exam] = await trx("exams").insert({ ...values, createdById: req.user.id }).returning("*");
      }
      await trx("examPapers").insert(b.papers.map((p) => ({ examId: exam.id, subject: p.subject, date: p.date, startTime: p.startTime, endTime: p.endTime, room: p.room || null, maxMarks: p.maxMarks })));
      return exam;
    });
  } catch (err) {
    if (err.code === "23505") throw ApiError.conflict(`${b.name} already exists for this class and year.`);
    throw err;
  }
}

router.post("/", perm("exams.manage"), validate(examBody), h(async (req, res) => {
  const exam = await saveExam(req);
  req.log.info({ event: "exam.create", examId: exam.id }, "Exam created");
  sendSuccess(res, { status: 201, message: `${exam.name} timetable saved as a draft`, data: toPublic(exam) });
}));

const findExam = async (req) => {
  const exam = await db("exams").where({ id: req.params.id }).first();
  if (!exam || !inSchool(req.user, exam.schoolId)) throw ApiError.notFound("Exam not found");
  return exam;
};

router.put("/:id", validateId, perm("exams.manage"), validate(examBody), h(async (req, res) => {
  const existing = await findExam(req);
  const exam = await saveExam(req, existing);
  sendSuccess(res, { message: `${exam.name} timetable saved`, data: toPublic(exam) });
}));

// Publishing shows the timetable to families and lets them print hall tickets.
router.post("/:id/publish", validateId, perm("exams.manage"), h(async (req, res) => {
  const exam = await findExam(req);
  await db("exams").where({ id: exam.id }).update({ status: "published", updatedAt: db.fn.now() });
  const students = await db("students").where({ schoolId: exam.schoolId, className: exam.className, status: "active" }).whereNull("deletedAt").select("id");
  const sent = await notify(await parentsOf(students.map((s) => s.id)), {
    type: "general", title: `${exam.name} timetable`, body: `The ${exam.name} (${exam.academicYear}) timetable is out. Hall tickets are ready to print.`, link: "/exams",
  });
  req.log.info({ event: "exam.publish", examId: exam.id, notified: sent }, "Exam published");
  sendSuccess(res, { message: `${exam.name} published. ${sent} families notified.` });
}));

router.delete("/:id", validateId, perm("exams.manage"), h(async (req, res) => {
  const exam = await findExam(req);
  await db("exams").where({ id: exam.id }).del();
  sendSuccess(res, { message: `${exam.name} deleted` });
}));

// Hall tickets: every active student of the class (optionally a section),
// or, for a parent or student, just their own child.
router.get("/:id/hall-tickets", validateId, validate(z.object({ section: z.string().trim().max(5).optional(), student: objectId.optional() }).strict(), "query"), h(async (req, res) => {
  const exam = await db("exams as e").join("schools as sc", "sc.id", "e.schoolId").where("e.id", req.params.id).first("e.*", "sc.name as schoolName", "sc.code as schoolCode", "sc.address as schoolAddress");
  if (!exam) throw ApiError.notFound("Exam not found");
  const q = db("students").where({ schoolId: exam.schoolId, className: exam.className, status: "active" }).whereNull("deletedAt");
  if (isFamily(req.user)) {
    if (exam.status !== "published") throw ApiError.notFound("Exam not found");
    q.whereIn("id", familyIds(req.user));
  } else {
    if (!inSchool(req.user, exam.schoolId) || !can(req.user, "exams.manage")) throw ApiError.notFound("Exam not found");
    if (req.valid.query.section) q.where("section", req.valid.query.section.toUpperCase());
  }
  if (req.valid.query.student) q.where("id", req.valid.query.student);
  const students = await q.orderBy([{ column: "section" }, { column: "rollNumber" }, { column: "firstName" }])
    .select("id", "firstName", "lastName", "admissionNumber", "className", "section", "rollNumber", "dateOfBirth", "photoId", "photoUpdatedAt");
  const papers = (await papersOf([exam.id])).get(exam.id) || [];
  const { schoolName, schoolCode, schoolAddress, ...e } = exam;
  sendSuccess(res, {
    message: "Hall tickets",
    data: {
      exam: { ...toPublic(e), school: { name: schoolName, code: schoolCode, address: schoolAddress || undefined }, papers },
      students: students.map((s) => ({
        id: s.id, name: `${s.firstName} ${s.lastName}`, admissionNumber: s.admissionNumber, className: s.className, section: s.section || undefined, rollNumber: s.rollNumber || undefined,
        dateOfBirth: s.dateOfBirth, photoUrl: s.photoId ? `/api/students/${s.id}/photo?v=${new Date(s.photoUpdatedAt).getTime()}` : null,
      })),
    },
  });
}));

module.exports = router;
