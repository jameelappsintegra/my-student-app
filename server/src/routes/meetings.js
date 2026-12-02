// Parent–teacher meetings: teachers (and principals) offer time slots;
// parents book one for a child.
const router = require("express").Router();
const { z } = require("zod");
const db = require("../db");
const { validate, validateId } = require("../middleware/validate");
const { requirePermission: perm } = require("../middleware/authorize");
const { objectId, optionalText } = require("../validators/common");
const { notify, staffFor } = require("../services/notificationService");
const { worksAt } = require("../services/staffDirectory");
const ApiError = require("../utils/ApiError");
const h = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-12-12");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 16:00");
const whoName = (u) => u?.name || u?.username;

const rows = () =>
  db("meetingSlots as m")
    .join("users as t", "t.id", "m.teacherId")
    .leftJoin("users as p", "p.id", "m.parentId")
    .leftJoin("students as s", "s.id", "m.studentId")
    .select("m.*", "t.name as teacherName", "t.username as teacherUser", "p.name as parentName", "p.username as parentUser", "s.firstName", "s.lastName");
const present = (m, user) => ({
  id: m.id,
  startsAt: m.startsAt,
  minutes: m.minutes,
  place: m.place || undefined,
  teacher: { id: m.teacherId, name: m.teacherName || m.teacherUser },
  booked: Boolean(m.parentId),
  // Parents see only their own booking's details.
  ...(m.parentId && (user.role !== "parent" || m.parentId === user.id)
    ? { parent: m.parentName || m.parentUser, student: m.studentId ? { id: m.studentId, name: `${m.firstName} ${m.lastName}` } : undefined, note: m.note || undefined, mine: m.parentId === user.id }
    : {}),
});

// Staff: their own slots. Parents: open slots of their children's teachers
// and their own bookings.
router.get("/", h(async (req, res) => {
  const upcoming = (q) => q.where("m.startsAt", ">=", new Date(Date.now() - 3600000)).orderBy("m.startsAt").limit(300);
  if (req.user.role === "parent") {
    const kids = await db("students").whereIn("id", (req.user.children || []).map(String)).whereNull("deletedAt").select("schoolId", "className", "section");
    const teacherIds = new Set();
    for (const k of kids) (await staffFor(k.schoolId, k.className, k.section)).forEach((id) => teacherIds.add(id));
    const list = await upcoming(rows().whereIn("m.teacherId", [...teacherIds]).where((w) => w.whereNull("m.parentId").orWhere("m.parentId", req.user.id)));
    return sendSuccess(res, { message: "Meeting slots", data: list.map((m) => present(m, req.user)) });
  }
  if (!require("../constants/permissions").can(req.user, "meetings.host")) throw new ApiError(403, "You don't have permission to do that.");
  const list = await upcoming(rows().where("m.teacherId", req.user.id));
  sendSuccess(res, { message: "Meeting slots", data: list.map((m) => present(m, req.user)) });
}));

// Offer a run of slots, e.g. 4 pm, 10 minutes each, 6 slots.
router.post("/slots", perm("meetings.host"), validate(z.object({
  school: objectId, date: isoDay, start: time, minutes: z.coerce.number().int().min(5).max(60), count: z.coerce.number().int().min(1).max(24), place: optionalText(80),
}).strict()), h(async (req, res) => {
  const b = req.valid.body;
  if (!worksAt(req.user, b.school)) throw ApiError.notFound("School not found");
  const first = new Date(`${b.date}T${b.start}:00+05:30`);
  if (first < new Date()) throw ApiError.badRequest("Choose a time in the future.");
  const slots = Array.from({ length: b.count }, (_, i) => ({ schoolId: b.school, teacherId: req.user.id, startsAt: new Date(first.getTime() + i * b.minutes * 60000), minutes: b.minutes, place: b.place || null }));
  const inserted = await db("meetingSlots").insert(slots).onConflict(["teacherId", "startsAt"]).ignore().returning("id");
  sendSuccess(res, { status: 201, message: `${inserted.length} slots offered${inserted.length < slots.length ? ` (${slots.length - inserted.length} already existed)` : ""}` });
}));

router.post("/:id/book", validateId, validate(z.object({ student: objectId, note: optionalText(300) }).strict()), h(async (req, res) => {
  if (req.user.role !== "parent") throw new ApiError(403, "Only parents book meetings.");
  const { student: sid, note } = req.valid.body;
  if (!(req.user.children || []).map(String).includes(sid)) throw ApiError.notFound("Student not found");
  const kid = await db("students").where({ id: sid }).whereNull("deletedAt").first("schoolId", "className", "section", "firstName", "lastName");
  const slot = await db("meetingSlots").where({ id: req.params.id }).first();
  if (!kid || !slot) throw ApiError.notFound("Slot not found");
  if (!(await staffFor(kid.schoolId, kid.className, kid.section)).includes(slot.teacherId)) throw ApiError.badRequest("Book a slot with your child's teachers.");
  if (new Date(slot.startsAt) < new Date()) throw ApiError.badRequest("That slot has passed.");
  const updated = await db("meetingSlots").where({ id: slot.id }).whereNull("parentId").update({ parentId: req.user.id, studentId: sid, note: note || null, updatedAt: db.fn.now() });
  if (!updated) throw ApiError.conflict("Someone just booked that slot. Choose another.");
  await notify([slot.teacherId], { type: "general", title: `Meeting booked: ${kid.firstName} ${kid.lastName}`, body: `${whoName(req.user)} booked ${new Date(slot.startsAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}${note ? `: ${note}` : ""}`, link: "/meetings" });
  sendSuccess(res, { message: "Meeting booked" });
}));

// Parents cancel their booking; the teacher removes a slot (telling the
// parent if it was booked).
router.post("/:id/cancel", validateId, h(async (req, res) => {
  const slot = await db("meetingSlots").where({ id: req.params.id }).first();
  if (!slot) throw ApiError.notFound("Slot not found");
  if (req.user.role === "parent") {
    if (slot.parentId !== req.user.id) throw ApiError.notFound("Slot not found");
    await db("meetingSlots").where({ id: slot.id }).update({ parentId: null, studentId: null, note: null, updatedAt: db.fn.now() });
    await notify([slot.teacherId], { type: "general", title: "Meeting cancelled", body: `${whoName(req.user)} cancelled their booking.`, link: "/meetings" });
    return sendSuccess(res, { message: "Booking cancelled" });
  }
  if (slot.teacherId !== req.user.id) throw ApiError.notFound("Slot not found");
  await db("meetingSlots").where({ id: slot.id }).del();
  if (slot.parentId) await notify([slot.parentId], { type: "general", title: "Meeting cancelled by the teacher", body: "Please book another slot.", link: "/meetings" });
  sendSuccess(res, { message: "Slot removed" });
}));

module.exports = router;
