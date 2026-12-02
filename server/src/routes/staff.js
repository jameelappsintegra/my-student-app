// Staff: daily attendance, leave requests and payroll (salaries and
// monthly payslips). Every member of staff sees their own; the office and
// principal manage their school's; payroll is office and super admin only.
const router = require("express").Router();
const { z } = require("zod");
const db = require("../db");
const { validate, validateId } = require("../middleware/validate");
const { requirePermission: perm } = require("../middleware/authorize");
const { objectId, optionalText } = require("../validators/common");
const { notify } = require("../services/notificationService");
const { isStaff, schoolsOf, staffOfSchool, worksAt } = require("../services/staffDirectory");
const { getSettings, isSchoolDay } = require("../services/schoolSettings");
const { can } = require("../constants/permissions");
const ApiError = require("../utils/ApiError");
const h = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");
const { toPublic } = require("../utils/serialize");

const STATUSES = ["present", "absent", "half_day", "leave", "late"];
const LEAVE_KINDS = ["casual", "sick", "earned", "unpaid"];
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-12-02");
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use a month like 2026-12");
const DAY = 86400000;
const iso = (d) => new Date(d).toISOString().slice(0, 10);
const money = z.coerce.number().min(0).max(10000000);

const canManage = (user, school) => can(user, "staff.manage") && worksAt(user, school);
const mustManage = (req, school) => { if (!canManage(req.user, school)) throw new ApiError(403, "You don't have permission to do that."); };
const mustPayroll = (req, school) => { if (!can(req.user, "payroll.manage") || !worksAt(req.user, school)) throw new ApiError(403, "You don't have permission to do that."); };

async function schoolDaysBetween(schoolId, from, to) {
  const settings = await getSettings(schoolId);
  const out = [];
  for (let t = new Date(`${from}T00:00:00Z`).getTime(); t <= new Date(`${to}T00:00:00Z`).getTime(); t += DAY) {
    if (isSchoolDay(settings, new Date(t))) out.push(iso(t));
  }
  return out;
}

// ---- Me ------------------------------------------------------------------

router.get("/me", h(async (req, res) => {
  if (!isStaff(req.user)) throw new ApiError(403, "This page is for school staff.");
  const since = new Date(Date.now() - 60 * DAY);
  const [attendance, leave, payslips] = await Promise.all([
    db("staffAttendance").where({ userId: req.user.id }).where("date", ">=", since).orderBy("date", "desc"),
    db("staffLeave").where({ userId: req.user.id }).orderBy("from", "desc").limit(50),
    db("payslips").where({ userId: req.user.id }).orderBy("month", "desc").limit(24),
  ]);
  const schools = await db("schools").whereIn("id", schoolsOf(req.user)).select("id", "name");
  sendSuccess(res, {
    message: "My staff record",
    data: {
      schools,
      attendance: attendance.map((a) => ({ date: iso(a.date), status: a.status })),
      leave: leave.map((l) => ({ ...toPublic(l), from: iso(l.from), to: iso(l.to) })),
      payslips: payslips.map(toPublic),
    },
  });
}));

// ---- Attendance ----------------------------------------------------------

router.get("/attendance", validate(z.object({ school: objectId, date: isoDay }).strict(), "query"), h(async (req, res) => {
  const { school, date } = req.valid.query;
  mustManage(req, school);
  const [staff, marks] = await Promise.all([
    staffOfSchool(school),
    db("staffAttendance").where({ schoolId: school, date }),
  ]);
  const byUser = new Map(marks.map((m) => [m.userId, m.status]));
  sendSuccess(res, { message: "Staff attendance", data: staff.map((s) => ({ id: s.id, name: s.name || s.username, role: s.role, status: byUser.get(s.id) || null })) });
}));

router.put("/attendance", validate(z.object({
  school: objectId, date: isoDay,
  marks: z.array(z.object({ user: objectId, status: z.enum(STATUSES) }).strict()).min(1).max(300),
}).strict()), h(async (req, res) => {
  const { school, date, marks } = req.valid.body;
  mustManage(req, school);
  const staff = new Set((await staffOfSchool(school)).map((s) => s.id));
  if (marks.some((m) => !staff.has(m.user))) throw ApiError.badRequest("Mark only this school's staff.");
  await db("staffAttendance").insert(marks.map((m) => ({ userId: m.user, schoolId: school, date, status: m.status, markedById: req.user.id })))
    .onConflict(["userId", "date"]).merge(["status", "schoolId", "markedById", "updatedAt"]);
  sendSuccess(res, { message: `Attendance saved for ${marks.length} staff` });
}));

// ---- Leave ---------------------------------------------------------------

