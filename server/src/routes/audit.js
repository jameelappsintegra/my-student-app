const router = require("express").Router();
const { z } = require("zod");
const db = require("../db");
const { validate } = require("../middleware/validate");
const h = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");
const { buildPagination, escapeLike } = require("../utils/query");
const { toPublic } = require("../utils/serialize");

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
router.get("/", validate(z.object({
  event: z.string().trim().max(60).optional(),
  actor: z.string().trim().max(60).optional(),
  from: isoDay.optional(),
  to: isoDay.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
}).strict(), "query"), h(async (req, res) => {
  const q = req.valid.query;
  const filter = (b) => {
    if (q.event) b.where("event", "like", `${escapeLike(q.event)}%`);
    if (q.actor) b.where("actorName", "ilike", `%${escapeLike(q.actor)}%`);
    if (q.from) b.where("at", ">=", new Date(`${q.from}T00:00:00Z`));
    if (q.to) b.where("at", "<=", new Date(`${q.to}T23:59:59Z`));
  };
  // Entries are kept for 12 months.
  await db("auditLogs").where("at", "<", new Date(Date.now() - 365 * 86400000)).del();
  const [rows, [{ n: total }], events] = await Promise.all([
    db("auditLogs").where(filter).orderBy([{ column: "at", order: "desc" }, { column: "id", order: "desc" }]).offset((q.page - 1) * q.limit).limit(q.limit),
    db("auditLogs").where(filter).count({ n: "*" }),
    db("auditLogs").distinct("event").orderBy("event"),
  ]);
  sendSuccess(res, { message: "Audit log", data: { items: rows.map(toPublic), events: events.map((e) => e.event) }, pagination: buildPagination(q.page, q.limit, total) });
}));

module.exports = router;
