const router = require("express").Router();
const { z } = require("zod");
const db = require("../db");
const { validate } = require("../middleware/validate");
const { requirePermission: perm, schoolIds } = require("../middleware/authorize");
const { objectId, classCode } = require("../validators/common");
const { classFilter } = require("../services/classScope");
const ApiError = require("../utils/ApiError");
const h = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");
const { toPublic } = require("../utils/serialize");

const section = z.preprocess((v) => (v === undefined || v === null ? "" : v), z.string().trim().toUpperCase().regex(/^[A-Z]{0,5}$/));
const slot = { school: objectId, className: classCode, section, day: z.coerce.number().int().min(1).max(6), period: z.coerce.number().int().min(1).max(12) };
const entries = () => db("timetableEntries as t").leftJoin("users as u", "u.id", "t.teacherId").select("t.*", "u.name as teacherName");
const present = ({ teacherName, ...e }) => ({ ...toPublic(e), section: e.section, teacher: e.teacherId ? { id: e.teacherId, name: teacherName } : null });

// A class's week. Anyone who can see the class (staff of it, its parents).
router.get("/", validate(z.object({ school: objectId, className: classCode, section }).strict(), "query"), h(async (req, res) => {
  const q = req.valid.query;
  const scope = await classFilter(req.user, "t");
  const rows = await entries()
    .where({ "t.schoolId": q.school, "t.className": q.className })
    .whereIn("t.section", [q.section, ""])
    .modify((b) => { if (scope) b.where(scope); })
    .orderBy([{ column: "t.day" }, { column: "t.period" }, { column: "t.section" }]);
  sendSuccess(res, { message: "Timetable", data: rows.map(present) });
}));

// The signed-in teacher's own week across classes.
router.get("/mine", h(async (req, res) => {
  const rows = await entries().leftJoin("schools as s", "s.id", "t.schoolId").select("s.code as schoolCode").where("t.teacherId", req.user.id).orderBy([{ column: "t.day" }, { column: "t.period" }]);
  sendSuccess(res, { message: "Your timetable", data: rows.map(({ schoolCode, ...e }) => ({ ...present(e), school: { id: e.schoolId, code: schoolCode } })) });
}));

router.put(
  "/slot",
  perm("timetable.manage"),
  validate(z.object({ ...slot, subject: z.string().trim().min(1, "Enter the subject").max(60), teacher: objectId.optional(), room: z.string().trim().max(30).optional() }).strict()),
  h(async (req, res) => {
    const b = req.valid.body;
    const allowed = schoolIds(req.user);
    if (allowed && !allowed.includes(b.school)) throw new ApiError(403, "Choose one of your own schools.");
    if (b.teacher && !(await db("users").where({ id: b.teacher, role: "teacher", active: true }).first("id"))) {
      throw ApiError.badRequest("Validation failed", [{ field: "teacher", message: "Choose an active teacher" }]);
    }
    const key = { schoolId: b.school, className: b.className, section: b.section, day: b.day, period: b.period };
    const notThisSlot = (q) => q.whereNot((w) => w.where(key));
    // Clear, specific clash messages before the unique indexes catch races.
    if (b.teacher) {
      const busy = await db("timetableEntries").where({ teacherId: b.teacher, day: b.day, period: b.period }).modify(notThisSlot).first();
      if (busy) throw ApiError.conflict(`That teacher already has Class ${busy.className}${busy.section ? ` ${busy.section}` : ""} in this period.`);
    }
    if (b.room) {
      const used = await db("timetableEntries").where({ schoolId: b.school, room: b.room, day: b.day, period: b.period }).modify(notThisSlot).first();
      if (used) throw ApiError.conflict(`Room ${b.room} is already used by Class ${used.className}${used.section ? ` ${used.section}` : ""} in this period.`);
    }
    const values = { subject: b.subject, teacherId: b.teacher || null, room: b.room || null };
    try {
      const [row] = await db("timetableEntries").insert({ ...key, ...values }).onConflict(["schoolId", "className", "section", "day", "period"]).merge({ ...values, updatedAt: db.fn.now() }).returning("id");
      const e = await entries().where("t.id", row.id).first();
      req.log.info({ event: "timetable.set", className: b.className, section: b.section, day: b.day, period: b.period }, "Timetable slot set");
      sendSuccess(res, { message: "Period saved", data: present(e) });
    } catch (err) {
      if (err.code === "23505") throw ApiError.conflict("That teacher or room is already booked in this period.");
      throw err;
    }
  })
);

router.delete("/slot", perm("timetable.manage"), validate(z.object(slot).strict(), "query"), h(async (req, res) => {
  const q = req.valid.query;
  const allowed = schoolIds(req.user);
  if (allowed && !allowed.includes(q.school)) throw new ApiError(403, "Choose one of your own schools.");
  const deletedCount = await db("timetableEntries").where({ schoolId: q.school, className: q.className, section: q.section, day: q.day, period: q.period }).del();
  if (!deletedCount) throw ApiError.notFound("Nothing is set for that period");
  sendSuccess(res, { message: "Period cleared" });
}));

module.exports = router;
