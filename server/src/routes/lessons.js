// Lesson plans and syllabus progress: teachers plan topics per class and
// subject and tick them off; principals see their school's progress.
const router = require("express").Router();
const { z } = require("zod");
const db = require("../db");
const { validate, validateId } = require("../middleware/validate");
const { canTeach, schoolIds } = require("../middleware/authorize");
const { objectId, optionalText } = require("../validators/common");
const { CLASS_CODES } = require("../constants");
const { assertSchool } = require("../services/schoolAccess");
const ApiError = require("../utils/ApiError");
const h = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");
const { toPublic } = require("../utils/serialize");

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-12-10");
const iso = (d) => new Date(d).toISOString().slice(0, 10);
const present = ({ teacherName, ...l }) => ({ ...toPublic(l), plannedOn: iso(l.plannedOn), teacher: teacherName });

router.get("/", validate(z.object({ school: objectId, className: z.enum(CLASS_CODES).optional(), from: isoDay.optional(), to: isoDay.optional() }).strict(), "query"), h(async (req, res) => {
  const { school, className, from, to } = req.valid.query;
  assertSchool(req.user, school);
  const q = db("lessonPlans as l").join("users as u", "u.id", "l.teacherId").where("l.schoolId", school).select("l.*", "u.name as teacherName");
  if (req.user.role === "teacher") q.where("l.teacherId", req.user.id);
  if (className) q.where("l.className", className);
  if (from) q.where("l.plannedOn", ">=", from);
  if (to) q.where("l.plannedOn", "<=", to);
  const rows = await q.orderBy([{ column: "l.plannedOn" }, { column: "l.className" }, { column: "l.subject" }]).limit(500);
  // Progress per class and subject: done of planned (planned up to today).
  const progress = {};
  for (const r of rows) {
    const k = `${r.className}|${r.subject}`;
    progress[k] = progress[k] || { className: r.className, subject: r.subject, done: 0, total: 0 };
    progress[k].total += 1;
    if (r.status === "done") progress[k].done += 1;
  }
  sendSuccess(res, { message: "Lesson plans", data: rows.map(present), meta: { progress: Object.values(progress) } });
}));

router.post("/", validate(z.object({
  school: objectId,
  className: z.enum(CLASS_CODES, { errorMap: () => ({ message: "Choose a class" }) }),
  section: z.preprocess((v) => (v === "" ? undefined : v), z.string().trim().toUpperCase().max(5).optional()),
  subject: z.string().trim().min(1, "Enter the subject").max(60),
  topic: z.string().trim().min(2, "Enter the topic").max(160),
  plannedOn: isoDay,
  notes: optionalText(1000),
}).strict()), h(async (req, res) => {
  const b = req.valid.body;
  assertSchool(req.user, b.school);
  if (req.user.role === "teacher" && !canTeach(req.user, { school: b.school, className: b.className, section: b.section })) throw new ApiError(403, "Plan lessons for your own classes.");
  const [row] = await db("lessonPlans").insert({ schoolId: b.school, className: b.className, section: b.section || null, subject: b.subject, topic: b.topic, plannedOn: b.plannedOn, notes: b.notes || null, teacherId: req.user.id }).returning("*");
  sendSuccess(res, { status: 201, message: "Lesson planned", data: present(row) });
}));

router.patch("/:id", validateId, validate(z.object({ status: z.enum(["planned", "done", "skipped"]), notes: optionalText(1000) }).strict()), h(async (req, res) => {
  const l = await db("lessonPlans").where({ id: req.params.id }).first();
  const ids = schoolIds(req.user);
  if (!l || (req.user.role === "teacher" ? l.teacherId !== req.user.id : ids !== null && !ids.includes(String(l.schoolId)))) throw ApiError.notFound("Lesson not found");
  const [row] = await db("lessonPlans").where({ id: l.id }).update({ status: req.valid.body.status, ...(req.valid.body.notes !== undefined ? { notes: req.valid.body.notes || null } : {}), updatedAt: db.fn.now() }).returning("*");
  sendSuccess(res, { message: `Marked ${row.status}`, data: present(row) });
}));

router.delete("/:id", validateId, h(async (req, res) => {
  const l = await db("lessonPlans").where({ id: req.params.id, teacherId: req.user.id }).first("id");
  if (!l) throw ApiError.notFound("Lesson not found");
  await db("lessonPlans").where({ id: l.id }).del();
  sendSuccess(res, { message: "Lesson removed" });
}));

module.exports = router;
