// Attendance, exam results and fees for one student. Every function first
// loads the (non-deleted) student and scopes queries to it, so a record id
// from another student can never be read or changed through this URL.
const db = require("../db");
const ApiError = require("../utils/ApiError");
const settingsSvc = require("./schoolSettings");
const { withScores, withBalance, attachPayments, Counter } = require("../domain");

const DAY = 86400000;
const toDay = (s) => new Date(`${s}T00:00:00.000Z`);
const isoDay = (d) => d.toISOString().slice(0, 10);

async function loadStudent(id, trx = db) {
  const row = await trx("students").where({ id }).whereNull("deletedAt").first("id", "schoolId", "academicYear");
  if (!row) throw ApiError.notFound("Student not found");
  return { ...row, _id: row.id, school: row.schoolId };
}

function academicYearStart(today = new Date()) {
  const y = today.getUTCMonth() >= 3 ? today.getUTCFullYear() : today.getUTCFullYear() - 1;
  return `${y}-04-01`;
}

// ---------- Attendance ----------
function summarise(records) {
  const counts = { present: 0, absent: 0, late: 0, half_day: 0, leave: 0, holiday: 0 };
  for (const r of records) counts[r.status] += 1;
  const workingDays = records.length - counts.holiday;
  const attended = counts.present + counts.late + counts.half_day * 0.5;
  return {
    ...counts,
    workingDays,
    percentage: workingDays ? Math.round((attended / workingDays) * 1000) / 10 : null,
  };
}

async function getAttendance(studentId, { from, to }) {
  const student = await loadStudent(studentId);
  const settings = await settingsSvc.getSettings(student.school);
  const end = to || settingsSvc.todayIn(settings.timezone);
  const start = from || settingsSvc.academicYearStart(settings, toDay(end));
  if ((toDay(end) - toDay(start)) / DAY > 400) throw ApiError.badRequest("Choose a range of at most 400 days");
  const records = await db("attendance")
    .where({ studentId: student.id })
    .whereBetween("date", [toDay(start), toDay(end)])
    .orderBy("date", "desc")
    .select("date", "status", "note");
  return {
    from: start,
    to: end,
    summary: summarise(records),
    records: records.map((r) => ({ date: isoDay(r.date), status: r.status, note: r.note || undefined })),
  };
}

// Marks or corrects one day (upsert keeps one record per student per day).
async function markAttendance(studentId, date, { status, note }) {
  const student = await loadStudent(studentId);
  const before = await db("attendance").where({ studentId: student.id, date: toDay(date) }).first("status");
  const [record] = await db("attendance")
    .insert({ studentId: student.id, schoolId: student.schoolId, date: toDay(date), status, note: note || null })
    .onConflict(["studentId", "date"])
    .merge({ status, note: note || null, schoolId: student.schoolId, updatedAt: db.fn.now() })
    .returning(["status", "note"]);
  if (status === "absent" && before?.status !== "absent") await notifyAbsent([student.id], date);
  return { date, status: record.status, note: record.note || undefined };
}

// Tells parents when their child is newly marked absent.
async function notifyAbsent(studentIds, date) {
  const { notify, parentsOf } = require("./notificationService");
  const kids = await db("students").whereIn("id", studentIds.map(String)).select("id", "firstName", "lastName");
  const names = new Map(kids.map((k) => [k.id, `${k.firstName} ${k.lastName}`]));
  for (const p of await parentsOf(studentIds)) {
    const mine = (p.children || []).map(String).filter((c) => names.has(c));
    for (const c of mine) {
      await notify([p._id], { type: "attendance", title: `${names.get(c)} was absent today`, body: `Marked absent on ${date}. Contact the school if this is a mistake.`, link: `/students/${c}?tab=attendance` });
    }
  }
}

async function clearAttendance(studentId, date) {
  const student = await loadStudent(studentId);
  const deletedCount = await db("attendance").where({ studentId: student.id, date: toDay(date) }).del();
  if (!deletedCount) throw ApiError.notFound("No attendance recorded for that day");
}

