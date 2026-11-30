// Read-only summaries for the Progress, Fees and Class insights pages.
const db = require("../db");
const { withScores, withBalance, attachPayments, studentPublic } = require("../domain");
const ApiError = require("../utils/ApiError");
const settingsSvc = require("./schoolSettings");
const records = require("./recordsService");

const DAY = 86400000;
const toDay = (s) => new Date(`${s}T00:00:00.000Z`);
const iso = (d) => new Date(d).toISOString().slice(0, 10);
const round1 = (n) => Math.round(n * 10) / 10;
const pct = (attended, days) => (days ? round1((attended / days) * 100) : null);
const attendedOf = (c) => (c.present || 0) + (c.late || 0) + (c.half_day || 0) * 0.5;
const daysOf = (c) => (c.present || 0) + (c.late || 0) + (c.half_day || 0) + (c.absent || 0) + (c.leave || 0);

// The school's academic year up to today, in its own time zone.
function yearRange(settings) {
  const to = settingsSvc.todayIn(settings.timezone);
  return { from: settingsSvc.academicYearStart(settings, toDay(to)), to };
}

// Homework for a student's class with that student's hand-in status.
async function homeworkFor(student, { from, to }) {
  const list = await db("homework")
    .where({ schoolId: student.schoolId, className: student.className })
    .where((w) => w.whereIn("section", [student.section || "", ""]).orWhereNull("section"))
    .where("dueDate", ">=", toDay(from))
    .orderBy([{ column: "dueDate", order: "desc" }, { column: "createdAt", order: "desc" }]);
  const subs = list.length ? await db("homeworkSubmissions").where({ studentId: student.id }).whereIn("homeworkId", list.map((h) => h.id)) : [];
  const byHw = new Map(subs.map((x) => [x.homeworkId, x]));
  const s = { total: list.length, online: 0, handedIn: 0, late: 0, marked: 0, returned: 0, missing: 0, pending: 0, averageMarkPercent: null };
  const marks = [];
  for (const h of list) {
    if (!h.onlineSubmission) continue;
    s.online += 1;
    const sub = byHw.get(h.id);
    if (!sub) {
      if (iso(h.dueDate) < to) s.missing += 1;
      else s.pending += 1;
      continue;
    }
    s.handedIn += 1;
    if (sub.late) s.late += 1;
    if (sub.status === "returned") s.returned += 1;
    if (sub.status === "graded") {
      s.marked += 1;
      if (h.maxMarks && sub.marks != null) marks.push((sub.marks / h.maxMarks) * 100);
    }
  }
  if (marks.length) s.averageMarkPercent = round1(marks.reduce((a, b) => a + b, 0) / marks.length);
  s.handInRate = s.online - s.pending ? round1((s.handedIn / (s.online - s.pending)) * 100) : null;
  const recent = list.slice(0, 6).map((h) => {
    const sub = byHw.get(h.id);
    return { id: h.id, subject: h.subject, title: h.title, dueDate: iso(h.dueDate), online: Boolean(h.onlineSubmission), status: !h.onlineSubmission ? "paper" : sub ? sub.status : iso(h.dueDate) < to ? "missing" : "pending", marks: sub?.marks ?? undefined, maxMarks: h.maxMarks || undefined, late: sub?.late || false };
  });
  return { summary: s, recent };
}

