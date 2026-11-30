const db = require("../db");
const ApiError = require("../utils/ApiError");
const { buildPagination, escapeLike } = require("../utils/query");
const { toPublic } = require("../utils/serialize");

const clean = (input) => {
  const out = { ...input };
  if (typeof out.email === "string") out.email = out.email.toLowerCase();
  if (out.settings !== undefined) out.settings = JSON.stringify(out.settings || {});
  return out;
};

async function listSchools(q, user) {
  // Teachers see only the schools they teach in.
  const scope = user ? require("../middleware/authorize").schoolScope(user) : (b) => b;
  const filter = (b) => {
    b.where(scope);
    if (q.search) {
      const like = `%${escapeLike(q.search)}%`;
      b.where((w) => w.where("name", "ilike", like).orWhere("code", "ilike", like).orWhere("city", "ilike", like));
    }
  };
  const [items, [{ n: total }], counts] = await Promise.all([
    db("schools").where(filter).orderBy([{ column: "name" }, { column: "id" }]).offset((q.page - 1) * q.limit).limit(q.limit),
    db("schools").where(filter).count({ n: "*" }),
    db("students").whereNull("deletedAt").where({ status: "active" }).groupBy("schoolId").select("schoolId").count({ n: "*" }),
  ]);
  const byId = new Map(counts.map((c) => [c.schoolId, c.n]));
  return {
    items: items.map((s) => ({ ...toPublic(s), activeStudents: byId.get(s.id) || 0 })),
    pagination: buildPagination(q.page, q.limit, total),
  };
}

async function getSchool(id, trx = db) {
  const school = await trx("schools").where({ id }).first();
  if (!school) throw ApiError.notFound("School not found");
  return toPublic(school);
}

// Used by admissions and students: the school must exist and be open.
async function requireActiveSchool(id, trx = db) {
  const school = await trx("schools").where({ id: String(id) }).first();
  if (!school) throw ApiError.badRequest("Validation failed", [{ field: "school", message: "Select a school" }]);
  if (!school.active) {
    throw ApiError.badRequest("Validation failed", [
      { field: "school", message: `${school.name} is not accepting new students` },
    ]);
  }
  return toPublic(school);
}

async function createSchool(input) {
  try {
    const [row] = await db("schools").insert(clean(input)).returning("*");
    return toPublic(row);
  } catch (err) {
    if (err.code === "23505") throw ApiError.conflict(`A school with code ${input.code} already exists.`);
    throw err;
  }
}

async function updateSchool(id, changes) {
  const school = await getSchool(id);
  if (changes.code && changes.code !== school.code) {
    const used = await db("students").where({ schoolId: school.id }).first("id");
    if (used) {
      throw ApiError.conflict("The code is part of existing admission numbers and can't be changed.");
    }
  }
  try {
    const [row] = await db("schools").where({ id: school.id }).update({ ...clean(changes), updatedAt: db.fn.now() }).returning("*");
    return toPublic(row);
  } catch (err) {
    if (err.code === "23505") throw ApiError.conflict(`A school with code ${changes.code} already exists.`);
    throw err;
  }
}

// Only schools with no records can be deleted; otherwise mark them inactive.
async function deleteSchool(id) {
  const school = await getSchool(id);
  const [[{ n: students }], [{ n: admissions }]] = await Promise.all([
    db("students").where({ schoolId: school.id }).count({ n: "*" }),
    db("admissions").where({ schoolId: school.id }).count({ n: "*" }),
  ]);
  if (students || admissions) {
    throw ApiError.conflict(
      `${school.name} has ${students} student and ${admissions} admission records. Mark it inactive instead.`
    );
  }
  // Staff links to the school go with it; other records block the delete.
  try {
    await db("schools").where({ id: school.id }).del();
  } catch (err) {
    if (err.code === "23503") throw ApiError.conflict(`${school.name} still has records (books, routes or homework). Mark it inactive instead.`);
    throw err;
  }
}

module.exports = { listSchools, getSchool, requireActiveSchool, createSchool, updateSchool, deleteSchool };