// ---------- Exam results ----------
async function listResults(studentId, { publishedOnly = false } = {}) {
  const student = await loadStudent(studentId);
  const results = await db("examResults")
    .where({ studentId: student.id })
    .modify((q) => { if (publishedOnly) q.where({ status: "published" }); })
    .orderByRaw("academic_year desc, exam_date desc nulls last, created_at desc, id");
  // Graded on the school's own scale.
  const settings = await settingsSvc.getSettings(student.schoolId);
  return results.map((r) => withScores(r, settings));
}

async function findResult(studentId, resultId) {
  const student = await loadStudent(studentId);
  if (!require("../repos/users").isUuid(resultId)) throw ApiError.notFound("Result not found");
  const result = await db("examResults").where({ id: resultId, studentId: student.id }).first();
  if (!result) throw ApiError.notFound("Result not found");
  return result;
}

const duplicateExam = (err, exam) => {
  if (err.code === "23505") return ApiError.conflict(`Marks for "${exam}" are already recorded for this year. Edit that result instead.`);
  return err;
};

const resultColumns = (input) => {
  const row = { ...input };
  if (row.subjects !== undefined) row.subjects = JSON.stringify(row.subjects);
  return row;
};

async function createResult(studentId, input) {
  const student = await loadStudent(studentId);
  try {
    const [row] = await db("examResults").insert({ ...resultColumns(input), studentId: student.id, schoolId: student.schoolId }).returning("*");
    return withScores(row, await settingsSvc.getSettings(student.schoolId));
  } catch (err) {
    throw duplicateExam(err, input.exam);
  }
}

// Published marks are locked unless the user may (un)publish results.
function assertEditable(result, user) {
  if (result.status === "published" && user && !require("../constants/permissions").can(user, "results.publish")) {
    throw new ApiError(403, "These results are published. Ask the principal to unpublish them before changing marks.");
  }
}

async function updateResult(studentId, resultId, changes, user) {
  const result = await findResult(studentId, resultId);
  assertEditable(result, user);
  try {
    const [row] = await db("examResults").where({ id: result.id }).update({ ...resultColumns(changes), updatedAt: db.fn.now() }).returning("*");
    return withScores(row, await settingsSvc.getSettings(result.schoolId));
  } catch (err) {
    throw duplicateExam(err, changes.exam);
  }
}

async function deleteResult(studentId, resultId, user) {
  const result = await findResult(studentId, resultId);
  assertEditable(result, user);
  await db("examResults").where({ id: result.id }).del();
}

// ---------- Fees ----------
function feeSummary(invoices) {
  const s = { billed: 0, paid: 0, balance: 0, overdue: 0, overdueCount: 0 };
  for (const i of invoices) {
    s.billed += i.amount;
    s.paid += i.paid;
    s.balance += i.balance;
    if (i.overdue) {
      s.overdue += i.balance;
      s.overdueCount += 1;
    }
  }
  s.status = s.balance === 0 ? "paid" : s.overdueCount ? "overdue" : "due";
  return s;
}

async function listFees(studentId) {
  const student = await loadStudent(studentId);
  const rows = await db("feeInvoices").where({ studentId: student.id }).orderBy([{ column: "dueDate" }, { column: "createdAt" }, { column: "id" }]);
  const invoices = (await attachPayments(rows)).map((i) => withBalance(i));
  const settings = await settingsSvc.getSettings(student.schoolId);
  return { summary: { ...feeSummary(invoices), currency: settings.currency, locale: settings.locale }, invoices };
}

// The invoice (with payments) of this student; `lock` holds it for the
// rest of the transaction so concurrent payments queue up.
async function findInvoice(studentId, invoiceId, trx = db, { lock = false } = {}) {
  const student = await loadStudent(studentId, trx);
  if (!require("../repos/users").isUuid(invoiceId)) throw ApiError.notFound("Fee not found");
  const q = trx("feeInvoices").where({ id: invoiceId, studentId: student.id });
  if (lock) q.forUpdate();
  const invoice = await q.first();
  if (!invoice) throw ApiError.notFound("Fee not found");
  return (await attachPayments([invoice], trx))[0];
}

