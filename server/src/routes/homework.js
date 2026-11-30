const router = require("express").Router();
const { z } = require("zod");
const db = require("../db");
const { getSettings, todayIn } = require("../services/schoolSettings");
const { validate, validateId } = require("../middleware/validate");
const { requirePermission: perm, canTeach, schoolIds, familyIds, isFamily } = require("../middleware/authorize");
const { objectId, classCode } = require("../validators/common");
const { classFilter } = require("../services/classScope");
const { notify, parentsOf } = require("../services/notificationService");
const ApiError = require("../utils/ApiError");
const h = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");
const { toPublic } = require("../utils/serialize");

const section = z.preprocess((v) => (v === "" ? undefined : v), z.string().trim().toUpperCase().regex(/^[A-Z]{1,5}$/).optional());

router.get("/", validate(z.object({ school: objectId.optional(), className: classCode.optional(), section, upcoming: z.enum(["true", "false"]).optional() }).strict(), "query"), h(async (req, res) => {
  const q = req.valid.query;
  const scope = await classFilter(req.user, "h");
  const rows = await db("homework as h")
    .leftJoin("users as u", "u.id", "h.authorId")
    .leftJoin("schools as s", "s.id", "h.schoolId")
    .modify((b) => {
      if (scope) b.where(scope);
      if (q.school) b.where("h.schoolId", q.school);
      if (q.className) b.where("h.className", q.className);
      if (q.section) b.where((w) => w.whereIn("h.section", [q.section, ""]).orWhereNull("h.section"));
      if (q.upcoming === "true") b.where("h.dueDate", ">=", new Date(Date.now() - 86400000));
    })
    .orderBy([{ column: "h.dueDate", order: "desc" }, { column: "h.createdAt", order: "desc" }])
    .limit(200)
    .select("h.*", "u.name as authorName", "s.name as schoolName", "s.code as schoolCode");
  const data = rows.map(({ authorName, schoolName, schoolCode, ...x }) => ({ ...toPublic(x), author: authorName || undefined, school: { id: x.schoolId, name: schoolName, code: schoolCode } }));
  const ids = rows.map((x) => x.id);
  if (isFamily(req.user)) {
    // Each child's own submission, so parents and students see what's due.
    const kids = familyIds(req.user);
    const subs = ids.length ? await db("homeworkSubmissions").whereIn("homeworkId", ids).whereIn("studentId", kids) : [];
    const byHw = new Map();
    for (const sub of subs) byHw.set(sub.homeworkId, [...(byHw.get(sub.homeworkId) || []), toPublic(sub)]);
    for (const d of data) d.submissions = byHw.get(d.id) || [];
  } else if (ids.length) {
    const counts = await db("homeworkSubmissions").whereIn("homeworkId", ids).groupBy("homeworkId")
      .select("homeworkId", db.raw("count(*)::int as submitted"), db.raw("count(*) filter (where status = 'graded')::int as graded"));
    const byHw = new Map(counts.map((c) => [c.homeworkId, c]));
    for (const d of data) d.submissionCounts = { submitted: byHw.get(d.id)?.submitted || 0, graded: byHw.get(d.id)?.graded || 0 };
  }
  sendSuccess(res, { message: "Homework", data });
}));

router.post(
  "/",
  perm("homework.manage"),
  validate(z.object({
    school: objectId,
    className: classCode,
    section,
    subject: z.string().trim().min(1, "Enter the subject").max(60),
    title: z.string().trim().min(3, "Enter a title").max(160),
    details: z.string().trim().max(4000).optional(),
    dueDate: z.coerce.date({ invalid_type_error: "Enter a due date" }),
    maxMarks: z.coerce.number().int().min(1).max(1000).optional(),
    onlineSubmission: z.boolean().optional(),
  }).strict()),
  h(async (req, res) => {
    const b = req.valid.body;
    if (!canTeach(req.user, b)) throw new ApiError(403, "You are not assigned to this class.");
    const { school, ...rest } = b;
    const [hw] = await db("homework").insert({ ...rest, schoolId: school, section: b.section || null, authorId: req.user.id }).returning("*");
    const kids = await db("students").where({ schoolId: school, className: b.className, status: "active" }).whereNull("deletedAt").modify((q) => { if (b.section) q.where({ section: b.section }); }).select("id");
    const parents = await parentsOf(kids.map((k) => k.id));
    await notify(parents.map((p) => p.id), { type: "homework", title: `Homework: ${b.subject}`, body: `${b.title} (due ${b.dueDate.toISOString().slice(0, 10)})`, link: "/homework" });
    req.log.info({ event: "homework.create", homeworkId: hw.id, className: b.className, section: b.section }, "Homework posted");
    sendSuccess(res, { status: 201, message: `Homework posted to ${kids.length} students' parents.`, data: toPublic(hw) });
  })
);