router.get("/leave", validate(z.object({ school: objectId, status: z.enum(["pending", "approved", "rejected", "cancelled"]).optional() }).strict(), "query"), h(async (req, res) => {
  const { school, status } = req.valid.query;
  mustManage(req, school);
  const q = db("staffLeave as l").join("users as u", "u.id", "l.userId").leftJoin("users as d", "d.id", "l.decidedById").where("l.schoolId", school)
    .select("l.*", "u.name as staffName", "u.username", "u.role", "d.name as decidedBy");
  if (status) q.where("l.status", status);
  const rows = await q.orderBy([{ column: "l.status" }, { column: "l.from", order: "desc" }]).limit(200);
  sendSuccess(res, { message: "Staff leave", data: rows.map(({ staffName, username, role, ...l }) => ({ ...toPublic(l), from: iso(l.from), to: iso(l.to), staff: { id: l.userId, name: staffName || username, role } })) });
}));

router.post("/leave", validate(z.object({
  school: objectId, from: isoDay, to: isoDay, kind: z.enum(LEAVE_KINDS), reason: z.string().trim().min(3, "Give a short reason").max(500),
}).strict()), h(async (req, res) => {
  const b = req.valid.body;
  if (!isStaff(req.user) || !worksAt(req.user, b.school)) throw new ApiError(403, "Staff of this school can ask for leave here.");
  if (b.to < b.from) throw ApiError.badRequest("The last day must be on or after the first day.");
  if ((new Date(b.to) - new Date(b.from)) / DAY > 60) throw ApiError.badRequest("Ask for at most 61 days at a time.");
  const overlap = await db("staffLeave").where({ userId: req.user.id }).whereIn("status", ["pending", "approved"]).where("from", "<=", b.to).where("to", ">=", b.from).first("id");
  if (overlap) throw ApiError.conflict("You already asked for leave on some of these days.");
  const [row] = await db("staffLeave").insert({ userId: req.user.id, schoolId: b.school, from: b.from, to: b.to, kind: b.kind, reason: b.reason }).returning("*");
  const managers = (await staffOfSchool(b.school)).filter((s) => ["principal", "schooladmin"].includes(s.role) && s.id !== req.user.id);
  await notify(managers, { type: "leave", title: `Staff leave: ${req.user.name || req.user.username}`, body: `${b.kind} leave ${b.from} to ${b.to}: ${b.reason}`, link: "/staff?tab=leave" });
  sendSuccess(res, { status: 201, message: "Leave request sent", data: toPublic(row) });
}));

router.post("/leave/:id/decision", validateId, validate(z.object({ approve: z.boolean(), note: optionalText(300) }).strict()), h(async (req, res) => {
  const l = await db("staffLeave").where({ id: req.params.id }).first();
  if (!l) throw ApiError.notFound("Leave request not found");
  mustManage(req, l.schoolId);
  if (l.userId === req.user.id) throw new ApiError(403, "Someone else must decide your own leave.");
  if (l.status !== "pending") throw ApiError.badRequest(`This request was already ${l.status}.`);
  const status = req.valid.body.approve ? "approved" : "rejected";
  await db.transaction(async (trx) => {
    await trx("staffLeave").where({ id: l.id }).update({ status, decidedById: req.user.id, decidedAt: db.fn.now(), decisionNote: req.valid.body.note || null, updatedAt: db.fn.now() });
    if (status === "approved") {
      const days = await schoolDaysBetween(l.schoolId, iso(l.from), iso(l.to));
      if (days.length) {
        await trx("staffAttendance").insert(days.map((date) => ({ userId: l.userId, schoolId: l.schoolId, date, status: "leave", markedById: req.user.id })))
          .onConflict(["userId", "date"]).merge(["status", "markedById", "updatedAt"]);
      }
    }
  });
  await notify([l.userId], { type: "leave", title: `Leave ${status}`, body: `${iso(l.from)} to ${iso(l.to)}${req.valid.body.note ? `: ${req.valid.body.note}` : ""}`, link: "/staff" });
  sendSuccess(res, { message: `Leave ${status}` });
}));

router.post("/leave/:id/cancel", validateId, h(async (req, res) => {
  const l = await db("staffLeave").where({ id: req.params.id, userId: req.user.id }).first();
  if (!l) throw ApiError.notFound("Leave request not found");
  if (l.status !== "pending") throw ApiError.badRequest("Only pending requests can be cancelled.");
  await db("staffLeave").where({ id: l.id }).update({ status: "cancelled", updatedAt: db.fn.now() });
  sendSuccess(res, { message: "Leave request cancelled" });
}));

// ---- Payroll -------------------------------------------------------------

router.get("/salaries", validate(z.object({ school: objectId }).strict(), "query"), h(async (req, res) => {
  const { school } = req.valid.query;
  mustPayroll(req, school);
  const staff = await staffOfSchool(school);
  const sal = staff.length ? await db("salaries").whereIn("userId", staff.map((s) => s.id)) : [];
  const by = new Map(sal.map((s) => [s.userId, s]));
  sendSuccess(res, {
    message: "Salaries",
    data: staff.map((s) => {
      const x = by.get(s.id);
      return { id: s.id, name: s.name || s.username, role: s.role, salary: x ? { basic: Number(x.basic), allowances: Number(x.allowances), deductions: Number(x.deductions) } : null };
    }),
  });
}));