async function invoiceOut(id, trx = db) {
  const row = await trx("feeInvoices").where({ id }).first();
  return withBalance((await attachPayments([row], trx))[0]);
}

async function createInvoice(studentId, input) {
  const student = await loadStudent(studentId);
  const [row] = await db("feeInvoices").insert({ ...input, studentId: student.id, schoolId: student.schoolId }).returning("id");
  return invoiceOut(row.id);
}

async function updateInvoice(studentId, invoiceId, changes) {
  return db.transaction(async (trx) => {
    const invoice = await findInvoice(studentId, invoiceId, trx, { lock: true });
    const paid = invoice.payments.reduce((a, p) => a + p.amount, 0);
    if (changes.amount !== undefined && changes.amount < paid) {
      throw ApiError.badRequest(`The amount can't be less than the ${settingsSvc.money(await settingsSvc.getSettings(invoice.schoolId), paid)} already paid.`);
    }
    await trx("feeInvoices").where({ id: invoice.id }).update({ ...changes, version: invoice.version + 1, updatedAt: db.fn.now() });
    return invoiceOut(invoice.id, trx);
  });
}

async function deleteInvoice(studentId, invoiceId) {
  const invoice = await findInvoice(studentId, invoiceId);
  if (invoice.payments.length) throw ApiError.conflict("This fee has payments recorded. Remove the payments first.");
  await db("feeInvoices").where({ id: invoice.id }).del();
}

async function recordPayment(studentId, invoiceId, { amount, method, paidAt, reference }) {
  return db.transaction(async (trx) => {
    // Locked: two cashiers paying at once cannot overpay.
    const invoice = await findInvoice(studentId, invoiceId, trx, { lock: true });
    const balance = invoice.amount - invoice.payments.reduce((a, p) => a + p.amount, 0);
    if (balance <= 0) throw ApiError.conflict("This fee is already fully paid.");
    if (amount > balance) throw ApiError.badRequest(`The payment is more than the ${settingsSvc.money(await settingsSvc.getSettings(invoice.schoolId), balance)} still due.`);
    const school = await trx("schools").where({ id: invoice.schoolId }).first("code");
    const year = invoice.academicYear.slice(0, 4);
    const seq = await Counter.next(`receipt:${school.code}:${year}`, trx);
    await trx("feePayments").insert({
      invoiceId: invoice.id,
      amount,
      method,
      reference: reference || null,
      paidAt: paidAt || new Date(),
      receiptNumber: `RCPT-${school.code}-${year}-${String(seq).padStart(5, "0")}`,
    });
    await trx("feeInvoices").where({ id: invoice.id }).update({ version: invoice.version + 1, updatedAt: db.fn.now() });
    return invoiceOut(invoice.id, trx);
  });
}

async function removePayment(studentId, invoiceId, paymentId) {
  return db.transaction(async (trx) => {
    const invoice = await findInvoice(studentId, invoiceId, trx, { lock: true });
    const payment = invoice.payments.find((p) => p.id === paymentId);
    if (!payment) throw ApiError.notFound("Payment not found");
    await trx("feePayments").where({ id: payment.id }).del();
    await trx("feeInvoices").where({ id: invoice.id }).update({ version: invoice.version + 1, updatedAt: db.fn.now() });
    return invoiceOut(invoice.id, trx);
  });
}

module.exports = {
  getAttendance,
  markAttendance,
  clearAttendance,
  summarise,
  listResults,
  createResult,
  updateResult,
  deleteResult,
  listFees,
  feeSummary,
  createInvoice,
  updateInvoice,
  deleteInvoice,
  recordPayment,
  removePayment,
  academicYearStart,
  notifyAbsent,
};
