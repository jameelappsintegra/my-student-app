// Business rules and value lists that used to live in the Mongoose models.
// Pure functions: no database access except Counter.next().
const db = require("./db");
const { toPublic } = require("./utils/serialize");

// ---- people -----------------------------------------------------------

function buildDedupeKey({ firstName, lastName, dateOfBirth }) {
  const dob = new Date(dateOfBirth).toISOString().slice(0, 10);
  return `${firstName.trim().toLowerCase()}|${lastName.trim().toLowerCase()}|${dob}`;
}

// Columns copied between an application and a student record.
const PERSONAL_FIELDS = [
  "firstName", "middleName", "lastName", "dateOfBirth", "gender", "bloodGroup", "nationality", "address",
  "previousAddress", "previousAddressSame", "previousSchool", "father", "mother", "guardian", "emergencyContact",
];
const JSON_FIELDS = ["father", "mother", "guardian", "emergencyContact"];

// Prepares an input object for insert/update: nested contact details as
// JSON, empty strings and undefined dropped.
function personRow(input) {
  const out = {};
  for (const [k, v] of Object.entries(input)) {
    if (v === undefined) continue;
    out[k] = JSON_FIELDS.includes(k) && v !== null ? JSON.stringify(v) : v;
  }
  // "Same as current": no separate previous address is kept.
  if (out.previousAddressSame === true) out.previousAddress = null;
  return out;
}

// ---- students ---------------------------------------------------------

// API shape of a student row (school may be an id or a loaded school row).
function studentPublic(row, school) {
  if (!row) return row;
  const ret = toPublic(row);
  delete ret.medicalNotes;
  delete ret.photoId;
  delete ret.photoUpdatedAt;
  ret.photoUrl = row.photoId ? `/api/students/${row.id}/photo?v=${new Date(row.photoUpdatedAt).getTime()}` : null;
  const sc = school || ret.school;
  if (sc && typeof sc === "object" && (sc.name || sc.code)) ret.school = { id: String(sc.id), name: sc.name, code: sc.code };
  else if (sc) ret.school = { id: String(sc) };
  return ret;
}

// ---- attendance, fees, certificates, shares ---------------------------

const ATTENDANCE_STATUSES = ["present", "absent", "late", "half_day", "leave", "holiday"];
const PAYMENT_METHODS = ["cash", "upi", "card", "bank_transfer", "cheque"];
const CERTIFICATE_TYPES = ["transfer", "bonafide", "character", "study"];
// What another school may ask to see. Fees are never shared between schools.
const SHARE_SCOPES = ["academic", "attendance", "personal"];
const SHARE_STATUSES = ["pending", "approved", "rejected", "revoked"];
const AUDIENCES = ["everyone", "parents", "students", "staff"];
const NOTIFICATION_TYPES = ["announcement", "attendance", "result", "fee", "homework", "leave", "share", "timetable", "transport", "library", "certificate", "admission", "general"];

// Invoice + its payments → API shape with paid, balance, status, overdue.
function withBalance(invoice, payments = invoice.payments || [], today = new Date()) {
  const ret = toPublic({ ...invoice });
  delete ret.payments;
  ret.payments = payments.map((p) => {
    const out = toPublic({ ...p });
    delete out.invoice;
    return out;
  });
  const paid = ret.payments.reduce((a, p) => a + Number(p.amount), 0);
  ret.paid = paid;
  ret.balance = Math.max(0, ret.amount - paid);
  const status = ret.balance === 0 ? "paid" : paid > 0 ? "partial" : "unpaid";
  ret.status = status;
  ret.overdue = status !== "paid" && new Date(ret.dueDate) < today;
  return ret;
}

// Loads invoices (rows) with their payments, oldest payment first.
async function attachPayments(invoices, trx = db) {
  if (!invoices.length) return invoices;
  const pays = await trx("feePayments").whereIn("invoiceId", invoices.map((i) => i.id)).orderBy([{ column: "paidAt" }, { column: "createdAt" }]);
  const by = new Map();
  for (const p of pays) by.set(p.invoiceId, [...(by.get(p.invoiceId) || []), p]);
  return invoices.map((i) => ({ ...i, payments: by.get(i.id) || [] }));
}

// ---- exam results -----------------------------------------------------

const GRADE_BANDS = [[91, "A1"], [81, "A2"], [71, "B1"], [61, "B2"], [51, "C1"], [41, "C2"], [33, "D"], [0, "E"]];
const PASS_PERCENT = 33;
const gradeFor = (pct) => GRADE_BANDS.find(([min]) => pct >= min)[1];
const round1 = (n) => Math.round(n * 10) / 10;

// Result → API shape with percentages, grades and pass/fail, using the
// school's grading scale when given.
function withScores(row, scale) {
  const ret = row.id ? toPublic(row) : { ...row };
  const bands = scale?.gradingScale?.length ? [...scale.gradingScale].sort((a, b) => b.min - a.min) : null;
  const grade = (pct) => (bands ? (bands.find((b) => pct >= b.min) || bands[bands.length - 1]).grade : gradeFor(pct));
  const pass = scale?.passPercentage ?? PASS_PERCENT;
  ret.subjects = (ret.subjects || []).map((s) => {
    const pct = (s.marks / s.maxMarks) * 100;
    return { subject: s.subject, maxMarks: s.maxMarks, marks: s.marks, percentage: round1(pct), grade: grade(pct), passed: pct >= pass };
  });
  const total = ret.subjects.reduce((a, s) => a + s.marks, 0);
  const max = ret.subjects.reduce((a, s) => a + s.maxMarks, 0);
  const pct = max ? (total / max) * 100 : 0;
  ret.total = total;
  ret.maxTotal = max;
  ret.percentage = round1(pct);
  ret.grade = grade(pct);
  ret.passed = ret.subjects.every((s) => s.passed);
  return ret;
}

// ---- library ----------------------------------------------------------

function bookPublic(row) {
  const ret = toPublic(row);
  ret.available = Math.max(0, (ret.copies || 0) - (ret.issued || 0));
  return ret;
}

// ---- numbering --------------------------------------------------------

// Atomically increments and returns a named counter (inside `trx` when
// given, so a rolled-back transaction gives the number back).
const Counter = {
  async next(key, trx = db) {
    const { rows } = await trx.raw(
      "insert into counters (key, seq) values (?, 1) on conflict (key) do update set seq = counters.seq + 1 returning seq",
      [key]
    );
    return rows[0].seq;
  },
};

module.exports = {
  buildDedupeKey, PERSONAL_FIELDS, JSON_FIELDS, personRow, studentPublic,
  ATTENDANCE_STATUSES, PAYMENT_METHODS, CERTIFICATE_TYPES, SHARE_SCOPES, SHARE_STATUSES, AUDIENCES, NOTIFICATION_TYPES,
  withBalance, attachPayments, GRADE_BANDS, PASS_PERCENT, gradeFor, withScores, bookPublic, Counter,
};
