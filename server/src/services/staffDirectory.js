// Who works where. Teachers belong to a school through their class
// assignments; principals, school admins and librarians through
// user_schools. Used by staff attendance, leave, payroll and messaging.
const db = require("../db");

const STAFF_ROLES = ["principal", "schooladmin", "teacher", "librarian"];
const isStaff = (user) => STAFF_ROLES.includes(user?.role);

// School ids a staff member works at.
function schoolsOf(user) {
  if (user.role === "teacher") return [...new Set((user.assignments || []).map((a) => String(a.school)))];
  return (user.schools || []).map(String);
}

// Active staff of a school: [{ id, name, username, role }].
async function staffOfSchool(schoolId) {
  const sid = String(schoolId);
  const viaSchools = db("users as u").join("userSchools as s", "s.userId", "u.id").where("s.schoolId", sid).select("u.id");
  const viaClasses = db("users as u").join("userAssignments as a", "a.userId", "u.id").where("a.schoolId", sid).select("u.id");
  return db("users")
    .whereIn("id", viaSchools.union(viaClasses))
    .whereIn("role", STAFF_ROLES)
    .where({ active: true })
    .orderBy([{ column: "name" }, { column: "username" }])
    .select("id", "name", "username", "role");
}

// Does this staff member work at that school?
const worksAt = (user, schoolId) => user.role === "admin" || schoolsOf(user).includes(String(schoolId));

module.exports = { STAFF_ROLES, isStaff, schoolsOf, staffOfSchool, worksAt };
