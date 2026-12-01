const db = require("../db");
const { buildDedupeKey, personRow, Counter, PERSONAL_FIELDS } = require("../domain");
const ApiError = require("../utils/ApiError");
const { buildPagination, parseSort, searchFilter } = require("../utils/query");
const { toPublic } = require("../utils/serialize");
const { ADMISSION_TRANSITIONS } = require("../constants");
const { nextAdmissionNumber } = require("./admissionNumbers");
const { requireActiveSchool } = require("./schoolService");

const pad = (n) => String(n).padStart(5, "0");
const startYear = (academicYear) => academicYear.slice(0, 4);

// Application row → API shape (school as { id, name, code } when known).
function admissionPublic(row, school) {
  const out = toPublic(row);
  delete out.schoolName;
  delete out.schoolCode;
  const sc = school || (row.schoolName !== undefined ? { id: row.schoolId, name: row.schoolName, code: row.schoolCode } : null);
  if (sc) out.school = { id: sc.id, name: sc.name, code: sc.code };
  if (out.statusHistory) out.statusHistory = out.statusHistory.map((h) => ({ ...h, at: h.at }));
  return out;
}

const withSchool = (trx = db) => trx("admissions as a").leftJoin("schools as sc", "sc.id", "a.schoolId");

async function createAdmission(input) {
  const { saveAsDraft, school, ...fields } = input;
  const dedupeKey = buildDedupeKey(fields);
  await requireActiveSchool(school);

  const existingStudent = await db("students").where({ dedupeKey }).whereNull("deletedAt").first("admissionNumber");
  if (existingStudent) {
    throw ApiError.conflict(
      `This child is already enrolled (admission number ${existingStudent.admissionNumber}).`
    );
  }

  const openApplication = await db("admissions").where({ dedupeKey, academicYear: fields.academicYear, isActiveApplication: true }).first("applicationNumber");
  if (openApplication) {
    throw ApiError.conflict(
      `An application for this child is already open (${openApplication.applicationNumber}).`
    );
  }

  const year = startYear(fields.academicYear);
  const seq = await Counter.next(`application:${year}`);
  const status = saveAsDraft ? "draft" : "submitted";

  try {
    const [row] = await db("admissions")
      .insert({
        ...personRow(fields),
        schoolId: String(school),
        dedupeKey,
        applicationNumber: `APP-${year}-${pad(seq)}`,
        status,
        statusHistory: JSON.stringify([{ status, at: new Date() }]),
      })
      .returning("id");
    return getAdmission(row.id);
  } catch (err) {
    // Lost a race with a concurrent identical submission.
    if (err.code === "23505") {
      throw ApiError.conflict(
        "An application for this child is already open for this academic year."
      );
    }
    throw err;
  }
}

// `scope` (a where-callback) limits the result to the schools the caller may see.
async function listAdmissions(q, scope) {
  const filter = (b) => {
    if (scope) b.where((w) => scope(w));
    if (q.school) b.where("a.schoolId", q.school);
    if (q.status) b.where("a.status", q.status);
    if (q.classApplied) b.where("a.classApplied", q.classApplied);
    if (q.academicYear) b.where("a.academicYear", q.academicYear);
    if (q.search) b.where(searchFilter(q.search, "application_number", "a"));
  };
  const cols = ["a.id", "a.applicationNumber", "a.schoolId", "a.firstName", "a.middleName", "a.lastName", "a.dateOfBirth", "a.gender", "a.classApplied", "a.academicYear", "a.status", "a.createdAt", "a.studentId"];
  const [rows, [{ n: total }]] = await Promise.all([
    withSchool().where(filter).select(...cols, "sc.name as schoolName", "sc.code as schoolCode").orderBy(parseSort(q.sort, "a")).offset((q.page - 1) * q.limit).limit(q.limit),
    db("admissions as a").where(filter).count({ n: "*" }),
  ]);
  return {
    items: rows.map((r) => admissionPublic(r)),
    pagination: buildPagination(q.page, q.limit, total),
  };
}

async function getAdmission(id, trx = db) {
  const row = await withSchool(trx).where("a.id", id).first("a.*", "sc.name as schoolName", "sc.code as schoolCode");
  if (!row) throw ApiError.notFound("Admission not found");
  return admissionPublic(row);
}

