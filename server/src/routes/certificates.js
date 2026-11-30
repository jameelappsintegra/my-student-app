// Transfer, bonafide, character and study certificates.
const router = require("express").Router();
const crypto = require("crypto");
const { z } = require("zod");
const db = require("../db");
const { CERTIFICATE_TYPES, Counter } = require("../domain");
const { validate, validateId } = require("../middleware/validate");
const { requirePermission: perm, studentScope, isFamily } = require("../middleware/authorize");
const { can } = require("../constants/permissions");
const { objectId, optionalText } = require("../validators/common");
const { assertSchool, schoolFilter, inSchool } = require("../services/schoolAccess");
const { listFees } = require("../services/recordsService");
const { getSettings, money } = require("../services/schoolSettings");
const { notify, parentsOf } = require("../services/notificationService");
const ApiError = require("../utils/ApiError");
const h = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");
const { toPublic } = require("../utils/serialize");

const PREFIX = { transfer: "TC", bonafide: "BC", character: "CC", study: "SC" };
const LABEL = { transfer: "Transfer certificate", bonafide: "Bonafide certificate", character: "Character certificate", study: "Study certificate" };
const isoDay = /^\d{4}-\d{2}-\d{2}$/;

const fullName = (s) => [s.firstName, s.middleName, s.lastName].filter(Boolean).join(" ");
const snapshotOf = (s) => ({
  name: fullName(s),
  admissionNumber: s.admissionNumber,
  dateOfBirth: s.dateOfBirth,
  gender: s.gender,
  nationality: s.nationality,
  father: s.father?.name,
  mother: s.mother?.name,
  guardian: s.guardian?.name,
  className: s.className,
  section: s.section || undefined,
  rollNumber: s.rollNumber || undefined,
  academicYear: s.academicYear,
  admissionDate: s.admissionDate,
  address: s.address,
});

// Certificate row (+ issuer name and school row when loaded) → API shape.
const present = (c, school) => {
  const { issuedByName, ...row } = c;
  const out = { ...toPublic(row), label: LABEL[c.type], issuedBy: issuedByName || undefined };
  if (school) out.school = toPublic({ id: school.id, name: school.name, code: school.code, address: school.address, city: school.city, phone: school.phone, email: school.email, board: school.board, principalName: school.principalName });
  return out;
};
const withIssuer = () => db("certificates as c").leftJoin("users as u", "u.id", "c.issuedById").select("c.*", "u.name as issuedByName");

router.get("/", perm("certificates.issue"), validate(z.object({ school: objectId.optional(), type: z.enum(CERTIFICATE_TYPES).optional(), student: objectId.optional() }).strict(), "query"), h(async (req, res) => {
  const q = req.valid.query;
  const rows = await withIssuer()
    .where(schoolFilter(req.user, q.school, "c.schoolId"))
    .modify((b) => {
      if (q.type) b.where("c.type", q.type);
      if (q.student) b.where("c.studentId", q.student);
    })
    .orderBy([{ column: "c.issuedAt", order: "desc" }, { column: "c.id" }])
    .limit(300);
  sendSuccess(res, { message: "Certificates", data: rows.map((c) => present(c)) });
}));

router.post(
  "/",
  perm("certificates.issue"),
  validate(z.object({
    student: objectId,
    type: z.enum(CERTIFICATE_TYPES),
    purpose: optionalText(200),
    leavingDate: z.string().regex(isoDay, "Use a date like 2026-12-10").optional(),
    reason: optionalText(200),
    conduct: optionalText(60),
    remarks: optionalText(500),
    // Issue a TC even though fees are unpaid (the dues are printed on it).
    ignoreDues: z.boolean().optional(),
  }).strict().superRefine((d, ctx) => {
    if (d.type === "transfer" && !d.reason) ctx.addIssue({ code: "custom", path: ["reason"], message: "Give the reason for leaving" });
    if (d.type === "bonafide" && !d.purpose) ctx.addIssue({ code: "custom", path: ["purpose"], message: "Say what the certificate is for (e.g. passport, scholarship)" });
  })),
  h(async (req, res) => {
    const b = req.valid.body;
    const student = await db("students").where({ id: b.student }).whereNull("deletedAt").first();
    if (!student) throw ApiError.notFound("Student not found");
    assertSchool(req.user, student.schoolId, "student");
    const school = await db("schools").where({ id: student.schoolId }).first("code");
    let duesCleared;
    if (b.type === "transfer") {
      if (await db("certificates").where({ studentId: student.id, type: "transfer", status: "issued" }).first("id")) throw ApiError.conflict("A transfer certificate was already issued for this student. Cancel it to issue a new one.");
      if (student.status !== "active") throw ApiError.badRequest(`This student is ${student.status}; a TC is issued only for active students.`);
      const fees = await listFees(student.id);
      duesCleared = fees.summary.balance === 0;
      if (!duesCleared && !b.ignoreDues) {
        const settings = await getSettings(student.schoolId);
        throw new ApiError(409, `${money(settings, fees.summary.balance)} in fees is still due. Collect it, or confirm to issue the TC anyway.`, [{ field: "ignoreDues", message: "Fees due" }]);
      }
    } else if (student.status !== "active") {
      throw ApiError.badRequest(`This student is ${student.status}; only active students get a ${LABEL[b.type].toLowerCase()}.`);
    }
    const year = new Date().getUTCFullYear();
    const cert = await db.transaction(async (trx) => {
      const seq = await Counter.next(`cert:${school.code}:${PREFIX[b.type]}:${year}`, trx);
      const [row] = await trx("certificates").insert({
        schoolId: student.schoolId,
        studentId: student.id,
        type: b.type,
        serialNumber: `${school.code}/${PREFIX[b.type]}/${year}/${String(seq).padStart(4, "0")}`,
        verificationCode: crypto.randomBytes(8).toString("hex").slice(0, 12).toUpperCase(),
        issuedAt: new Date(),
        issuedById: req.user.id,
        purpose: b.purpose,
        snapshot: JSON.stringify(snapshotOf(student)),
        ...(b.type === "transfer" ? { leavingDate: b.leavingDate ? new Date(`${b.leavingDate}T00:00:00.000Z`) : new Date(), reason: b.reason, conduct: b.conduct || "Good", duesCleared, previousStatus: student.status } : {}),
        ...(b.type === "character" ? { conduct: b.conduct || "Good" } : {}),
        remarks: b.remarks,
      }).returning("*");
      if (b.type === "transfer") {
        // The student leaves the school roll; their record is kept.
        await trx("students").where({ id: student.id }).update({ status: "transferred", updatedAt: db.fn.now() });
      }
      return row;
    });
    const family = await parentsOf([student.id]);
    await notify(family.map((u) => u.id), { type: "certificate", title: `${LABEL[b.type]} issued`, body: `${fullName(student)}: ${cert.serialNumber}`, link: `/certificates/${cert.id}` });
    req.log.info({ event: "certificate.issue", certificateId: cert.id, type: b.type, studentId: b.student, serial: cert.serialNumber }, "Certificate issued");
    sendSuccess(res, { status: 201, message: `${LABEL[b.type]} ${cert.serialNumber} issued.${b.type === "transfer" ? " The student is now marked as transferred." : ""}`, data: present(cert) });
  })
);

