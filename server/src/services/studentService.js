const db = require("../db");
const { studentPublic, buildDedupeKey, personRow } = require("../domain");
const ApiError = require("../utils/ApiError");
const { buildPagination, parseSort, searchFilter } = require("../utils/query");
const { nextAdmissionNumber } = require("./admissionNumbers");
const { requireActiveSchool } = require("./schoolService");
const photos = require("./photoService");
const { studentScope } = require("../middleware/authorize");

const LIST_COLUMNS = [
  "s.id", "s.admissionNumber", "s.schoolId", "s.firstName", "s.middleName", "s.lastName", "s.gender", "s.dateOfBirth",
  "s.className", "s.section", "s.rollNumber", "s.academicYear", "s.status", "s.photoId", "s.photoUpdatedAt",
];

// students joined with their school's name and code.
const withSchool = (trx = db) =>
  trx("students as s").leftJoin("schools as sc", "sc.id", "s.schoolId");
const schoolOf = (r) => (r.schoolName !== undefined ? { id: r.schoolId, name: r.schoolName, code: r.schoolCode } : r.schoolId);
const publicRow = (r) => {
  const { schoolName, schoolCode, ...row } = r;
  return studentPublic(row, schoolOf(r));
};

async function listStudents(q, user) {
  const filter = (b) => {
    b.whereNull("s.deletedAt");
    if (q.school) b.where("s.schoolId", q.school);
    if (q.className) b.where("s.className", q.className);
    if (q.section) b.where("s.section", q.section.toUpperCase());
    if (q.status) b.where("s.status", q.status);
    if (q.academicYear) b.where("s.academicYear", q.academicYear);
    if (q.search) b.where(searchFilter(q.search, "admission_number", "s"));
    // Teachers and parents only ever see their own students.
    if (user) b.where(studentScope(user, "s"));
  };
  const [rows, [{ n: total }]] = await Promise.all([
    withSchool()
      .where(filter)
      .select(...LIST_COLUMNS, "sc.name as schoolName", "sc.code as schoolCode")
      .orderBy(parseSort(q.sort, "s"))
      .offset((q.page - 1) * q.limit)
      .limit(q.limit),
    db("students as s").where(filter).count({ n: "*" }),
  ]);
  return { items: rows.map(publicRow), pagination: buildPagination(q.page, q.limit, total) };
}

async function findStudent(id, trx = db) {
  const student = await trx("students").where({ id }).whereNull("deletedAt").first();
  if (!student) throw ApiError.notFound("Student not found");
  return student;
}

// The full record (API shape) with the school's name and code.
async function getStudent(id, trx = db) {
  const row = await withSchool(trx).where("s.id", id).whereNull("s.deletedAt").first("s.*", "sc.name as schoolName", "sc.code as schoolCode");
  if (!row) throw ApiError.notFound("Student not found");
  return publicRow(row);
}

async function assertNotDuplicate(fields, exceptId, trx = db) {
  const dup = await trx("students")
    .where({ dedupeKey: buildDedupeKey(fields) })
    .whereNull("deletedAt")
    .modify((q) => { if (exceptId) q.whereNot({ id: exceptId }); })
    .first("admissionNumber");
  if (dup) {
    throw ApiError.conflict(
      `A student with this name and date of birth already exists (${dup.admissionNumber}).`
    );
  }
}

// API input → students columns.
function toColumns(input) {
  const { school, transportRoute, admission, ...rest } = input;
  const row = personRow(rest);
  if (school !== undefined) row.schoolId = String(school);
  if (transportRoute !== undefined) row.transportRouteId = transportRoute ? String(transportRoute) : null;
  if (admission !== undefined) row.admissionId = admission ? String(admission) : null;
  if (typeof row.email === "string") row.email = row.email.toLowerCase();
  if (typeof row.section === "string") row.section = row.section.trim().toUpperCase() || null;
  return row;
}

// Registers an existing student directly; the admission number and the
// record are created in one transaction.
async function createStudent(input) {
  await assertNotDuplicate(input);
  const id = await db.transaction(async (trx) => {
    const school = await requireActiveSchool(input.school, trx);
    const admissionNumber = await nextAdmissionNumber(school, input.academicYear, trx);
    const [row] = await trx("students")
      .insert({ ...toColumns(input), admissionNumber, admissionDate: input.admissionDate || new Date(), dedupeKey: buildDedupeKey(input) })
      .returning("id");
    return row.id;
  });
  return getStudent(id);
}

async function updateStudent(id, changes) {
  const student = await findStudent(id);
  const next = { ...student, ...changes };
  if (changes.firstName || changes.lastName || changes.dateOfBirth) {
    await assertNotDuplicate(next, student.id);
  }
  const row = toColumns(changes);
  if (changes.firstName || changes.lastName || changes.dateOfBirth) row.dedupeKey = buildDedupeKey(next);
  // Changing a field to "nothing" clears it.
  for (const k of Object.keys(changes)) if (changes[k] === undefined) row[k] = null;
  await saveStudent(student, row);
  return getStudent(id);
}

// Saves changes to a student row read earlier. If someone else saved the
// record since (its version moved on), nothing is written: 409.
async function saveStudent(student, row, trx = db) {
  const updated = await trx("students")
    .where({ id: student.id, version: student.version })
    .update({ ...row, version: student.version + 1, updatedAt: db.fn.now() });
  if (!updated) throw ApiError.conflict("This record was changed by someone else. Reload and try again.");
}

async function updateStatus(id, status) {
  const student = await findStudent(id);
  await db("students").where({ id: student.id }).update({ status, version: student.version + 1, updatedAt: db.fn.now() });
  return getStudent(id);
}

// Soft delete: the record is kept for history but hidden from the API.
async function deleteStudent(id) {
  const student = await findStudent(id);
  // Free the roll number for reuse in the section.
  await db("students").where({ id: student.id }).update({ deletedAt: new Date(), status: "inactive", rollNumber: null, version: student.version + 1, updatedAt: db.fn.now() });
}

async function setPhoto(id, buffer) {
  const student = await findStudent(id);
  const { fileId } = await photos.store(buffer, student.id);
  try {
    await db("students").where({ id: student.id }).update({ photoId: fileId, photoUpdatedAt: new Date(), updatedAt: db.fn.now() });
  } catch (err) {
    await photos.remove(fileId);
    throw err;
  }
  await photos.remove(student.photoId);
  return getStudent(id);
}

async function removePhoto(id) {
  const student = await findStudent(id);
  await db("students").where({ id: student.id }).update({ photoId: null, photoUpdatedAt: null, updatedAt: db.fn.now() });
  await photos.remove(student.photoId);
  return getStudent(id);
}

async function photoFor(id) {
  const student = await db("students").where({ id }).whereNull("deletedAt").first("photoId");
  if (!student?.photoId) throw ApiError.notFound("This student has no photo");
  return { fileId: student.photoId };
}

module.exports = {
  listStudents,
  getStudent,
  findStudent,
  saveStudent,
  createStudent,
  updateStudent,
  updateStatus,
  deleteStudent,
  setPhoto,
  removePhoto,
  photoFor,
  toColumns,
  withSchool,
  publicRow,
};
