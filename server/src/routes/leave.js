const router = require("express").Router();
const { z } = require("zod");
const db = require("../db");
const { validate, validateId } = require("../middleware/validate");
const { requirePermission: perm, studentScope } = require("../middleware/authorize");
const { objectId, optionalText } = require("../validators/common");
const { notify, staffFor } = require("../services/notificationService");
const { can } = require("../constants/permissions");
const ApiError = require("../utils/ApiError");
const h = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");
const { toPublic } = require("../utils/serialize");

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-11-18");
const day = (s) => new Date(`${s}T00:00:00.000Z`);
const DAY = 86400000;

const { getSettings, isSchoolDay } = require("../services/schoolSettings");

// School days in a range: skips the school's weekly offs and holidays.
function schoolDays(from, to, settings) {
  const out = [];
  for (let t = from.getTime(); t <= to.getTime(); t += DAY) {
    const d = new Date(t);
    if (isSchoolDay(settings, d)) out.push(d);
  }
  return out;
}

// Leave rows joined with the student and the people involved.
const leaveRows = () =>
  db("leaveRequests as l")
    .leftJoin("students as s", "s.id", "l.studentId")
    .leftJoin("users as rq", "rq.id", "l.requestedById")
    .leftJoin("users as dc", "dc.id", "l.decidedById")
    .select("l.*", "s.firstName as sFirst", "s.lastName as sLast", "s.className as sClass", "s.section as sSection", "rq.name as requestedByName", "dc.name as decidedByName");
const present = ({ sFirst, sLast, sClass, sSection, requestedByName, decidedByName, ...r }) => ({
  ...toPublic(r),
  student: sFirst ? { id: r.studentId, name: `${sFirst} ${sLast}`, className: sClass, section: sSection || undefined } : r.studentId,
  requestedBy: requestedByName || undefined,
  decidedBy: decidedByName || undefined,
});

router.get("/", validate(z.object({ status: z.enum(["pending", "approved", "rejected", "cancelled"]).optional() }).strict(), "query"), h(async (req, res) => {
  const q = leaveRows();
  if (req.valid.query.status) q.where("l.status", req.valid.query.status);
  if (req.user.role === "parent") q.where("l.requestedById", req.user.id);
  else if (!can(req.user, "leave.decide")) throw new ApiError(403, "You don't have permission to do that.");
  else if (req.user.role !== "admin") q.whereNull("s.deletedAt").where(studentScope(req.user, "s"));
  const rows = await q.orderBy([{ column: "l.status" }, { column: "l.from", order: "desc" }, { column: "l.id" }]).limit(200);
  sendSuccess(res, { message: "Leave requests", data: rows.map(present) });
}));

router.post(
  "/",
  perm("leave.request"),
  validate(z.object({ student: objectId, from: isoDay, to: isoDay, reason: z.string().trim().min(5, "Give a short reason").max(500) }).strict()),
  h(async (req, res) => {
    const b = req.valid.body;
    if (!(req.user.children || []).map(String).includes(b.student)) throw ApiError.notFound("Student not found");
    const from = day(b.from);
    const to = day(b.to);
    if (to < from) throw ApiError.badRequest("The last day must be on or after the first day.");
    if ((to - from) / DAY > 30) throw ApiError.badRequest("Ask for at most 31 days at a time.");
    if (from < new Date(Date.now() - 7 * DAY)) throw ApiError.badRequest("Leave can be requested up to 7 days after it was taken.");
    const student = await db("students").where({ id: b.student }).whereNull("deletedAt").first("id", "schoolId", "className", "section", "firstName", "lastName");
    if (!student) throw ApiError.notFound("Student not found");
    const overlap = await db("leaveRequests").where({ studentId: student.id }).whereIn("status", ["pending", "approved"]).where("from", "<=", to).where("to", ">=", from).first("id");
    if (overlap) throw ApiError.conflict("There is already a leave request covering some of these days.");
    const [r] = await db("leaveRequests").insert({ studentId: student.id, schoolId: student.schoolId, from, to, reason: b.reason, requestedById: req.user.id }).returning("*");
    await notify(await staffFor(student.schoolId, student.className, student.section), {
      type: "leave", title: `Leave request: ${student.firstName} ${student.lastName}`, body: `${b.from} to ${b.to}: ${b.reason}`, link: "/leave",
    });
    req.log.info({ event: "leave.request", leaveId: r.id, studentId: b.student }, "Leave requested");
    sendSuccess(res, { status: 201, message: "Leave request sent to the class teacher.", data: toPublic(r) });
  })
);

router.post("/:id/decision", validateId, perm("leave.decide"), validate(z.object({ approve: z.boolean(), note: optionalText(300) }).strict()), h(async (req, res) => {
  const found = await db("leaveRequests").where({ id: req.params.id }).first();
  if (!found || !(await db("students").where({ id: found.studentId }).whereNull("deletedAt").where(studentScope(req.user)).first("id"))) throw ApiError.notFound("Leave request not found");
  if (found.status !== "pending") throw ApiError.badRequest(`This request was already ${found.status}.`);
  const status = req.valid.body.approve ? "approved" : "rejected";
  let marked = 0;
  const r = await db.transaction(async (trx) => {
    const [row] = await trx("leaveRequests").where({ id: found.id, status: "pending" })
      .update({ status, decidedById: req.user.id, decidedAt: new Date(), note: req.valid.body.note || null, updatedAt: db.fn.now() })
      .returning("*");
    if (!row) throw ApiError.badRequest("This request was already decided.");
    if (status === "approved") {
      // Mark the days as leave, but never overwrite a holiday.
      const days = schoolDays(row.from, row.to, await getSettings(row.schoolId));
      const holidays = new Set((await trx("attendance").where({ studentId: row.studentId, status: "holiday" }).whereIn("date", days).select("date")).map((a) => a.date.getTime()));
      const rows = days.filter((d) => !holidays.has(d.getTime())).map((d) => ({ studentId: row.studentId, schoolId: row.schoolId, date: d, status: "leave", note: `Approved leave: ${row.reason}`.slice(0, 200) }));
      if (rows.length) await trx("attendance").insert(rows).onConflict(["studentId", "date"]).merge(["status", "note", "schoolId", "updatedAt"]);
      marked = rows.length;
    }
    return row;
  });
  if (r.requestedById) await notify([r.requestedById], {
    type: "leave",
    title: `Leave ${r.status}`,
    body: `${r.from.toISOString().slice(0, 10)} to ${r.to.toISOString().slice(0, 10)}${r.note ? `: ${r.note}` : ""}`,
    link: "/leave",
  });
  req.log.info({ event: "leave.decision", leaveId: r.id, status: r.status, days: marked }, "Leave decided");
  sendSuccess(res, { message: r.status === "approved" ? `Leave approved; ${marked} school days marked as leave.` : "Leave request rejected.", data: toPublic(r) });
}));

router.post("/:id/cancel", validateId, h(async (req, res) => {
  const r = await db("leaveRequests").where({ id: req.params.id }).first();
  if (!r || String(r.requestedById) !== String(req.user.id)) throw ApiError.notFound("Leave request not found");
  if (r.status !== "pending") throw ApiError.badRequest("Only pending requests can be cancelled.");
  const [row] = await db("leaveRequests").where({ id: r.id }).update({ status: "cancelled", updatedAt: db.fn.now() }).returning("*");
  sendSuccess(res, { message: "Leave request cancelled.", data: toPublic(row) });
}));

module.exports = router;