// One student's progress over the school's academic year.
async function studentProgress(studentId, { publishedOnly, withFees }) {
  const student = await db("students").where({ id: studentId }).whereNull("deletedAt").first();
  if (!student) throw ApiError.notFound("Student not found");
  const settings = await settingsSvc.getSettings(student.schoolId);
  const range = yearRange(settings);

  // Exams in date order, graded on the school's scale.
  const results = (await records.listResults(student.id, { publishedOnly }))
    .slice()
    .sort((a, b) => (a.academicYear.localeCompare(b.academicYear)) || new Date(a.examDate || a.createdAt).toISOString().localeCompare(new Date(b.examDate || b.createdAt).toISOString()));
  const exams = results.map((r) => ({ exam: r.exam, academicYear: r.academicYear, examDate: r.examDate, percentage: r.percentage, grade: r.grade, passed: r.passed, status: r.status }));
  const latest = results[results.length - 1] || null;
  const previous = results[results.length - 2] || null;
  const subjects = latest
    ? latest.subjects.map((s) => {
      const before = previous?.subjects.find((p) => p.subject.toLowerCase() === s.subject.toLowerCase());
      return { subject: s.subject, percentage: s.percentage, grade: s.grade, passed: s.passed, previous: before ? before.percentage : null, change: before ? round1(s.percentage - before.percentage) : null };
    })
    : [];

  // Attendance per month.
  const { rows } = await db.raw(
    `select to_char(date at time zone 'UTC', 'YYYY-MM') as m, status as s, count(*)::int as n
     from attendance where student_id = ? and date between ? and ? group by 1, 2`,
    [student.id, toDay(range.from), toDay(range.to)]
  );
  const months = new Map();
  for (const r of rows) {
    const m = months.get(r.m) || {};
    m[r.s] = r.n;
    months.set(r.m, m);
  }
  const monthly = [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, c]) => ({ month, schoolDays: daysOf(c), present: c.present || 0, late: c.late || 0, halfDay: c.half_day || 0, absent: c.absent || 0, leave: c.leave || 0, percentage: pct(attendedOf(c), daysOf(c)) }));
  const total = monthly.reduce((a, m) => ({ attended: a.attended + m.present + m.late + m.halfDay * 0.5, days: a.days + m.schoolDays, absent: a.absent + m.absent }), { attended: 0, days: 0, absent: 0 });

  const homework = await homeworkFor(student, range);
  const loans = await db("bookIssues").where({ studentId: student.id }).whereNull("returnedAt").select("dueAt");
  const fees = withFees ? (await records.listFees(student.id)).summary : null;
  const school = await db("schools").where({ id: student.schoolId }).first("id", "name", "code");

  return {
    student: { id: student.id, name: [student.firstName, student.middleName, student.lastName].filter(Boolean).join(" "), className: student.className, section: student.section || undefined, admissionNumber: student.admissionNumber, school: { id: school.id, name: school.name, code: school.code } },
    range,
    grading: { passPercentage: settings.passPercentage },
    results: { exams, subjects, latest: latest ? { exam: latest.exam, percentage: latest.percentage, grade: latest.grade, passed: latest.passed } : null, change: latest && previous ? round1(latest.percentage - previous.percentage) : null },
    attendance: { percentage: pct(total.attended, total.days), schoolDays: total.days, absent: total.absent, monthly },
    homework,
    library: { onLoan: loans.length, overdue: loans.filter((l) => iso(l.dueAt) < range.to).length },
    fees,
  };
}

