// Class attendance register: everyone in one school/class/section for a day.
const db = require("../db");
const { studentPublic } = require("../domain");
const ApiError = require("../utils/ApiError");

const toDay = (s) => new Date(`${s}T00:00:00.000Z`);

const roster = ({ school, className, section }) =>
  db("students").where({ schoolId: school, className, status: "active" }).whereNull("deletedAt").modify((q) => { if (section) q.where({ section: section.toUpperCase() }); });

async function getRegister(q) {
  const school = await db("schools").where({ id: q.school }).first("id", "name", "code");
  if (!school) throw ApiError.notFound("School not found");
  const students = await roster(q)
    .select("id", "admissionNumber", "firstName", "middleName", "lastName", "rollNumber", "section", "className", "photoId", "photoUpdatedAt", "schoolId")
    .orderByRaw("roll_number nulls last, last_name, first_name, id");
  const marks = students.length ? await db("attendance").whereIn("studentId", students.map((s) => s.id)).where({ date: toDay(q.date) }).select("studentId", "status", "note") : [];
  const byStudent = new Map(marks.map((m) => [m.studentId, m]));
  // Tell the teacher when the day is a weekly off or a listed holiday.
  const { getSettings, isSchoolDay, holidayName } = require("./schoolSettings");
  const settings = await getSettings(school.id);
  const offDay = isSchoolDay(settings, toDay(q.date)) ? null : holidayName(settings, toDay(q.date)) || "Weekly off";
  return {
    offDay,
    school: { id: school.id, name: school.name, code: school.code },
    className: q.className,
    section: q.section ? q.section.toUpperCase() : null,
    date: q.date,
    marked: marks.length,
    students: students.map((s) => {
      const m = byStudent.get(s.id);
      return { ...studentPublic(s), attendance: m ? { status: m.status, note: m.note || undefined } : null };
    }),
  };
}

// Saves the whole register in one bulk write. Every student must belong to
// the register's class, so a crafted request can't mark other students.
async function saveRegister({ school, className, section, date, entries }) {
  const ids = entries.map((e) => e.student);
  if (new Set(ids).size !== ids.length) throw ApiError.badRequest("Each student can appear only once");
  const allowed = ids.length ? await roster({ school, className, section }).whereIn("id", ids).select("id") : [];
  if (allowed.length !== ids.length) {
    throw ApiError.badRequest("Some students are not in this class or are no longer active. Reload the register.");
  }
  const day = toDay(date);
  const before = new Map((await db("attendance").whereIn("studentId", ids).where({ date: day }).select("studentId", "status")).map((a) => [a.studentId, a.status]));
  if (entries.length) {
    await db("attendance")
      .insert(entries.map((e) => ({ studentId: e.student, schoolId: school, date: day, status: e.status, note: e.note || null })))
      .onConflict(["studentId", "date"])
      .merge(["status", "note", "schoolId", "updatedAt"]);
  }
  const newlyAbsent = entries.filter((e) => e.status === "absent" && before.get(e.student) !== "absent").map((e) => e.student);
  if (newlyAbsent.length) await require("./recordsService").notifyAbsent(newlyAbsent, date);
  const counts = {};
  for (const e of entries) counts[e.status] = (counts[e.status] || 0) + 1;
  return { date, saved: entries.length, counts };
}

module.exports = { getRegister, saveRegister };