// Printable certificate: issuing staff, or the student's own family.
router.get("/:id", validateId, h(async (req, res) => {
  const c = await withIssuer().where("c.id", req.params.id).first();
  if (!c) throw ApiError.notFound("Certificate not found");
  const staffOk = can(req.user, "certificates.issue") && inSchool(req.user, c.schoolId);
  const familyOk = isFamily(req.user) && Boolean(await db("students").where({ id: c.studentId }).where(studentScope(req.user)).first("id"));
  if (!staffOk && !familyOk) throw ApiError.notFound("Certificate not found");
  const school = await db("schools").where({ id: c.schoolId }).first();
  sendSuccess(res, { message: "Certificate", data: present(c, school) });
}));

router.post("/:id/cancel", validateId, perm("certificates.issue"), validate(z.object({ reason: z.string().trim().min(3, "Give a reason").max(300) }).strict()), h(async (req, res) => {
  const c = await db("certificates").where({ id: req.params.id }).first();
  if (!c) throw ApiError.notFound("Certificate not found");
  assertSchool(req.user, c.schoolId, "certificate");
  if (c.status === "cancelled") throw ApiError.conflict("This certificate is already cancelled.");
  let restored = false;
  const row = await db.transaction(async (trx) => {
    const [updated] = await trx("certificates").where({ id: c.id }).update({ status: "cancelled", cancelledAt: new Date(), cancelReason: req.valid.body.reason, updatedAt: db.fn.now() }).returning("*");
    if (c.type === "transfer") {
      // Undo the TC's status change if nothing else changed it since.
      const n = await trx("students").where({ id: c.studentId, status: "transferred" }).whereNull("deletedAt").update({ status: c.previousStatus || "active", updatedAt: db.fn.now() });
      restored = n > 0;
    }
    return updated;
  });
  req.log.info({ event: "certificate.cancel", certificateId: c.id, serial: c.serialNumber }, "Certificate cancelled");
  sendSuccess(res, { message: `${c.serialNumber} cancelled.${restored ? " The student is back on the roll." : ""}`, data: present(row) });
}));

module.exports = router;

// Public check of a printed certificate (no sign-in): shows only what is
// already printed on it, and only for the exact random code.
const verifyRouter = require("express").Router();
verifyRouter.get("/certificates/verify/:code", h(async (req, res) => {
  const code = String(req.params.code || "").toUpperCase();
  if (!/^[A-F0-9]{12}$/.test(code)) throw ApiError.notFound("No certificate matches this code.");
  const c = await db("certificates as c").leftJoin("schools as s", "s.id", "c.schoolId").where("c.verificationCode", code).first("c.*", "s.name as schoolName", "s.city as schoolCity");
  if (!c) throw ApiError.notFound("No certificate matches this code.");
  c.school = { name: c.schoolName, city: c.schoolCity || undefined };
  sendSuccess(res, {
    message: c.status === "issued" ? "This certificate is genuine." : "This certificate was cancelled.",
    data: { valid: c.status === "issued", type: LABEL[c.type], serialNumber: c.serialNumber, name: c.snapshot?.name, school: c.school?.name, city: c.school?.city, issuedAt: c.issuedAt, status: c.status },
  });
}));
module.exports.verifyRouter = verifyRouter;
