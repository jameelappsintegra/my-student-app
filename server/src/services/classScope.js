// Which classes a user may read or post to, as where-callbacks over
// class-level rows with school_id, class_name and section (homework,
// announcements, timetable).
const db = require("../db");
const { SCHOOL_ROLES, schoolIds, familyIds, isFamily, NOTHING } = require("../middleware/authorize");

// Kept for callers that used to convert ids; ids are plain uuid strings now.
const oid = (x) => String(x?._id || x?.id || x);

// Where-callback over class-level rows the user may see, or null for "all".
// `t` is the table alias.
async function classFilter(user, t) {
  const c = (name) => (t ? `${t}.${name}` : name);
  if (user.role === "admin") return null;
  if (SCHOOL_ROLES.includes(user.role)) {
    const ids = schoolIds(user);
    return ids.length ? (b) => b.whereIn(c("schoolId"), ids) : NOTHING;
  }
  // Each class: rows for that class, for every section ("" or null) or for
  // the class's own section.
  const byClasses = (list) => (b) =>
    b.where((q) => {
      for (const k of list) {
        q.orWhere((w) => {
          w.where(c("schoolId"), String(k.school)).andWhere(c("className"), k.className);
          if (k.section) w.andWhere((s) => s.whereIn(c("section"), [k.section, ""]).orWhereNull(c("section")));
        });
      }
    });
  if (user.role === "teacher") {
    const list = user.assignments || [];
    return list.length ? byClasses(list) : NOTHING;
  }
  if (isFamily(user)) {
    const kids = await db("students").whereIn("id", familyIds(user)).whereNull("deletedAt").select("schoolId", "className", "section");
    if (!kids.length) return NOTHING;
    return (b) =>
      b.where((q) => {
        for (const k of kids) {
          q.orWhere((w) => {
            w.where(c("schoolId"), k.schoolId).andWhere(c("className"), k.className);
            w.andWhere((s) => s.whereIn(c("section"), [k.section || "", ""]).orWhereNull(c("section")));
          });
        }
      });
  }
  return NOTHING;
}

// Schools a user may read settings and calendars for, or null for all.
async function visibleSchoolIds(user) {
  if (user.role === "admin") return null;
  if (isFamily(user)) {
    const kids = await db("students").whereIn("id", familyIds(user)).whereNull("deletedAt").select("schoolId");
    return [...new Set(kids.map((k) => k.schoolId))];
  }
  return schoolIds(user);
}

module.exports = { classFilter, visibleSchoolIds, oid };
