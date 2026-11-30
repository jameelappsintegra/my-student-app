// In-app notices for admissions: who hears about a new application and
// about a new student joining a class.
const db = require("../db");
const { notify, staffFor } = require("./notificationService");

const name = (p) => [p.firstName, p.lastName].filter(Boolean).join(" ");
const notMe = (ids, me) => ids.filter((id) => String(id) !== String(me?._id || me?.id || ""));

// A submitted application goes to everyone who should know about it:
// super admins and the school's admins (who decide it), its principals,
// and the teachers of the class applied for (any section).
async function notifyNewApplication(admission, actor) {
  const school = String(admission.school?.id || admission.schoolId || admission.school);
  const [admins, schoolStaff, teachers, s] = await Promise.all([
    db("users").where({ role: "admin", active: true }).select("id"),
    db("users as u").join("userSchools as us", "us.userId", "u.id").whereIn("u.role", ["principal", "schooladmin"]).where({ "u.active": true, "us.schoolId": school }).distinct("u.id"),
    db("users as u").join("userAssignments as a", "a.userId", "u.id").where({ "u.role": "teacher", "u.active": true, "a.schoolId": school, "a.className": admission.classApplied }).distinct("u.id"),
    db("schools").where({ id: school }).first("code"),
  ]);
  const body = `${admission.applicationNumber} · Class ${admission.classApplied}${s?.code ? ` · ${s.code}` : ""}`;
  const title = `New application: ${name(admission)}`;
  // Staff who can open applications get a link to it; teachers can't, so
  // theirs opens their students list for that class instead.
  const sent = await notify(notMe([...admins, ...schoolStaff].map((u) => u.id), actor), {
    type: "admission", title, body,
    link: `/admissions?search=${encodeURIComponent(admission.applicationNumber)}`,
  });
  return sent + (await notify(notMe(teachers.map((u) => u.id), actor), {
    type: "admission", title, body: `${body}. You'll be told when they join.`,
    link: `/students?school=${school}&className=${encodeURIComponent(admission.classApplied)}`,
  }));
}

// An enrolled student: their class teachers and the school's principals.
async function notifyEnrolled(student, actor) {
  const to = notMe(await staffFor(student.school?.id || student.schoolId || student.school, student.className, student.section), actor);
  return notify(to, {
    type: "admission",
    title: `New student: ${name(student)}`,
    body: `${student.admissionNumber} joined Class ${student.className}${student.section ? ` ${student.section}` : ""}.`,
    link: `/students/${student.id}`,
  });
}

module.exports = { notifyNewApplication, notifyEnrolled };
