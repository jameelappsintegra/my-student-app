// Which side-menu items each person sees.
//
// Two layers, both "hide these links":
//  - for everyone with a role, set by the super admin (app_settings "menu");
//  - for a school's teachers, parents, students and librarians, set by that
//    school's principal (schools.settings.menuHidden).
// Hiding only tidies the menu; what a person may open is still decided by
// their permissions.
const db = require("../db");
const ApiError = require("../utils/ApiError");
const { ROLES, permissionsFor } = require("../constants/permissions");
const { schoolIds, familyIds } = require("../middleware/authorize");

// Every menu link that can be hidden (Home and My account always show).
const LINKS = [
  "/attendance", "/homework", "/timetable", "/calendar", "/announcements", "/leave",
  "/students", "/progress", "/fees", "/insights", "/admissions", "/results", "/students/promote",
  "/reports", "/certificates", "/shares", "/library", "/transport",
  "/messages", "/meetings", "/gallery", "/exams", "/lessons", "/front-office", "/enquiries", "/staff",
  "/schools", "/users", "/settings", "/audit",
];

// The super admin runs the platform, not a school's day: by default their
// menu leaves out the day-to-day school pages.
const DEFAULT_HIDDEN = {
  admin: ["/attendance", "/homework", "/timetable", "/calendar", "/announcements", "/leave", "/insights",
    "/results", "/students/promote", "/certificates", "/shares", "/library", "/transport",
    "/messages", "/meetings", "/gallery", "/lessons", "/front-office", "/enquiries", "/staff"],
};

// Roles a principal looks after in their school.
const SCHOOL_ROLES = ["teacher", "parent", "student", "librarian"];
const KEY = "menu";

const clean = (links) => [...new Set((links || []).filter((l) => LINKS.includes(l)))];

async function globalHidden() {
  const row = await db("appSettings").where({ key: KEY }).first("value");
  const stored = row?.value?.hidden || {};
  return Object.fromEntries(ROLES.map((r) => [r, clean(stored[r] !== undefined ? stored[r] : DEFAULT_HIDDEN[r])]));
}

// The schools whose menu rules apply to this person.
async function schoolsOf(user) {
  const ids = schoolIds(user);
  if (ids === null) return [];
  if (ids.length) return ids;
  const family = familyIds(user);
  if (!family.length) return [];
  const rows = await db("students").whereIn("id", family).distinct("schoolId");
  return rows.map((r) => String(r.schoolId)).filter(Boolean);
}

const schoolHidden = (settings) => {
  const m = settings?.menuHidden || {};
  return Object.fromEntries(SCHOOL_ROLES.map((r) => [r, clean(m[r])]));
};

// Links hidden from this person's menu.
async function hiddenFor(user) {
  const hidden = new Set((await globalHidden())[user.role] || []);
  if (SCHOOL_ROLES.includes(user.role)) {
    const ids = await schoolsOf(user);
    if (ids.length) {
      const rows = await db("schools").whereIn("id", ids).select("settings");
      // Hidden only when every one of their schools hides it, so a teacher
      // in two schools keeps what either school uses.
      const sets = rows.map((r) => new Set(schoolHidden(r.settings)[user.role]));
      if (sets.length) LINKS.filter((l) => sets.every((s) => s.has(l))).forEach((l) => hidden.add(l));
    }
  }
  return [...hidden];
}

const permissionMap = (roles) => Object.fromEntries(roles.map((r) => [r, permissionsFor(r)]));

// What this person may change, for the menu settings card.
async function manageFor(user) {
  if (user.role === "admin") {
    const schools = await db("schools").orderBy("name").select("id", "name", "settings");
    return {
      global: { roles: ROLES, hidden: await globalHidden(), defaults: DEFAULT_HIDDEN },
      school: { roles: SCHOOL_ROLES, schools: schools.map((s) => ({ id: s.id, name: s.name, hidden: schoolHidden(s.settings) })) },
      permissions: permissionMap(ROLES),
    };
  }
  if (user.role === "principal") {
    const ids = schoolIds(user);
    const schools = ids.length ? await db("schools").whereIn("id", ids).orderBy("name").select("id", "name", "settings") : [];
    return {
      school: { roles: SCHOOL_ROLES, schools: schools.map((s) => ({ id: s.id, name: s.name, hidden: schoolHidden(s.settings) })) },
      permissions: permissionMap(SCHOOL_ROLES),
    };
  }
  return null;
}

async function saveGlobal(role, links) {
  const row = await db("appSettings").where({ key: KEY }).first("value");
  const value = { hidden: { ...(row?.value?.hidden || {}), [role]: clean(links) } };
  await db("appSettings").insert({ key: KEY, value: JSON.stringify(value) }).onConflict("key")
    .merge({ value: JSON.stringify(value), updatedAt: db.fn.now() });
}

async function saveSchool(user, schoolId, role, links) {
  const ids = schoolIds(user);
  const allowed = user.role === "admin" || (user.role === "principal" && ids.includes(String(schoolId)));
  if (!allowed) throw ApiError.notFound("School not found");
  const school = await db("schools").where({ id: String(schoolId) }).first("id", "name", "settings");
  if (!school) throw ApiError.notFound("School not found");
  const settings = { ...(school.settings || {}) };
  settings.menuHidden = { ...(settings.menuHidden || {}), [role]: clean(links) };
  await db("schools").where({ id: school.id }).update({ settings: JSON.stringify(settings), updatedAt: db.fn.now() });
  return school;
}

module.exports = { LINKS, DEFAULT_HIDDEN, SCHOOL_ROLES, hiddenFor, manageFor, saveGlobal, saveSchool };
