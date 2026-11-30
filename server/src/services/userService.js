const db = require("../db");
const users = require("../repos/users");
const ApiError = require("../utils/ApiError");
const { escapeLike, buildPagination } = require("../utils/query");
const { hashPassword } = require("./authService");

const { GRANTABLE } = require("../constants/permissions");

async function checkLinks({ assignments, children, schools, student }, selfId) {
  const count = async (q) => (await q.count({ n: "*" }))[0].n;
  if (student) {
    if (!(await db("students").where({ id: student }).whereNull("deletedAt").first("id"))) {
      throw ApiError.badRequest("Validation failed", [{ field: "student", message: "That student doesn't exist" }]);
    }
    if (await db("users").where({ studentId: student }).modify((q) => { if (selfId) q.whereNot({ id: selfId }); }).first("id")) {
      throw ApiError.conflict("This student already has a login.");
    }
  }
  if (schools?.length && (await count(db("schools").whereIn("id", [...new Set(schools)]))) !== new Set(schools).size) {
    throw ApiError.badRequest("Validation failed", [{ field: "schools", message: "One of the schools doesn't exist" }]);
  }
  if (assignments?.length) {
    const ids = [...new Set(assignments.map((a) => a.school))];
    if ((await count(db("schools").whereIn("id", ids))) !== ids.length) {
      throw ApiError.badRequest("Validation failed", [{ field: "assignments", message: "One of the schools doesn't exist" }]);
    }
  }
  if (children?.length) {
    const ids = [...new Set(children)];
    if (ids.length !== children.length) throw ApiError.badRequest("Validation failed", [{ field: "children", message: "A child is listed twice" }]);
    if ((await count(db("students").whereIn("id", ids).whereNull("deletedAt"))) !== ids.length) {
      throw ApiError.badRequest("Validation failed", [{ field: "children", message: "One of the students doesn't exist" }]);
    }
  }
}

async function withDetails(user) {
  const out = user.toJSON();
  const withSchool = () => db("students as s").leftJoin("schools as sc", "sc.id", "s.schoolId").select("s.id", "s.firstName", "s.lastName", "s.admissionNumber", "s.className", "s.section", "sc.code as schoolCode");
  if (user.role === "parent" && user.children?.length) {
    const rows = await withSchool().whereIn("s.id", user.children);
    const order = new Map(user.children.map((c, i) => [String(c), i]));
    const kids = rows.sort((a, b) => order.get(a.id) - order.get(b.id)).map((k) => ({ ...k, school: { code: k.schoolCode } }));
    out.childDetails = kids.map((k) => ({
      id: k.id,
      name: `${k.firstName} ${k.lastName}`,
      admissionNumber: k.admissionNumber,
      className: k.className,
      section: k.section || undefined,
      school: k.school?.code,
    }));
  }
  if (user.role === "student" && user.student) {
    const k = await withSchool().where("s.id", user.student).first();
    if (k) out.studentDetails = { id: k.id, name: `${k.firstName} ${k.lastName}`, admissionNumber: k.admissionNumber, className: k.className, section: k.section || undefined, school: k.schoolCode };
  }
  if (["principal", "librarian", "schooladmin"].includes(user.role) && user.schools?.length) {
    const rows = await db("schools").whereIn("id", user.schools).select("id", "name", "code");
    const byId = new Map(rows.map((r) => [r.id, r]));
    out.schoolDetails = user.schools.map((id) => byId.get(String(id))).filter(Boolean).map((s) => ({ id: s.id, name: s.name, code: s.code }));
  }
  if (user.role === "teacher" && user.assignments?.length) {
    const schools = await db("schools").whereIn("id", user.assignments.map((a) => String(a.school))).select("id", "name", "code");
    const byId = new Map(schools.map((s) => [s.id, s]));
    out.assignments = out.assignments.map((a) => ({ ...a, schoolName: byId.get(a.school)?.name, schoolCode: byId.get(a.school)?.code }));
  }
  return out;
}

async function listUsers(q) {
  const filter = (b) => {
    if (q.role) b.where({ role: q.role });
    if (q.search) {
      const like = `%${escapeLike(q.search)}%`;
      b.where((w) => w.where("username", "ilike", like).orWhere("name", "ilike", like));
    }
  };
  const [rows, [{ n: total }]] = await Promise.all([
    db("users").where(filter).orderBy([{ column: "role" }, { column: "name" }, { column: "id" }]).offset((q.page - 1) * q.limit).limit(q.limit),
    db("users").where(filter).count({ n: "*" }),
  ]);
  const items = await users.hydrate(rows);
  return { items: await Promise.all(items.map(withDetails)), pagination: buildPagination(q.page, q.limit, total) };
}

async function getUser(id) {
  const user = await users.findById(id);
  if (!user) throw ApiError.notFound("User not found");
  return user;
}