router.delete("/:id", validateId, perm("homework.manage"), h(async (req, res) => {
  const hw = await db("homework").where({ id: req.params.id }).first();
  const allowed = schoolIds(req.user);
  const mine = hw && String(hw.authorId) === String(req.user.id);
  if (!hw || (!mine && allowed && !(req.user.role === "principal" && allowed.includes(String(hw.schoolId))))) throw ApiError.notFound("Homework not found");
  await db("homework").where({ id: hw.id }).del();
  req.log.info({ event: "homework.delete", homeworkId: req.params.id }, "Homework deleted");
  sendSuccess(res, { message: "Homework deleted" });
}));

// ---------- Submissions ----------
const loadHomework = async (id) => {
  const hw = await db("homework").where({ id }).first();
  if (!hw) throw ApiError.notFound("Homework not found");
  return hw;
};
const inClass = (hw, k) => String(k.schoolId) === String(hw.schoolId) && k.className === hw.className && (!hw.section || k.section === hw.section);

// A student hands in (or re-submits) their work.
router.put(
  "/:id/submission",
  validateId,
  perm("homework.submit"),
  validate(z.object({
    text: z.string().trim().max(8000).optional(),
    link: z.preprocess((v) => (v === "" ? undefined : v), z.string().trim().url("Enter a full link starting with https://").max(500).refine((u) => /^https?:\/\//i.test(u), "Links must start with http:// or https://").optional()),
  }).strict().refine((d) => d.text || d.link, "Write your answer or add a link")),
  h(async (req, res) => {
    const hw = await loadHomework(req.params.id);
    const student = req.user.student ? await db("students").where({ id: req.user.student }).whereNull("deletedAt").first("id", "schoolId", "className", "section") : null;
    if (!student || !inClass(hw, student)) throw ApiError.notFound("Homework not found");
    if (!hw.onlineSubmission) throw ApiError.badRequest("This homework is handed in on paper, not online.");
    const existing = await db("homeworkSubmissions").where({ homeworkId: hw.id, studentId: student.id }).first();
    if (existing?.status === "graded") throw ApiError.conflict("Your teacher has already marked this. Ask them to return it if you need to change it.");
    const now = new Date();
    // Late = after the due date in the school's own time zone.
    const settings = await getSettings(hw.schoolId);
    const late = todayIn(settings.timezone, now) > new Date(hw.dueDate).toISOString().slice(0, 10);
    if (late && !settings.homework.allowLate) throw ApiError.badRequest("The due date has passed and this school doesn't accept late work.");
    const b = req.valid.body;
    const values = { text: b.text || null, link: b.link || null, submittedById: req.user.id, submittedAt: now, late, status: "submitted" };
    const [sub] = existing
      ? await db("homeworkSubmissions").where({ id: existing.id }).update({ ...values, updatedAt: db.fn.now() }).returning("*")
      : await db("homeworkSubmissions").insert({ ...values, homeworkId: hw.id, studentId: student.id, schoolId: hw.schoolId }).returning("*");
    if (hw.authorId) await notify([hw.authorId], { type: "homework", title: `Submitted: ${hw.title}`, body: `${req.user.name || "A student"} handed in ${hw.subject} homework${late ? " (late)" : ""}.`, link: `/homework?review=${hw.id}` });
    req.log.info({ event: "homework.submit", homeworkId: hw.id, studentId: student.id, late }, "Homework submitted");
    sendSuccess(res, { status: existing ? 200 : 201, message: late ? "Handed in (after the due date)." : "Handed in. Your teacher will see it.", data: toPublic(sub) });
  })
);

// Class roster with each student's submission, for the teacher.
router.get("/:id/submissions", validateId, perm("homework.manage"), h(async (req, res) => {
  const hw = await loadHomework(req.params.id);
  if (!canTeach(req.user, { school: hw.schoolId, className: hw.className, section: hw.section || "" }) && String(hw.authorId) !== String(req.user.id)) throw ApiError.notFound("Homework not found");
  const kids = await db("students").where({ schoolId: hw.schoolId, className: hw.className, status: "active" }).whereNull("deletedAt")
    .modify((q) => { if (hw.section) q.where({ section: hw.section }); })
    .orderByRaw("section nulls first, roll_number nulls last, first_name")
    .select("id", "firstName", "lastName", "rollNumber", "section", "admissionNumber");
  const subs = await db("homeworkSubmissions").where({ homeworkId: hw.id });
  const byStudent = new Map(subs.map((x) => [x.studentId, toPublic(x)]));
  const rows = kids.map((k) => ({ student: { id: k.id, name: `${k.firstName} ${k.lastName}`, rollNumber: k.rollNumber || undefined, section: k.section || undefined, admissionNumber: k.admissionNumber }, submission: byStudent.get(k.id) || null }));
  const summary = { students: kids.length, submitted: subs.length, late: subs.filter((x) => x.late).length, graded: subs.filter((x) => x.status === "graded").length, missing: kids.length - rows.filter((r) => r.submission).length };
  sendSuccess(res, { message: "Submissions", data: { homework: toPublic(hw), summary, rows } });
}));

// Mark a submission, or return it for a redo.
router.post(
  "/:id/submissions/:subId/review",
  validateId,
  perm("homework.manage"),
  validate(z.object({ action: z.enum(["grade", "return"]), marks: z.coerce.number().min(0).max(1000).optional(), feedback: z.string().trim().max(2000).optional() }).strict()),
  h(async (req, res) => {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.params.subId)) throw ApiError.badRequest("Invalid id");
    const hw = await loadHomework(req.params.id);
    if (!canTeach(req.user, { school: hw.schoolId, className: hw.className, section: hw.section || "" }) && String(hw.authorId) !== String(req.user.id)) throw ApiError.notFound("Homework not found");
    const sub = await db("homeworkSubmissions").where({ id: req.params.subId, homeworkId: hw.id }).first();
    if (!sub) throw ApiError.notFound("Submission not found");
    const b = req.valid.body;
    if (b.action === "grade" && hw.maxMarks && b.marks === undefined) throw ApiError.badRequest(`Enter marks out of ${hw.maxMarks}.`);
    if (b.marks !== undefined && hw.maxMarks && b.marks > hw.maxMarks) throw ApiError.badRequest(`Marks can't be more than ${hw.maxMarks}.`);
    if (b.action === "return" && !b.feedback) throw ApiError.badRequest("Tell the student what to change.");
    const [updated] = await db("homeworkSubmissions").where({ id: sub.id }).update({ status: b.action === "grade" ? "graded" : "returned", marks: b.action === "grade" && b.marks !== undefined ? b.marks : null, feedback: b.feedback || null, gradedById: req.user.id, gradedAt: new Date(), updatedAt: db.fn.now() }).returning("*");
    const family = await parentsOf([sub.studentId]);
    await notify(family.map((u) => u.id), {
      type: "homework",
      title: b.action === "grade" ? `Marked: ${hw.title}` : `Returned for changes: ${hw.title}`,
      body: b.action === "grade" ? `${b.marks !== undefined ? `${b.marks}${hw.maxMarks ? `/${hw.maxMarks}` : ""}. ` : ""}${b.feedback || ""}`.trim() : b.feedback,
      link: "/homework",
    });
    req.log.info({ event: `homework.${b.action}`, homeworkId: hw.id, submissionId: sub.id }, "Submission reviewed");
    sendSuccess(res, { message: b.action === "grade" ? "Marked. The student and parents can see it." : "Returned to the student.", data: toPublic(updated) });
  })
);

module.exports = router;
