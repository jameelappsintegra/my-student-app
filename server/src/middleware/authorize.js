// Authorization: permission checks plus record-level scoping. A teacher or
// parent asking for a student outside their scope gets 404, the same answer
// as for a student that doesn't exist, so ids can't be probed.
const db = require("../db");
const ApiError = require("../utils/ApiError");
const { can } = require("../constants/permissions");

// Scopes are knex where-callbacks: qb.where(studentScope(user)).
const NOTHING = (b) => b.whereRaw("false");
const ALL = (b) => b;
// Roles linked to whole schools through user.schools.
const SCHOOL_ROLES = ["principal", "librarian", "schooladmin"];
const linkedSchools = (user) => (user.schools || []).map((s) => String(s._id || s));

function requirePermission(permission) {
  return (req, _res, next) => {
    if (can(req.user, permission)) return next();
    req.log?.warn({ event: "authz.denied", permission, role: req.user?.role }, "Permission denied");
    return next(new ApiError(403, "You don't have permission to do that."));
  };
}

// Students a parent or student account belongs to.
const familyIds = (user) =>
  user?.role === "parent" ? (user.children || []).map((c) => String(c._id || c))
    : user?.role === "student" && user.student ? [String(user.student._id || user.student)]
      : [];
const isFamily = (user) => user?.role === "parent" || user?.role === "student";

// Where-callback limiting students (table alias `t`) to what this user may
// see: qb.where(studentScope(user)).
function studentScope(user, t = "students") {
  if (!user) return NOTHING;
  if (user.role === "admin") return ALL;
  if (user.role === "teacher") {
    const list = user.assignments || [];
    if (!list.length) return NOTHING;
    return (b) =>
      b.where((q) => {
        for (const a of list) {
          q.orWhere((w) => {
            w.where(`${t}.schoolId`, String(a.school)).andWhere(`${t}.className`, a.className);
            if (a.section) w.andWhere(`${t}.section`, a.section);
          });
        }
      });
  }
  if (SCHOOL_ROLES.includes(user.role)) {
    const list = linkedSchools(user);
    return list.length ? (b) => b.whereIn(`${t}.schoolId`, list) : NOTHING;
  }
  if (isFamily(user)) {
    const kids = familyIds(user);
    return kids.length ? (b) => b.whereIn(`${t}.id`, kids) : NOTHING;
  }
  return NOTHING;
}

// A students query limited to the user's scope (not deleted unless asked).
const scoped = (user, t = "students") => (b) => b.where(studentScope(user, t));

// For /students/:id/... routes.
async function requireStudentAccess(req, _res, next) {
  try {
    if (req.user.role === "admin") return next();
    const id = req.params.id;
    if (!require("../repos/users").isUuid(id)) return next(ApiError.badRequest("Invalid id"));
    const ok = await db("students").where({ id, deletedAt: null }).where(studentScope(req.user)).first("id");
    if (ok) return next();
    // Not theirs: an approved cross-school share may still allow reading.
    const share = await require("../services/shareService").activeShare(req.user, id);
    if (!share || !(await db("students").where({ id, deletedAt: null }).first("id"))) return next(ApiError.notFound("Student not found"));
    if (req.method !== "GET") return next(new ApiError(403, "Shared records are read-only."));
    req.share = { scopes: share.scopes, expiresAt: share.expiresAt };
    return next();
  } catch (err) {
    return next(err);
  }
}

// Under a share, each kind of record needs its scope.
const shareAllows = (scope) => (req, _res, next) =>
  !req.share || req.share.scopes.includes(scope)
    ? next()
    : next(new ApiError(403, `Your access to this student doesn't include ${scope} records.`));

// Teachers may only run the register for a class they are assigned to.
function canTeach(user, { school, className, section }) {
  if (user.role === "admin") return true;
  if (user.role === "principal" || user.role === "schooladmin") return linkedSchools(user).includes(String(school));
  if (user.role !== "teacher") return false;
  return (user.assignments || []).some(
    (a) =>
      String(a.school) === String(school) &&
      a.className === className &&
      (!a.section || (section && a.section === section.toUpperCase()))
  );
}

// Where-callback over `schools` (or a table with the school's id in
// column `col`): the schools a user can see.
function schoolScope(user, col = "id") {
  const ids = schoolIds(user);
  if (ids === null) return ALL;
  return ids.length ? (b) => b.whereIn(col, ids) : NOTHING;
}

// School ids a user may see, or null for all (admin).
function schoolIds(user) {
  if (user.role === "admin") return null;
  if (SCHOOL_ROLES.includes(user.role)) return linkedSchools(user);
  if (user.role === "teacher") return [...new Set((user.assignments || []).map((a) => String(a.school)))];
  return [];
}

module.exports = { NOTHING, ALL, SCHOOL_ROLES, familyIds, isFamily, requirePermission, studentScope, scoped, requireStudentAccess, shareAllows, canTeach, schoolScope, schoolIds };
