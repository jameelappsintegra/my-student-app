// Sends notifications. Today only the in-app channel exists; an email, SMS
// or WhatsApp channel plugs in here (each must report its own delivery
// result; nothing here claims a message was delivered elsewhere).
const db = require("../db");

const idOf = (x) => String(x?._id || x?.id || x);

async function notify(userIds, { type = "general", title, body, link }, trx = db) {
  const ids = [...new Set((userIds || []).map(idOf))];
  if (!ids.length) return 0;
  await trx("notifications").insert(ids.map((userId) => ({ userId, type, title, body, link })));
  return ids.length;
}

// Parent and student accounts linked to any of these students. Each comes
// back with `children`: the students it is linked to.
async function parentsOf(studentIds) {
  const ids = [...new Set((studentIds || []).map(idOf))];
  if (!ids.length) return [];
  const [parents, students] = await Promise.all([
    db("users as u").join("userChildren as c", "c.userId", "u.id").where("u.active", true).where("u.role", "parent").whereIn("c.studentId", ids).distinct("u.id"),
    db("users").where({ active: true, role: "student" }).whereIn("studentId", ids).select("id", "studentId"),
  ]);
  const kids = parents.length
    ? await db("userChildren").whereIn("userId", parents.map((p) => p.id)).orderBy(["userId", "position"])
    : [];
  const byParent = new Map();
  for (const k of kids) byParent.set(k.userId, [...(byParent.get(k.userId) || []), k.studentId]);
  return [
    ...parents.map((p) => ({ _id: p.id, id: p.id, role: "parent", children: byParent.get(p.id) || [] })),
    ...students.map((s) => ({ _id: s.id, id: s.id, role: "student", children: [s.studentId] })),
  ];
}

// Teachers assigned to the class (any section, or this section) and the
// school's principals.
async function staffFor(school, className, section) {
  const sid = idOf(school);
  const teachers = await db("users as u")
    .join("userAssignments as a", "a.userId", "u.id")
    .where({ "u.role": "teacher", "u.active": true, "a.schoolId": sid, "a.className": className })
    .modify((q) => {
      if (section) q.where((w) => w.where("a.section", section).orWhereNull("a.section"));
    })
    .distinct("u.id");
  const principals = await db("users as u").join("userSchools as s", "s.userId", "u.id").where({ "u.role": "principal", "u.active": true, "s.schoolId": sid }).distinct("u.id");
  return [...new Set([...teachers, ...principals].map((u) => u.id))];
}

module.exports = { notify, parentsOf, staffFor };
