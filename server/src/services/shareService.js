// Cross-school sharing: a teacher or principal asks for read-only access to a
// student at another school; that school's principal (or an admin) decides.
const db = require("../db");
const { studentPublic, SHARE_SCOPES } = require("../domain");
const ApiError = require("../utils/ApiError");
const { studentScope, schoolIds } = require("../middleware/authorize");
const { can } = require("../constants/permissions");
const { toPublic } = require("../utils/serialize");

// Older requests could include "fees"; it is never honoured now.
const allowedScopes = (scopes) => (scopes || []).filter((s) => SHARE_SCOPES.includes(s));
const active = (q, t = "") => q.where(`${t}status`, "approved").where(`${t}expiresAt`, ">", new Date());

// The active share (if any) giving this user access to this student.
async function activeShare(user, studentId) {
  const row = await active(db("accessShares").where({ requesterId: user.id, studentId })).first("scopes", "expiresAt");
  if (!row) return null;
  const scopes = allowedScopes(row.scopes);
  return scopes.length ? { ...row, scopes } : null;
}

// Find a student at another school to ask for, by name or admission
// number. Shows only what is needed to pick the right child: name,
// admission number, class and school (no date of birth, photo, parents or
// address). At least 3 characters; at most 10 results.
async function findStudents(user, query) {
  const q = query.trim();
  const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const rows = await db("students as s")
    .join("schools as sc", "sc.id", "s.schoolId")
    .whereNull("s.deletedAt")
    .where("s.status", "active")
    .whereNot((w) => w.where(studentScope(user, "s")))
    .where((w) => w.whereRaw("(s.first_name || ' ' || s.last_name) ilike ?", [like]).orWhereRaw("s.admission_number ilike ?", [like]))
    .orderBy([{ column: "s.firstName" }, { column: "s.lastName" }, { column: "s.id" }])
    .limit(10)
    .select("s.id", "s.firstName", "s.lastName", "s.admissionNumber", "s.className", "s.section", "sc.name as schoolName", "sc.code as schoolCode");
  const mine = rows.length
    ? await db("accessShares").where({ requesterId: user.id }).whereIn("studentId", rows.map((r) => r.id))
      .where((w) => w.where("status", "pending").orWhere((a) => active(a))).select("studentId", "status")
    : [];
  const asked = new Map(mine.map((m) => [String(m.studentId), m.status]));
  return rows.map((r) => ({
    admissionNumber: r.admissionNumber,
    name: `${r.firstName} ${r.lastName}`,
    className: r.className,
    section: r.section || undefined,
    school: { name: r.schoolName, code: r.schoolCode },
    ...(asked.has(String(r.id)) ? { request: asked.get(String(r.id)) } : {}),
  }));
}

async function requestAccess(user, { admissionNumber, scopes, reason, days }) {
  const student = await db("students as s").join("schools as sc", "sc.id", "s.schoolId").where("s.admissionNumber", admissionNumber.toUpperCase()).whereNull("s.deletedAt").first("s.id", "s.schoolId", "sc.name as schoolName");
  if (!student) throw ApiError.notFound("No student has that admission number.");
  if (await db("students as s").where("s.id", student.id).where(studentScope(user, "s")).first("s.id")) throw ApiError.badRequest("This student is already in your classes.");
  const open = await db("accessShares").where({ requesterId: user.id, studentId: student.id })
    .where((w) => w.where("status", "pending").orWhere((a) => active(a)))
    .first("status");
  if (open) throw ApiError.conflict(open.status === "pending" ? "You already asked for this student; the request is waiting for a decision." : "You already have access to this student.");
  const [share] = await db("accessShares").insert({ studentId: student.id, ownerSchoolId: student.schoolId, requesterId: user.id, scopes: [...new Set(scopes)], reason, days }).returning("id");
  return { id: share.id, school: student.schoolName };
}

// Who may decide on a request: admins, or principals of the student's school.
function canDecide(user, share) {
  if (!can(user, "shares.approve")) return false;
  const allowed = schoolIds(user);
  return allowed === null || allowed.includes(String(share.ownerSchoolId));
}