// A class at a glance for its teacher or principal.
async function classInsights({ school, className, section }, { withFees }) {
  const schoolDoc = await db("schools").where({ id: school }).first("id", "name", "code");
  if (!schoolDoc) throw ApiError.notFound("School not found");
  const settings = await settingsSvc.getSettings(school);
  const range = yearRange(settings);
  const kids = await db("students").where({ schoolId: school, className, status: "active" }).whereNull("deletedAt")
    .modify((q) => { if (section) q.where({ section }); })
    .orderByRaw("section nulls first, roll_number nulls last, first_name, id")
    .select("id", "firstName", "lastName", "rollNumber", "section", "admissionNumber", "photoId", "photoUpdatedAt", "schoolId", "className");
  const ids = kids.map((k) => k.id);
  const anyIds = ids.length ? ids : ["00000000-0000-0000-0000-000000000000"];

  // Attendance this year per student, and the class's last 14 marked days.
  const att = await db("attendance").whereIn("studentId", anyIds).whereBetween("date", [toDay(range.from), toDay(range.to)])
    .groupBy("studentId", "status").select("studentId", "status").count({ n: "*" });
  const perStudent = new Map();
  for (const a of att) {
    const c = perStudent.get(a.studentId) || {};
    c[a.status] = a.n;
    perStudent.set(a.studentId, c);
  }
  const since = iso(Math.max(toDay(range.from).getTime(), toDay(range.to).getTime() - 30 * DAY));
  const daily = await db("attendance").whereIn("studentId", anyIds).whereBetween("date", [toDay(since), toDay(range.to)]).whereNot({ status: "holiday" })
    .groupBy("date")
    .select(
      "date",
      db.raw("sum(case when status in ('present', 'late') then 1 when status = 'half_day' then 0.5 else 0 end)::float as present"),
      db.raw("count(*)::int as marked"),
      db.raw("count(*) filter (where status = 'absent')::int as absent")
    )
    .orderBy("date", "desc")
    .limit(14);

  // Latest exam per student (staff see drafts too).
  const results = await db("examResults").whereIn("studentId", anyIds).orderByRaw("academic_year, exam_date nulls first, created_at, id");
  const latest = new Map();
  for (const r of results) latest.set(r.studentId, withScores(r, settings));

  // Online homework hand-in per student.
  const hw = await db("homework").where({ schoolId: school, className, onlineSubmission: true })
    .modify((q) => { if (section) q.where((w) => w.whereIn("section", [section, ""]).orWhereNull("section")); })
    .where("dueDate", ">=", toDay(range.from)).where("dueDate", "<", toDay(range.to))
    .select("id", "section");
  const subs = hw.length
    ? await db("homeworkSubmissions").whereIn("homeworkId", hw.map((h) => h.id)).whereIn("studentId", anyIds).groupBy("studentId").select("studentId").count({ n: "*" })
    : [];
  const handed = new Map(subs.map((x) => [x.studentId, x.n]));
  const dueFor = (k) => hw.filter((h) => !h.section || h.section === k.section).length;

  let fees = new Map();
  if (withFees) {
    const inv = (await attachPayments(await db("feeInvoices").whereIn("studentId", anyIds))).map((i) => withBalance(i));
    for (const i of inv) {
      const f = fees.get(String(i.student)) || { balance: 0, overdue: 0 };
      f.balance += i.balance;
      if (i.overdue) f.overdue += i.balance;
      fees.set(String(i.student), f);
    }
  } else fees = null;

  const rows = kids.map((k) => {
    const id = k.id;
    const c = perStudent.get(id) || {};
    const r = latest.get(id);
    const due = dueFor(k);
    const flags = [];
    const attendance = pct(attendedOf(c), daysOf(c));
    if (attendance != null && attendance < 75) flags.push("low_attendance");
    if (r && !r.passed) flags.push("failing");
    if (due && due - (handed.get(id) || 0) >= 2) flags.push("missing_homework");
    if (fees && fees.get(id)?.overdue > 0) flags.push("fees_overdue");
    const pub = studentPublic(k);
    return {
      student: { id, name: `${k.firstName} ${k.lastName}`, rollNumber: k.rollNumber || undefined, section: k.section || undefined, admissionNumber: k.admissionNumber, photoUrl: pub.photoUrl },
      attendance: { percentage: attendance, absent: c.absent || 0, schoolDays: daysOf(c) },
      latestResult: r ? { exam: r.exam, percentage: r.percentage, grade: r.grade, passed: r.passed, status: r.status } : null,
      homework: { due, handedIn: handed.get(id) || 0 },
      fees: fees ? { balance: fees.get(id)?.balance || 0, overdue: fees.get(id)?.overdue || 0 } : undefined,
      flags,
    };
  });
  const withAtt = rows.filter((r) => r.attendance.percentage != null);
  const withRes = rows.filter((r) => r.latestResult);
  const hwDue = rows.reduce((a, r) => a + r.homework.due, 0);
  return {
    school: { id: schoolDoc.id, name: schoolDoc.name, code: schoolDoc.code },
    className,
    section: section || null,
    range,
    currency: settings.currency,
    locale: settings.locale,
    summary: {
      students: rows.length,
      averageAttendance: withAtt.length ? round1(withAtt.reduce((a, r) => a + r.attendance.percentage, 0) / withAtt.length) : null,
      averageResult: withRes.length ? round1(withRes.reduce((a, r) => a + r.latestResult.percentage, 0) / withRes.length) : null,
      passRate: withRes.length ? round1((withRes.filter((r) => r.latestResult.passed).length / withRes.length) * 100) : null,
      homeworkHandInRate: hwDue ? round1((rows.reduce((a, r) => a + Math.min(r.homework.handedIn, r.homework.due), 0) / hwDue) * 100) : null,
      needsAttention: rows.filter((r) => r.flags.length).length,
      feesOverdue: fees ? rows.reduce((a, r) => a + (r.fees.overdue || 0), 0) : undefined,
    },
    daily: daily.reverse().map((d) => ({ date: iso(d.date), percentage: pct(d.present, d.marked), absent: d.absent, marked: d.marked })),
    rows,
  };
}

// Data for a printable fee receipt.
async function receipt(studentId, invoiceId, paymentId) {
  const student = await db("students").where({ id: studentId }).whereNull("deletedAt").first();
  if (!student) throw ApiError.notFound("Student not found");
  const row = await db("feeInvoices").where({ id: invoiceId, studentId: student.id }).first();
  if (!row) throw ApiError.notFound("Fee not found");
  const [inv] = await attachPayments([row]);
  const p = inv.payments.find((x) => x.id === paymentId);
  if (!p) throw ApiError.notFound("Payment not found");
  const json = withBalance(inv);
  const paidUpTo = inv.payments.filter((x) => x.paidAt <= p.paidAt).reduce((a, x) => a + x.amount, 0);
  const school = await db("schools").where({ id: student.schoolId }).first();
  const settings = await settingsSvc.getSettings(student.schoolId);
  return {
    receiptNumber: p.receiptNumber,
    paidAt: p.paidAt,
    amount: p.amount,
    amountText: settingsSvc.money(settings, p.amount),
    method: p.method,
    reference: p.reference || undefined,
    invoice: { id: json.id, title: json.title, academicYear: json.academicYear, amount: json.amount, dueDate: json.dueDate, balanceAfter: Math.max(0, json.amount - paidUpTo), balanceNow: json.balance },
    student: { id: student.id, name: [student.firstName, student.middleName, student.lastName].filter(Boolean).join(" "), admissionNumber: student.admissionNumber, className: student.className, section: student.section || undefined, father: student.father?.name },
    school: require("../utils/serialize").toPublic({ name: school.name, code: school.code, address: school.address, city: school.city, phone: school.phone, email: school.email, board: school.board }),
    currency: settings.currency,
    locale: settings.locale,
  };
}

module.exports = { studentProgress, classInsights, receipt };
