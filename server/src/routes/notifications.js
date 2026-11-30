const router = require("express").Router();
const { z } = require("zod");
const db = require("../db");
const { validate } = require("../middleware/validate");
const { objectId } = require("../validators/common");
const h = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");
const { toPublic } = require("../utils/serialize");

router.get("/", validate(z.object({ unread: z.enum(["true", "false"]).optional() }).strict(), "query"), h(async (req, res) => {
  const q = db("notifications").where({ userId: req.user.id });
  if (req.valid.query.unread === "true") q.whereNull("readAt");
  const [rows, [{ n: unread }]] = await Promise.all([
    q.orderBy([{ column: "createdAt", order: "desc" }, { column: "id", order: "desc" }]).limit(50),
    db("notifications").where({ userId: req.user.id }).whereNull("readAt").count({ n: "*" }),
  ]);
  sendSuccess(res, { message: "Notifications", data: { items: rows.map(toPublic), unread } });
}));

router.post("/read", validate(z.object({ ids: z.array(objectId).max(100).optional(), all: z.boolean().optional() }).strict()), h(async (req, res) => {
  const q = db("notifications").where({ userId: req.user.id }).whereNull("readAt");
  if (!req.valid.body.all) q.whereIn("id", req.valid.body.ids || []);
  const modifiedCount = await q.update({ readAt: new Date(), updatedAt: db.fn.now() });
  sendSuccess(res, { message: "Marked as read", data: { updated: modifiedCount } });
}));

module.exports = router;
