// Front office: the visitor book, early pick-up gate passes and student ID
// cards. School office, principal and super admin.
const router = require("express").Router();
const { z } = require("zod");
const db = require("../db");
const { validate, validateId } = require("../middleware/validate");
const { objectId, optionalText } = require("../validators/common");
const { CLASS_CODES } = require("../constants");
const { assertSchool, inSchool } = require("../services/schoolAccess");
const { notify, parentsOf } = require("../services/notificationService");
const ApiError = require("../utils/ApiError");
const h = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");
const { toPublic } = require("../utils/serialize");

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-12-02");
const phone = z.preprocess((v) => (v === "" ? undefined : v), z.string().trim().regex(/^[0-9+\- ]{6,20}$/, "Enter a valid phone number").optional());
const dayRange = (d) => [new Date(`${d}T00:00:00+05:30`), new Date(`${d}T23:59:59.999+05:30`)];
const today = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);

// ---- Visitors ------------------------------------------------------------

router.get("/visitors", validate(z.object({ school: objectId, date: isoDay.optional() }).strict(), "query"), h(async (req, res) => {
  const { school, date = today() } = req.valid.query;
  assertSchool(req.user, school);
  const rows = await db("visitors").where({ schoolId: school }).whereBetween("inAt", dayRange(date)).orderBy("inAt", "desc").limit(300);
  sendSuccess(res, { message: "Visitors", data: rows.map(toPublic), meta: { inside: rows.filter((r) => !r.outAt).length } });
}));

router.post("/visitors", validate(z.object({
  school: objectId,
  name: z.string().trim().min(2, "Enter the visitor's name").max(120),
  phone,
  purpose: z.string().trim().min(2, "Why are they visiting?").max(200),
  meetingWith: optionalText(120),
  badgeNumber: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().int().min(1).max(9999).optional()),
}).strict()), h(async (req, res) => {
  const b = req.valid.body;
  assertSchool(req.user, b.school);
  const [row] = await db("visitors").insert({ schoolId: b.school, name: b.name, phone: b.phone || null, purpose: b.purpose, meetingWith: b.meetingWith || null, badgeNumber: b.badgeNumber || null, recordedById: req.user.id }).returning("*");
  sendSuccess(res, { status: 201, message: `${b.name} signed in`, data: toPublic(row) });
}));

router.post("/visitors/:id/out", validateId, h(async (req, res) => {
  const v = await db("visitors").where({ id: req.params.id }).first();
  if (!v || !inSchool(req.user, v.schoolId)) throw ApiError.notFound("Visitor not found");
  if (v.outAt) throw ApiError.badRequest("Already signed out.");
  await db("visitors").where({ id: v.id }).update({ outAt: db.fn.now(), updatedAt: db.fn.now() });
  sendSuccess(res, { message: `${v.name} signed out` });
}));

// ---- Gate passes (early pick-up) -------------------------------------------

router.get("/gate-passes", validate(z.object({ school: objectId, date: isoDay.optional() }).strict(), "query"), h(async (req, res) => {
  const { school, date = today() } = req.valid.query;
  assertSchool(req.user, school);
  const rows = await db("gatePasses as g").join("students as s", "s.id", "g.studentId").leftJoin("users as u", "u.id", "g.issuedById")
    .where("g.schoolId", school).whereBetween("g.outAt", dayRange(date)).orderBy("g.outAt", "desc").limit(300)
    .select("g.*", "s.firstName", "s.lastName", "s.className", "s.section", "s.admissionNumber", "u.name as issuedBy");
  sendSuccess(res, {
    message: "Gate passes",
    data: rows.map(({ firstName, lastName, className, section, admissionNumber, ...g }) => ({ ...toPublic(g), student: { id: g.studentId, name: `${firstName} ${lastName}`, className, section: section || undefined, admissionNumber } })),
  });
}));

router.post("/gate-passes", validate(z.object({
  student: objectId,
  reason: z.string().trim().min(3, "Give the reason").max(300),
  collectedBy: z.string().trim().min(2, "Who is collecting the child?").max(120),
  relation: z.string().trim().min(2, "Their relation to the child").max(40),
  phone,
}).strict()), h(async (req, res) => {
  const b = req.valid.body;
  const s = await db("students").where({ id: b.student, status: "active" }).whereNull("deletedAt").first("id", "schoolId", "firstName", "lastName");
  if (!s || !inSchool(req.user, s.schoolId)) throw ApiError.notFound("Student not found");
  const [row] = await db("gatePasses").insert({ schoolId: s.schoolId, studentId: s.id, reason: b.reason, collectedBy: b.collectedBy, relation: b.relation, phone: b.phone || null, issuedById: req.user.id }).returning("*");
  // Parents always hear when their child leaves early, and with whom.
  await notify(await parentsOf([s.id]), {
    type: "general", title: `${s.firstName} left school early`, body: `Collected by ${b.collectedBy} (${b.relation}): ${b.reason}`, link: `/students/${s.id}`,
  });
  req.log.info({ event: "gatepass.issue", gatePassId: row.id, studentId: s.id }, "Gate pass issued");
  sendSuccess(res, { status: 201, message: `Gate pass issued for ${s.firstName} ${s.lastName}; parents told`, data: toPublic(row) });
}));

// ---- ID cards ------------------------------------------------------------

router.get("/id-cards", validate(z.object({ school: objectId, className: z.enum(CLASS_CODES), section: z.string().trim().max(5).optional() }).strict(), "query"), h(async (req, res) => {
  const { school, className, section } = req.valid.query;
  assertSchool(req.user, school);
  const sc = await db("schools").where({ id: school }).first("id", "name", "code", "address", "phone");
  const q = db("students").where({ schoolId: school, className, status: "active" }).whereNull("deletedAt");
  if (section) q.where("section", section.toUpperCase());
  const rows = await q.orderBy([{ column: "section" }, { column: "rollNumber" }, { column: "firstName" }])
    .select("id", "firstName", "lastName", "admissionNumber", "className", "section", "rollNumber", "dateOfBirth", "bloodGroup", "father", "mother", "guardian", "address", "academicYear", "photoId", "photoUpdatedAt");
  const contact = (s) => s.father?.phone || s.mother?.phone || s.guardian?.phone || undefined;
  sendSuccess(res, {
    message: "ID cards",
    data: {
      school: { name: sc.name, code: sc.code, address: sc.address || undefined, phone: sc.phone || undefined },
      students: rows.map((s) => ({
        id: s.id, name: `${s.firstName} ${s.lastName}`, admissionNumber: s.admissionNumber, className: s.className, section: s.section || undefined, rollNumber: s.rollNumber || undefined,
        dateOfBirth: s.dateOfBirth, bloodGroup: s.bloodGroup || undefined, emergencyPhone: contact(s), address: s.address, academicYear: s.academicYear,
        photoUrl: s.photoId ? `/api/students/${s.id}/photo?v=${new Date(s.photoUpdatedAt).getTime()}` : null,
      })),
    },
  });
}));

module.exports = router;