async function updateStatus(id, { status, note }) {
  const admission = await db("admissions").where({ id }).first();
  if (!admission) throw ApiError.notFound("Admission not found");
  if (status === "enrolled") {
    throw ApiError.badRequest(
      "Use the enrol action to enrol an approved application."
    );
  }
  const allowed = ADMISSION_TRANSITIONS[admission.status];
  if (!allowed.includes(status)) {
    throw ApiError.badRequest(
      `Cannot change status from ${admission.status} to ${status}.`
    );
  }
  // Reopening a rejected application: say why, and only while the child
  // isn't enrolled or applying again in another application.
  const reopening = admission.status === "rejected";
  if (reopening) {
    if (!note?.trim()) throw ApiError.badRequest("Say why the application is being reopened.");
    const student = await db("students").where({ dedupeKey: admission.dedupeKey }).whereNull("deletedAt").first("admissionNumber");
    if (student) throw ApiError.conflict(`This child is already enrolled (admission number ${student.admissionNumber}).`);
    const other = await db("admissions").where({ dedupeKey: admission.dedupeKey, academicYear: admission.academicYear, isActiveApplication: true }).whereNot({ id }).first("applicationNumber");
    if (other) throw ApiError.conflict(`This child has another open application (${other.applicationNumber}). Use that one instead.`);
  }
  const history = [...(admission.statusHistory || []), { status, ...(reopening ? { reopened: true } : {}), ...(note ? { note } : {}), at: new Date() }];
  try {
    await db("admissions").where({ id }).update({
      status,
      statusHistory: JSON.stringify(history),
      ...(status === "rejected" ? { isActiveApplication: false } : {}),
      ...(reopening ? { isActiveApplication: true } : {}),
      updatedAt: db.fn.now(),
    });
  } catch (err) {
    // Two people reopening at once: the database allows one open application.
    if (err.code === "23505") throw ApiError.conflict("This child already has an open application.");
    throw err;
  }
  return getAdmission(id);
}

// Creates the student and marks the admission enrolled atomically.
async function enroll(id, { section, rollNumber, admissionDate }) {
  const studentId = await db.transaction(async (trx) => {
    const admission = await trx("admissions").where({ id }).forUpdate().first();
    if (!admission) throw ApiError.notFound("Admission not found");
    if (admission.status !== "approved") {
      throw ApiError.badRequest(
        `Only approved applications can be enrolled (current status: ${admission.status}).`
      );
    }

    const duplicate = await trx("students").where({ dedupeKey: admission.dedupeKey }).whereNull("deletedAt").first("admissionNumber");
    if (duplicate) {
      throw ApiError.conflict(
        `This child is already enrolled (admission number ${duplicate.admissionNumber}).`
      );
    }

    const school = await requireActiveSchool(admission.schoolId, trx);
    const admissionNumber = await nextAdmissionNumber(school, admission.academicYear, trx);
    const personal = Object.fromEntries(PERSONAL_FIELDS.map((k) => [k, admission[k] ?? undefined]));
    const [student] = await trx("students")
      .insert({
        ...personRow(personal),
        admissionNumber,
        schoolId: admission.schoolId,
        academicYear: admission.academicYear,
        className: admission.classApplied,
        section: section ? String(section).trim().toUpperCase() : null,
        rollNumber: rollNumber || null,
        admissionDate: admissionDate || new Date(),
        admissionId: admission.id,
        dedupeKey: admission.dedupeKey,
      })
      .returning("id");

    const history = [...(admission.statusHistory || []), { status: "enrolled", note: `Enrolled as ${admissionNumber}`, at: new Date() }];
    await trx("admissions").where({ id }).update({
      status: "enrolled",
      studentId: student.id,
      isActiveApplication: false,
      statusHistory: JSON.stringify(history),
      updatedAt: db.fn.now(),
    });
    return student.id;
  });
  const { getStudent } = require("./studentService");
  return { admission: await getAdmission(id), student: await getStudent(studentId) };
}

module.exports = {
  createAdmission,
  listAdmissions,
  getAdmission,
  updateStatus,
  enroll,
};