router.put("/salaries/:id", validateId, validate(z.object({ school: objectId, basic: money, allowances: money.default(0), deductions: money.default(0) }).strict()), h(async (req, res) => {
  const b = req.valid.body;
  mustPayroll(req, b.school);
  if (!(await staffOfSchool(b.school)).some((s) => s.id === req.params.id)) throw ApiError.notFound("Staff member not found");
  await db("salaries").insert({ userId: req.params.id, basic: b.basic, allowances: b.allowances, deductions: b.deductions }).onConflict("userId").merge(["basic", "allowances", "deductions", "updatedAt"]);
  sendSuccess(res, { message: "Salary saved" });
}));

const round2 = (n) => Math.round(n * 100) / 100;

// Payslips for a month from the salaries and staff attendance: absent days,
// half days (½) and approved unpaid leave reduce the paid days.
router.post("/payslips", validate(z.object({ school: objectId, month }).strict()), h(async (req, res) => {
  const { school, month: m } = req.valid.body;
  mustPayroll(req, school);
  const [y, mo] = m.split("-").map(Number);
  const last = new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10);
  const days = await schoolDaysBetween(school, `${m}-01`, last);
  if (!days.length) throw ApiError.badRequest("There are no school days in that month.");
  const staff = await staffOfSchool(school);
  const salaries = staff.length ? await db("salaries").whereIn("userId", staff.map((s) => s.id)) : [];
  if (!salaries.length) throw ApiError.badRequest("Set salaries first.");
  const ids = salaries.map((s) => s.userId);
  const [marks, unpaid] = await Promise.all([
    db("staffAttendance").whereIn("userId", ids).whereIn("date", days),
    db("staffLeave").whereIn("userId", ids).where({ status: "approved", kind: "unpaid" }).where("from", "<=", last).where("to", ">=", `${m}-01`),
  ]);
  const slips = salaries.map((s) => {
    const mine = marks.filter((x) => x.userId === s.userId);
    let lost = mine.filter((x) => x.status === "absent").length + mine.filter((x) => x.status === "half_day").length * 0.5;
    const unpaidDays = new Set();
    for (const l of unpaid.filter((x) => x.userId === s.userId)) for (const d of days) if (d >= iso(l.from) && d <= iso(l.to)) unpaidDays.add(d);
    lost += unpaidDays.size;
    const working = days.length;
    const paid = Math.max(0, working - lost);
    const gross = Number(s.basic) + Number(s.allowances);
    const leaveDeduction = round2((gross * (working - paid)) / working);
    const net = round2(Math.max(0, gross - leaveDeduction - Number(s.deductions)));
    return { userId: s.userId, schoolId: school, month: m, workingDays: working, paidDays: paid, gross, leaveDeduction, deductions: Number(s.deductions), net, generatedById: req.user.id };
  });
  await db("payslips").insert(slips).onConflict(["userId", "month"]).merge(["schoolId", "workingDays", "paidDays", "gross", "leaveDeduction", "deductions", "net", "generatedById", "updatedAt"]);
  await notify(slips.map((s) => s.userId), { type: "general", title: `Payslip for ${m}`, body: "Your payslip is ready.", link: "/staff" });
  sendSuccess(res, { status: 201, message: `${slips.length} payslips made for ${m}` });
}));

router.get("/payslips", validate(z.object({ school: objectId, month }).strict(), "query"), h(async (req, res) => {
  const { school, month: m } = req.valid.query;
  mustPayroll(req, school);
  const rows = await db("payslips as p").join("users as u", "u.id", "p.userId").where({ "p.schoolId": school, "p.month": m })
    .orderBy("u.name").select("p.*", "u.name as staffName", "u.username", "u.role");
  sendSuccess(res, { message: "Payslips", data: rows.map(({ staffName, username, role, ...p }) => ({ ...toPublic(p), staff: { id: p.userId, name: staffName || username, role } })) });
}));

// One payslip: its owner or payroll.
router.get("/payslips/:id", validateId, h(async (req, res) => {
  const p = await db("payslips as p").join("users as u", "u.id", "p.userId").join("schools as s", "s.id", "p.schoolId").where("p.id", req.params.id)
    .first("p.*", "u.name as staffName", "u.username", "u.role", "s.name as schoolName", "s.address as schoolAddress");
  if (!p) throw ApiError.notFound("Payslip not found");
  if (p.userId !== req.user.id && !(can(req.user, "payroll.manage") && worksAt(req.user, p.schoolId))) throw ApiError.notFound("Payslip not found");
  const { staffName, username, role, schoolName, schoolAddress, ...rest } = p;
  sendSuccess(res, { message: "Payslip", data: { ...toPublic(rest), staff: { name: staffName || username, role }, school: { name: schoolName, address: schoolAddress || undefined } } });
}));

module.exports = router;