// Splits API input into `users` columns and link lists.
function columns(input) {
  const { assignments, schools, children, student, ...rest } = input;
  const row = { ...rest };
  if (student !== undefined) row.studentId = student || null;
  return { row, links: { assignments, schools, children } };
}

async function createUser({ password, ...input }) {
  await checkLinks(input);
  const { row, links } = columns(input);
  try {
    const id = await db.transaction(async (trx) => {
      const [u] = await trx("users").insert({ ...row, username: row.username.toLowerCase(), grants: row.grants || [], passwordHash: await hashPassword(password) }).returning("id");
      await users.setLinks(trx, u.id, links);
      return u.id;
    });
    return withDetails(await users.findById(id));
  } catch (err) {
    if (err.code === "23505") throw ApiError.conflict(`The username ${input.username} is taken.`);
    throw err;
  }
}

async function assertNotLastAdmin(user, actorId, action) {
  if (String(user.id) === String(actorId)) throw ApiError.badRequest(`You can't ${action} your own account.`);
  if (user.role === "admin") {
    const [{ n: others }] = await db("users").where({ role: "admin", active: true }).whereNot({ id: user.id }).count({ n: "*" });
    if (!others) throw ApiError.badRequest(`You can't ${action} the last active admin.`);
  }
}

async function updateUser(id, changes, actorId) {
  const user = await getUser(id);
  if (changes.active === false && user.active) await assertNotLastAdmin(user, actorId, "deactivate");
  if (changes.assignments && user.role !== "teacher") throw ApiError.badRequest("Only teachers have classes");
  if (changes.children && user.role !== "parent") throw ApiError.badRequest("Only parents have children linked");
  if (changes.schools && !["principal", "librarian", "schooladmin"].includes(user.role)) throw ApiError.badRequest("Only principals, school admins and librarians are linked to schools");
  if (changes.student && user.role !== "student") throw ApiError.badRequest("Only student logins are linked to a student record");
  for (const g of changes.grants || []) {
    if (!GRANTABLE[g].includes(user.role)) throw ApiError.badRequest(`${g} can't be given to a ${user.role}`);
  }
  await checkLinks(changes, user.id);
  const { row, links } = columns(changes);
  await db.transaction(async (trx) => {
    if (Object.keys(row).length) await trx("users").where({ id: user.id }).update({ ...row, updatedAt: db.fn.now() });
    await users.setLinks(trx, user.id, links);
    // Deactivation signs the person out everywhere straight away.
    if (changes.active === false) await trx("sessions").where({ userId: user.id }).del();
  });
  return withDetails(await users.findById(user.id));
}

async function resetPassword(id, password) {
  const user = await getUser(id);
  await db("users").where({ id: user.id }).update({ passwordHash: await hashPassword(password), failedLogins: 0, lockedUntil: null, updatedAt: db.fn.now() });
  await db("sessions").where({ userId: user.id }).del();
}

async function deleteUser(id, actorId) {
  const user = await getUser(id);
  await assertNotLastAdmin(user, actorId, "delete");
  await db.transaction(async (trx) => {
    await trx("users").where({ id: user.id }).del(); // sessions and links go with it
  });
  if (user.photoId) await db("photos").where({ id: user.photoId }).del();
}

// Readable random password: 4 groups of 4 letters/digits (no 0/O/1/l).
function randomPassword() {
  const abc = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = require("crypto").randomBytes(16);
  return [0, 1, 2, 3].map((g) => [...bytes.subarray(g * 4, g * 4 + 4)].map((b) => abc[b % abc.length]).join("")).join("-");
}

async function createStudentLogins({ school, className, section }) {
  const kids = await db("students").where({ schoolId: school, className, status: "active" }).whereNull("deletedAt")
    .modify((q) => { if (section) q.where({ section }); })
    .orderByRaw("section nulls first, roll_number nulls last, id")
    .select("id", "firstName", "lastName", "admissionNumber", "section", "rollNumber");
  const have = new Set((await db("users").whereIn("studentId", kids.map((k) => k.id)).select("studentId")).map((u) => u.studentId));
  const created = [];
  for (const k of kids.filter((x) => !have.has(x.id))) {
    const username = k.admissionNumber.toLowerCase().replace(/[^a-z0-9._-]/g, "-").slice(0, 40);
    const password = randomPassword();
    try {
      await db("users").insert({ username, name: `${k.firstName} ${k.lastName}`, role: "student", studentId: k.id, passwordHash: await hashPassword(password) });
      created.push({ student: k.id, name: `${k.firstName} ${k.lastName}`, section: k.section || undefined, rollNumber: k.rollNumber || undefined, username, password });
    } catch (err) {
      if (err.code !== "23505") throw err;
    }
  }
  return { created, skipped: kids.length - created.length };
}

module.exports = { createStudentLogins, listUsers, getUser, withDetails, createUser, updateUser, resetPassword, deleteUser };
