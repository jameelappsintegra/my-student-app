// In-app notices for admissions: who hears about a new application and
// about a new student joining a class.
const mongoose = require("mongoose");
const User = require("../models/User");
const School = require("../models/School");
const { notify, staffFor } = require("./notificationService");

const name = (p) => [p.firstName, p.lastName].filter(Boolean).join(" ");
const notMe = (ids, me) => ids.filter((id) => String(id) !== String(me?._id || me?.id || ""));

// A submitted application: the admins (who decide it) and the principals of
// that school (who can open it read-only).
async function notifyNewApplication(admission, actor) {
  const school = new mongoose.Types.ObjectId(String(admission.school?._id || admission.school));
  const [admins, principals, s] = await Promise.all([
    User.find({ role: "admin", active: true }).select("_id").lean(),
    User.find({ role: "principal", active: true, schools: school }).select("_id").lean(),
    School.findById(school).select("code").lean(),
  ]);
  const to = notMe([...admins, ...principals].map((u) => u._id), actor);
  return notify(to, {
    type: "admission",
    title: `New application: ${name(admission)}`,
    body: `${admission.applicationNumber} · Class ${admission.classApplied}${s?.code ? ` · ${s.code}` : ""}`,
    link: `/admissions?search=${encodeURIComponent(admission.applicationNumber)}`,
  });
}

// An enrolled student: their class teachers and the school's principals.
async function notifyEnrolled(student, actor) {
  const to = notMe(await staffFor(student.school, student.className, student.section), actor);
  return notify(to, {
    type: "admission",
    title: `New student: ${name(student)}`,
    body: `${student.admissionNumber} joined Class ${student.className}${student.section ? ` ${student.section}` : ""}.`,
    link: `/students/${student._id}`,
  });
}

module.exports = { notifyNewApplication, notifyEnrolled };