async function decide(user, id, { approve, scopes, days, note }) {
  const share = await db("accessShares").where({ id }).first();
  if (!share || !canDecide(user, share)) throw ApiError.notFound("Request not found");
  if (share.status !== "pending") throw ApiError.badRequest(`This request was already ${share.status}.`);
  const changes = { status: approve ? "approved" : "rejected", decidedById: user.id, decidedAt: new Date(), decisionNote: note || null, updatedAt: db.fn.now() };
  if (approve) {
    // The approver can narrow (never widen) what was asked for.
    if (scopes) {
      const narrowed = scopes.filter((x) => share.scopes.includes(x));
      if (!narrowed.length) throw ApiError.badRequest("Approve at least one of the requested kinds of information.");
      changes.scopes = narrowed;
    }
    changes.days = Math.min(days || share.days, share.days);
    changes.expiresAt = new Date(Date.now() + changes.days * 86400000);
  }
  const [row] = await db("accessShares").where({ id: share.id }).update(changes).returning("*");
  return toPublic(row);
}

async function revoke(user, id) {
  const share = await db("accessShares").where({ id }).first();
  if (!share) throw ApiError.notFound("Share not found");
  const mine = String(share.requesterId) === String(user.id);
  if (!mine && !canDecide(user, share)) throw ApiError.notFound("Share not found");
  if (!["approved", "pending"].includes(share.status)) throw ApiError.badRequest(`This request is already ${share.status}.`);
  const [row] = await db("accessShares").where({ id: share.id }).update({ status: "revoked", decidedAt: share.decidedAt || new Date(), updatedAt: db.fn.now() }).returning("*");
  return toPublic(row);
}

const present = (r) => {
  const out = toPublic(Object.fromEntries(Object.entries(r).filter(([k]) => !/^(st|rq|os|dc)[A-Z]/.test(k))));
  out.scopes = allowedScopes(r.scopes);
  out.expired = r.status === "approved" && r.expiresAt && new Date(r.expiresAt) <= new Date();
  if (r.stFirstName) {
    out.student = { id: r.studentId, name: `${r.stFirstName} ${r.stLastName}`, admissionNumber: r.stAdmissionNumber, className: r.stClassName, section: r.stSection || undefined, photoUrl: studentPublic({ id: r.studentId, photoId: r.stPhotoId, photoUpdatedAt: r.stPhotoUpdatedAt }).photoUrl };
  }
  if (r.rqUsername) out.requester = { id: r.requesterId, name: r.rqName || r.rqUsername, role: r.rqRole };
  if (r.osName) out.ownerSchool = { id: r.ownerSchoolId, name: r.osName, code: r.osCode };
  if (r.dcUsername) out.decidedBy = r.dcName || r.dcUsername;
  return out;
};

async function list(user, box) {
  const q = db("accessShares as a")
    .leftJoin("students as st", "st.id", "a.studentId")
    .leftJoin("users as rq", "rq.id", "a.requesterId")
    .leftJoin("schools as os", "os.id", "a.ownerSchoolId")
    .leftJoin("users as dc", "dc.id", "a.decidedById")
    .select(
      "a.*",
      "st.firstName as stFirstName", "st.lastName as stLastName", "st.admissionNumber as stAdmissionNumber", "st.className as stClassName", "st.section as stSection", "st.photoId as stPhotoId", "st.photoUpdatedAt as stPhotoUpdatedAt",
      "rq.name as rqName", "rq.username as rqUsername", "rq.role as rqRole",
      "os.name as osName", "os.code as osCode",
      "dc.name as dcName", "dc.username as dcUsername"
    );
  if (box === "incoming") {
    if (!can(user, "shares.approve")) throw new ApiError(403, "You don't have permission to do that.");
    const allowed = schoolIds(user);
    if (allowed !== null) q.whereIn("a.ownerSchoolId", allowed);
  } else {
    q.where("a.requesterId", user.id);
  }
  const rows = await q.orderBy([{ column: "a.status" }, { column: "a.createdAt", order: "desc" }, { column: "a.id" }]).limit(200);
  return rows.map(present);
}

module.exports = { activeShare, findStudents, requestAccess, decide, revoke, list, SHARE_SCOPES };
