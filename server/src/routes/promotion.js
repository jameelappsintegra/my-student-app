// Year-end promotion: move a class to the next class for the new year.
const router = require("express").Router();
const { z } = require("zod");
const db = require("../db");
const { validate } = require("../middleware/validate");
const { canTeach } = require("../middleware/authorize");
const { objectId, classCode, academicYear } = require("../validators/common");
const { CLASS_CODES } = require("../constants");
const ApiError = require("../utils/ApiError");
const h = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");

const nextClass = (c) => CLASS_CODES[CLASS_CODES.indexOf(c) + 1] || null; // null after 12 → graduates

router.post("/", validate(z.object({
  school: objectId,
  className: classCode,
  section: z.preprocess((v) => (v === "" ? undefined : v), z.string().trim().toUpperCase().regex(/^[A-Z]{1,5}$/).optional()),
  fromYear: academicYear,
  toYear: academicYear,
  // Students to keep in the same class (repeating the year).
  keep: z.array(objectId).max(500).default([]),
  dryRun: z.boolean().default(true),
}).strict().refine((b) => Number(b.toYear.slice(0, 4)) === Number(b.fromYear.slice(0, 4)) + 1, { message: "The new year must follow the current one", path: ["toYear"] })), h(async (req, res) => {
  const b = req.valid.body;
  if (!canTeach(req.user, b)) throw new ApiError(403, "This class isn't in your school.");
  const list = await db("students")
    .where({ schoolId: b.school, className: b.className, academicYear: b.fromYear, status: "active" })
    .whereNull("deletedAt")
    .modify((q) => { if (b.section) q.where({ section: b.section }); })
    .orderByRaw("roll_number nulls last, last_name, id")
    .select("id", "firstName", "lastName", "admissionNumber", "rollNumber");
  const keep = new Set(b.keep);
  const to = nextClass(b.className);
  const plan = list.map((s) => ({ id: s.id, name: `${s.firstName} ${s.lastName}`, admissionNumber: s.admissionNumber, action: keep.has(s.id) ? "repeat" : to ? "promote" : "graduate" }));
  const counts = plan.reduce((a, p) => ({ ...a, [p.action]: (a[p.action] || 0) + 1 }), {});
  if (b.dryRun || !list.length) {
    return sendSuccess(res, { message: list.length ? "Preview" : "No active students in that class for that year.", data: { toClass: to, plan, counts } });
  }
  await db.transaction(async (trx) => {
    const ids = (a) => plan.filter((p) => p.action === a).map((p) => p.id);
    const now = db.fn.now();
    // Roll numbers are per class, so they're cleared for re-numbering.
    if (to && ids("promote").length) await trx("students").whereIn("id", ids("promote")).update({ className: to, academicYear: b.toYear, rollNumber: null, updatedAt: now });
    if (ids("graduate").length) await trx("students").whereIn("id", ids("graduate")).update({ status: "graduated", rollNumber: null, updatedAt: now });
    if (ids("repeat").length) await trx("students").whereIn("id", ids("repeat")).update({ academicYear: b.toYear, rollNumber: null, updatedAt: now });
  });
  req.log.info({ event: "students.promote", className: b.className, section: b.section, toYear: b.toYear, counts }, "Promotion");
  return sendSuccess(res, { message: `Done: ${counts.promote || 0} promoted${to ? ` to class ${to}` : ""}, ${counts.graduate || 0} graduated, ${counts.repeat || 0} repeating.`, data: { toClass: to, plan, counts } });
}));

module.exports = router;
