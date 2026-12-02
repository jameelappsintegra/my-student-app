// Student wellbeing (mounted at /students/:id/wellbeing, after the student
// access check): health record, behaviour notes and achievements, and
// sick-room visits. Never part of records shared with another school.
const router = require("express").Router({ mergeParams: true });
const { z } = require("zod");
const db = require("../db");
const { validate } = require("../middleware/validate");
const { optionalText } = require("../validators/common");
const { notify, parentsOf } = require("../services/notificationService");
const { can } = require("../constants/permissions");
const ApiError = require("../utils/ApiError");
const h = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");
const { toPublic } = require("../utils/serialize");

const KINDS = ["achievement", "positive", "concern", "incident"];
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-12-02");
const isParent = (req) => req.user.role === "parent";
const isFamily = (req) => ["parent", "student"].includes(req.user.role);

// Checked before the body is validated, so the answer is "not allowed", not "invalid".
const recorder = (req, _res, next) => (can(req.user, "wellbeing.record") ? next() : next(new ApiError(403, "You don't have permission to do that.")));

router.use((req, _res, next) => (req.share ? next(new ApiError(403, "Shared records don't include wellbeing.")) : next()));

const student = (id) => db("students").where({ id }).first("id", "schoolId", "firstName", "lastName");

router.get("/", h(async (req, res) => {
  const sid = req.params.id;
  const [health, notes, visits] = await Promise.all([
    db("healthRecords").where({ studentId: sid }).first(),
    db("behaviourNotes as b").leftJoin("users as u", "u.id", "b.recordedById").where("b.studentId", sid)
      .modify((q) => { if (isFamily(req)) q.where("b.shareWithParents", true); })
      .orderBy([{ column: "b.date", order: "desc" }, { column: "b.createdAt", order: "desc" }]).limit(200)
      .select("b.*", "u.name as recordedBy"),
    db("sickVisits as v").leftJoin("users as u", "u.id", "v.recordedById").where("v.studentId", sid)
      .orderBy("v.at", "desc").limit(100).select("v.*", "u.name as recordedBy"),
  ]);
  sendSuccess(res, {
    message: "Wellbeing",
    data: {
      health: health ? toPublic(health) : null,
      notes: notes.map((n) => ({ ...toPublic(n), date: n.date.toISOString().slice(0, 10) })),
      visits: visits.map(toPublic),
      canEditHealth: isParent(req) || can(req.user, "health.manage"),
      canRecord: can(req.user, "wellbeing.record"),
    },
  });
}));

// Health record: the school office or the child's own parent keeps it up to date.
router.put("/health", validate(z.object({
  allergies: optionalText(500),
  conditions: optionalText(500),
  medications: optionalText(500),
  vaccinations: z.array(z.object({ name: z.string().trim().min(1).max(80), date: isoDay.optional() }).strict()).max(30).default([]),
  doctorName: optionalText(120),
  doctorPhone: z.preprocess((v) => (v === "" ? undefined : v), z.string().trim().regex(/^[0-9+\- ]{6,20}$/, "Enter a valid phone number").optional()),
  notes: optionalText(1000),
}).strict()), h(async (req, res) => {
  if (!isParent(req) && !can(req.user, "health.manage")) throw new ApiError(403, "You don't have permission to do that.");
  const b = req.valid.body;
  const row = {
    studentId: req.params.id,
    allergies: b.allergies || null, conditions: b.conditions || null, medications: b.medications || null,
    vaccinations: JSON.stringify(b.vaccinations), doctorName: b.doctorName || null, doctorPhone: b.doctorPhone || null, notes: b.notes || null,
    updatedById: req.user.id, updatedAt: db.fn.now(),
  };
  await db("healthRecords").insert(row).onConflict("studentId").merge();
  req.log.info({ event: "health.update", studentId: req.params.id }, "Health record updated");
  sendSuccess(res, { message: "Health record saved" });
}));

// Behaviour notes and achievements.
router.post("/notes", recorder, validate(z.object({
  kind: z.enum(KINDS, { errorMap: () => ({ message: "Choose achievement, positive, concern or incident" }) }),
  title: z.string().trim().min(3, "Give it a short title").max(120),
  details: optionalText(1000),
  date: isoDay,
  shareWithParents: z.boolean().default(true),
}).strict()), h(async (req, res) => {
  if (!can(req.user, "wellbeing.record")) throw new ApiError(403, "You don't have permission to do that.");
  const s = await student(req.params.id);
  const b = req.valid.body;
  const [row] = await db("behaviourNotes").insert({ studentId: s.id, schoolId: s.schoolId, ...b, details: b.details || null, recordedById: req.user.id }).returning("*");
  if (b.shareWithParents) {
    const label = { achievement: "Achievement", positive: "Good news", concern: "A note from school", incident: "Incident at school" }[b.kind];
    await notify(await parentsOf([s.id]), { type: "general", title: `${label}: ${s.firstName}`, body: b.title, link: `/students/${s.id}?tab=wellbeing` });
  }
  sendSuccess(res, { status: 201, message: "Note saved", data: toPublic(row) });
}));

router.delete("/notes/:noteId", h(async (req, res) => {
  if (!can(req.user, "wellbeing.record")) throw new ApiError(403, "You don't have permission to do that.");
  const n = await db("behaviourNotes").where({ id: req.params.noteId, studentId: req.params.id }).first("id", "recordedById");
  if (!n) throw ApiError.notFound("Note not found");
  if (n.recordedById !== req.user.id && !can(req.user, "health.manage")) throw new ApiError(403, "Only the person who wrote it or the office can delete it.");
  await db("behaviourNotes").where({ id: n.id }).del();
  sendSuccess(res, { message: "Note deleted" });
}));

// Sick-room visits; parents are told straight away.
router.post("/visits", recorder, validate(z.object({
  complaint: z.string().trim().min(3, "What was wrong?").max(300),
  action: optionalText(500),
  sentHome: z.boolean().default(false),
}).strict()), h(async (req, res) => {
  if (!can(req.user, "wellbeing.record")) throw new ApiError(403, "You don't have permission to do that.");
  const s = await student(req.params.id);
  const b = req.valid.body;
  const [row] = await db("sickVisits").insert({ studentId: s.id, schoolId: s.schoolId, complaint: b.complaint, action: b.action || null, sentHome: b.sentHome, recordedById: req.user.id }).returning("*");
  await notify(await parentsOf([s.id]), {
    type: "general", title: `${s.firstName} visited the sick room`, body: `${b.complaint}${b.action ? `. ${b.action}` : ""}${b.sentHome ? ". Sent home." : ""}`, link: `/students/${s.id}?tab=wellbeing`,
  });
  sendSuccess(res, { status: 201, message: "Visit recorded; parents told", data: toPublic(row) });
}));

module.exports = router;
