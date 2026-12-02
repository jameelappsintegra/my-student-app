// Admission enquiries: families who asked about a place, with follow-ups,
// before they apply. School office and super admin.
const router = require("express").Router();
const { z } = require("zod");
const db = require("../db");
const { validate, validateId } = require("../middleware/validate");
const { objectId, optionalText } = require("../validators/common");
const { CLASS_CODES } = require("../constants");
const { assertSchool, schoolFilter, inSchool } = require("../services/schoolAccess");
const ApiError = require("../utils/ApiError");
const h = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");
const { toPublic } = require("../utils/serialize");

const STATUSES = ["new", "contacted", "visited", "applied", "closed"];
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-12-10");
const phone = z.string().trim().regex(/^[0-9+\- ]{6,20}$/, "Enter a valid phone number");
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : undefined);
const present = (e) => ({ ...toPublic(e), followUpOn: iso(e.followUpOn) });

router.get("/", validate(z.object({ school: objectId.optional(), status: z.enum(STATUSES).optional(), due: z.enum(["1"]).optional() }).strict(), "query"), h(async (req, res) => {
  const { school, status, due } = req.valid.query;
  const q = db("enquiries").where(schoolFilter(req.user, school));
  if (status) q.where({ status });
  if (due) q.whereNotIn("status", ["applied", "closed"]).where("followUpOn", "<=", new Date());
  const rows = await q.orderBy([{ column: "followUpOn", order: "asc", nulls: "last" }, { column: "createdAt", order: "desc" }]).limit(300);
  const counts = await db("enquiries").where(schoolFilter(req.user, school)).groupBy("status").select("status").count("* as n");
  sendSuccess(res, { message: "Enquiries", data: rows.map(present), meta: { counts: Object.fromEntries(counts.map((c) => [c.status, Number(c.n)])) } });
}));

router.post("/", validate(z.object({
  school: objectId,
  childName: z.string().trim().min(2, "Enter the child's name").max(120),
  parentName: z.string().trim().min(2, "Enter the parent's name").max(120),
  phone,
  email: z.preprocess((v) => (v === "" ? undefined : v), z.string().trim().email("Enter a valid email").optional()),
  classWanted: z.enum(CLASS_CODES, { errorMap: () => ({ message: "Choose a class" }) }),
  source: optionalText(40),
  followUpOn: isoDay.optional(),
  note: optionalText(500),
}).strict()), h(async (req, res) => {
  const b = req.valid.body;
  assertSchool(req.user, b.school);
  const notes = b.note ? [{ at: new Date(), by: req.user.name || req.user.username, text: b.note }] : [];
  const [row] = await db("enquiries").insert({
    schoolId: b.school, childName: b.childName, parentName: b.parentName, phone: b.phone, email: b.email || null, classWanted: b.classWanted,
    source: b.source || null, followUpOn: b.followUpOn || null, notes: JSON.stringify(notes), createdById: req.user.id,
  }).returning("*");
  sendSuccess(res, { status: 201, message: `Enquiry for ${b.childName} saved`, data: present(row) });
}));

// Move it along: change the status, set the next follow-up, add a note.
router.patch("/:id", validateId, validate(z.object({
  status: z.enum(STATUSES).optional(),
  followUpOn: z.union([isoDay, z.literal("")]).optional(),
  note: optionalText(500),
}).strict()), h(async (req, res) => {
  const e = await db("enquiries").where({ id: req.params.id }).first();
  if (!e || !inSchool(req.user, e.schoolId)) throw ApiError.notFound("Enquiry not found");
  const b = req.valid.body;
  const changes = { updatedAt: db.fn.now() };
  if (b.status) changes.status = b.status;
  if (b.followUpOn !== undefined) changes.followUpOn = b.followUpOn || null;
  if (b.note) changes.notes = JSON.stringify([...(e.notes || []), { at: new Date(), by: req.user.name || req.user.username, text: b.note }]);
  const [row] = await db("enquiries").where({ id: e.id }).update(changes).returning("*");
  sendSuccess(res, { message: "Enquiry updated", data: present(row) });
}));

module.exports = router;
