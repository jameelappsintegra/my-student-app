// Publishing exam results for a whole class.
const router = require("express").Router();
const { z } = require("zod");
const db = require("../db");
const { validate } = require("../middleware/validate");
const { requirePermission: perm, canTeach } = require("../middleware/authorize");
const { objectId, classCode, academicYear } = require("../validators/common");
const { notify, parentsOf } = require("../services/notificationService");
const ApiError = require("../utils/ApiError");
const h = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");

const where = {
  school: objectId,
  className: classCode,
  section: z.preprocess((v) => (v === "" ? undefined : v), z.string().trim().toUpperCase().regex(/^[A-Z]{1,5}$/).optional()),
  academicYear,
  exam: z.string().trim().min(1).max(60),
};

const classStudents = (q) => db("students").where({ schoolId: q.school, className: q.className }).whereNull("deletedAt").modify((b) => { if (q.section) b.where({ section: q.section }); });

// Status per exam for a class, to show what is published.
router.get("/status", perm("results.manage"), validate(z.object({ school: objectId, className: classCode, section: where.section, academicYear }).strict(), "query"), h(async (req, res) => {
  const q = req.valid.query;
  if (!canTeach(req.user, q)) throw new ApiError(403, "You are not assigned to this class.");
  const ids = (await classStudents(q).select("id")).map((s) => s.id);
  const rows = ids.length
    ? await db("examResults").whereIn("studentId", ids).where({ academicYear: q.academicYear }).groupBy("exam").orderBy("exam")
      .select("exam", db.raw("count(*)::int as results"), db.raw("count(*) filter (where status = 'published')::int as published"))
    : [];
  sendSuccess(res, { message: "Result status", data: { students: ids.length, exams: rows.map((r) => ({ exam: r.exam, results: r.results, published: r.published })) } });
}));

router.post("/publish", perm("results.publish"), validate(z.object({ ...where, publish: z.boolean().default(true) }).strict()), h(async (req, res) => {
  const b = req.valid.body;
  if (!canTeach(req.user, b)) throw new ApiError(403, "This class isn't in your school.");
  const ids = (await classStudents(b).select("id")).map((s) => s.id);
  const results = () => db("examResults").whereIn("studentId", ids).where({ academicYear: b.academicYear, exam: b.exam });
  const matchedCount = ids.length ? (await results().count({ n: "*" }))[0].n : 0;
  if (!matchedCount) throw ApiError.notFound("No marks have been entered for that exam yet.");
  const target = b.publish ? "published" : "draft";
  const modifiedCount = await results().whereNot({ status: target }).update(
    b.publish
      ? { status: "published", publishedAt: new Date(), publishedById: req.user.id, updatedAt: db.fn.now() }
      : { status: "draft", publishedAt: null, publishedById: null, updatedAt: db.fn.now() }
  );
  let sent = 0;
  if (b.publish && modifiedCount) {
    const withResults = await results().select("studentId");
    const parents = await parentsOf(withResults.map((r) => r.studentId));
    sent = await notify(parents.map((p) => p.id), { type: "result", title: `${b.exam} results published`, body: "Open your child's Academics tab to see the marks.", link: "/" });
  }
  req.log.info({ event: b.publish ? "results.publish" : "results.unpublish", className: b.className, section: b.section, exam: b.exam, count: matchedCount }, "Results publishing");
  sendSuccess(res, { message: b.publish ? `${matchedCount} results published${sent ? `; ${sent} parents notified` : ""}.` : `${matchedCount} results moved back to draft.`, data: { results: matchedCount } });
}));

module.exports = router;
