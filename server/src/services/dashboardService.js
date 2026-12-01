const db = require("../db");
const { PENDING_ADMISSION_STATUSES } = require("../constants");
const { toPublic } = require("../utils/serialize");

async function attendanceOn(day, school) {
  const rows = await db("attendance")
    .where({ date: day })
    .modify((q) => { if (school) q.where({ schoolId: school }); })
    .groupBy("status")
    .select("status")
    .count({ n: "*" });
  const c = Object.fromEntries(rows.map((r) => [r.status, r.n]));
  const marked = rows.reduce((a, r) => a + r.n, 0) - (c.holiday || 0);
  const attended = (c.present || 0) + (c.late || 0) + (c.half_day || 0) * 0.5;
  return {
    date: day.toISOString().slice(0, 10),
    marked,
    present: (c.present || 0) + (c.late || 0) + (c.half_day || 0),
    absent: (c.absent || 0) + (c.leave || 0),
    percentage: marked ? Math.round((attended / marked) * 1000) / 10 : null,
  };
}

// Billed, collected, outstanding and overdue across invoices.
async function feeTotals(school) {
  const { rows } = await db.raw(
    `with i as (
       select f.amount, f.due_date, coalesce((select sum(p.amount) from fee_payments p where p.invoice_id = f.id), 0) as paid
       from fee_invoices f ${school ? "where f.school_id = ?" : ""}
     )
     select coalesce(sum(amount), 0) as billed,
            coalesce(sum(paid), 0) as collected,
            coalesce(sum(case when due_date < now() then greatest(0, amount - paid) else 0 end), 0) as overdue_amount,
            count(*) filter (where due_date < now() and paid < amount) as overdue_invoices
     from i`,
    school ? [school] : []
  );
  const r = rows[0];
  return { billed: r.billed, collected: r.collected, outstanding: r.billed - r.collected, overdue: r.overdueAmount, overdueInvoices: r.overdueInvoices };
}

async function getSummary({ school } = {}) {
  const bySchool = (q, col = "schoolId") => q.modify((b) => { if (school) b.where(col, school); });
  const count = async (q) => (await q.count({ n: "*" }))[0].n;
  const [totalStudents, pendingAdmissions, approvedAwaitingEnrolment, studentsByClass, recentAdmissions] = await Promise.all([
    count(bySchool(db("students").whereNull("deletedAt").where({ status: "active" }))),
    count(bySchool(db("admissions").whereIn("status", PENDING_ADMISSION_STATUSES))),
    count(bySchool(db("admissions").where({ status: "approved" }))),
    bySchool(db("students").whereNull("deletedAt").where({ status: "active" })).groupBy("className").select("className").count({ n: "*" }).orderBy("className"),
    bySchool(db("admissions"))
      .select("id", "applicationNumber", "firstName", "lastName", "classApplied", "status", "createdAt")
      .orderBy([{ column: "createdAt", order: "desc" }, { column: "id", order: "desc" }])
      .limit(5),
  ]);

  // Latest day with attendance marked (today on a school day), and the one
  // before it for comparison.
  const latest = await bySchool(db("attendance").whereNot({ status: "holiday" })).orderBy("date", "desc").first("date");
  const before = latest ? await bySchool(db("attendance").whereNot({ status: "holiday" })).where("date", "<", latest.date).orderBy("date", "desc").first("date") : null;
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const weekAgo = new Date(now.getTime() - 7 * 86400000);
  const sixMonthsAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
  const { rows: monthly } = await db.raw(
    `select to_char(date at time zone 'UTC', 'YYYY-MM') as month,
            round(100.0 * sum(case when status in ('present', 'late') then 1 when status = 'half_day' then 0.5 else 0 end)
                  / nullif(count(*), 0), 1)::float as percentage
     from attendance where status <> 'holiday' and date >= ? ${school ? "and school_id = ?" : ""}
     group by 1 order by 1`,
    school ? [sixMonthsAgo, school] : [sixMonthsAgo]
  );
  const [newStudentsThisMonth, newApplicationsThisWeek, previousAttendance] = await Promise.all([
    count(bySchool(db("students").whereNull("deletedAt").where({ status: "active" }).where("createdAt", ">=", monthStart))),
    count(bySchool(db("admissions").whereNot({ status: "draft" }).where("createdAt", ">=", weekAgo))),
    before ? attendanceOn(before.date, school) : null,
  ]);
  const [schools, counts, attendance, fees] = await Promise.all([
    db("schools").modify((q) => { if (school) q.where({ id: school }); }).select("id", "name", "code", "active").orderBy([{ column: "name" }, { column: "id" }]),
    db("students").whereNull("deletedAt").where({ status: "active" }).groupBy("schoolId").select("schoolId").count({ n: "*" }),
    latest ? attendanceOn(latest.date, school) : null,
    feeTotals(school),
  ]);
  const bySchoolCount = new Map(counts.map((r) => [r.schoolId, r.n]));

  return {
    // Real comparisons for the dashboard cards (no made-up trends).
    trends: {
      newStudentsThisMonth,
      newApplicationsThisWeek,
      attendanceChange: attendance?.percentage != null && previousAttendance?.percentage != null
        ? Math.round((attendance.percentage - previousAttendance.percentage) * 10) / 10
        : null,
      attendancePreviousDate: previousAttendance?.date || null,
    },
    attendanceByMonth: monthly.map((m) => ({ month: m.month, percentage: m.percentage })),
    studentsBySchool: schools.map((s) => ({ id: s.id, name: s.name, code: s.code, active: s.active, count: bySchoolCount.get(s.id) || 0 })),
    attendance,
    fees,
    totalStudents,
    pendingAdmissions,
    approvedAwaitingEnrolment,
    studentsByClass: studentsByClass.map((r) => ({ className: r.className, count: r.n })),
    recentAdmissions: recentAdmissions.map(toPublic),
  };
}

module.exports = { getSummary };
