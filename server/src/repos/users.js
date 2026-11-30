// Users with their links (a teacher's classes, the schools a principal,
// librarian or school admin works for, a parent's children), loaded from
// users + user_assignments + user_schools + user_children.
//
// A loaded user is a plain object shaped like before: `id` and `_id` (both
// the uuid string), `assignments: [{ school, className, section }]`,
// `schools: [id]`, `children: [id]`, `student`, `grants`, plus toJSON() for
// the API (permissions and photoUrl added, secrets removed).
const db = require("../db");
const { permissionsFor } = require("../constants/permissions");

const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;
const SECRET = ["passwordHash", "failedLogins", "lockedUntil"];

function toJSON() {
  const out = {};
  for (const [k, v] of Object.entries(this)) {
    if (k === "_id" || k === "photoId" || k === "photoUpdatedAt" || SECRET.includes(k) || typeof v === "function") continue;
    out[k] = v;
  }
  out.permissions = permissionsFor(this.role, this.grants || []);
  out.photoUrl = this.photoId ? `/api/users/${this.id}/photo?v=${new Date(this.photoUpdatedAt).getTime()}` : null;
  for (const k of ["assignments", "schools", "children"]) if (!out[k]?.length) delete out[k];
  if (!out.grants?.length) delete out.grants;
  if (!out.student) delete out.student;
  return out;
}

function shape(row, links) {
  const u = { ...row, _id: row.id };
  const a = links.assignments.get(row.id);
  const s = links.schools.get(row.id);
  const c = links.children.get(row.id);
  u.assignments = a ? a.map((x) => ({ school: x.schoolId, className: x.className, ...(x.section ? { section: x.section } : {}) })) : [];
  u.schools = s || [];
  u.children = c || [];
  u.student = row.studentId || undefined;
  delete u.studentId;
  u.grants = row.grants || [];
  Object.defineProperty(u, "toJSON", { value: toJSON, enumerable: false });
  return u;
}

async function loadLinks(ids, trx = db) {
  const empty = { assignments: new Map(), schools: new Map(), children: new Map() };
  if (!ids.length) return empty;
  const [a, s, c] = await Promise.all([
    trx("userAssignments").whereIn("userId", ids).orderBy(["userId", "position"]),
    trx("userSchools").whereIn("userId", ids).orderBy(["userId", "position"]),
    trx("userChildren").whereIn("userId", ids).orderBy(["userId", "position"]),
  ]);
  const group = (rows, pick) => rows.reduce((m, r) => m.set(r.userId, [...(m.get(r.userId) || []), pick(r)]), new Map());
  return { assignments: group(a, (r) => r), schools: group(s, (r) => r.schoolId), children: group(c, (r) => r.studentId) };
}

// Rows from `users` → full user objects (links attached).
async function hydrate(rows, trx = db, { withSecrets = false } = {}) {
  const list = rows.filter(Boolean).map((r) => {
    if (withSecrets) return r;
    const c = { ...r };
    for (const k of SECRET) delete c[k];
    return c;
  });
  const links = await loadLinks(list.map((r) => r.id), trx);
  return list.map((r) => shape(r, links));
}

async function findById(id, { withSecrets = false, trx = db } = {}) {
  if (!isUuid(id)) return null;
  const row = await trx("users").where({ id }).first();
  return row ? (await hydrate([row], trx, { withSecrets }))[0] : null;
}

async function findByUsername(username, opts = {}) {
  const row = await db("users").where({ username: String(username).toLowerCase() }).first();
  return row ? (await hydrate([row], db, opts))[0] : null;
}

// Replaces a user's links. `changes` may hold assignments, schools, children.
async function setLinks(trx, userId, { assignments, schools, children }) {
  if (assignments !== undefined) {
    await trx("userAssignments").where({ userId }).del();
    if (assignments?.length) {
      await trx("userAssignments").insert(assignments.map((x, i) => ({ userId, schoolId: String(x.school), className: x.className, section: x.section ? String(x.section).trim().toUpperCase() : null, position: i })));
    }
  }
  if (schools !== undefined) {
    await trx("userSchools").where({ userId }).del();
    const uniq = [...new Set((schools || []).map(String))];
    if (uniq.length) await trx("userSchools").insert(uniq.map((schoolId, i) => ({ userId, schoolId, position: i })));
  }
  if (children !== undefined) {
    await trx("userChildren").where({ userId }).del();
    const uniq = [...new Set((children || []).map(String))];
    if (uniq.length) await trx("userChildren").insert(uniq.map((studentId, i) => ({ userId, studentId, position: i })));
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v) => typeof v === "string" && UUID.test(v);

// ids of users matching simple link conditions, used for notifications.
//   { role, active, schoolId } → principals/school admins linked to a school
const ids = (rows) => rows.map((r) => r.id);

module.exports = { MAX_FAILED_LOGINS, LOCK_MINUTES, hydrate, findById, findByUsername, setLinks, loadLinks, isUuid, ids, toJSON };
