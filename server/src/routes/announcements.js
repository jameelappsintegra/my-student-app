const router = require("express").Router();
const { z } = require("zod");
const db = require("../db");
const { AUDIENCES } = require("../domain");
const { validate, validateId } = require("../middleware/validate");
const { requirePermission: perm, schoolIds, familyIds, isFamily } = require("../middleware/authorize");
const { objectId, classCode, optionalText } = require("../validators/common");
const { notify, parentsOf } = require("../services/notificationService");
const ApiError = require("../utils/ApiError");
const h = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");
const { toPublic } = require("../utils/serialize");

// Where-callback (over alias "a") for announcements this user may read.
async function visibleFilter(user) {
  const now = new Date();
  const base = (b) => b.where((w) => w.whereNull("a.expiresAt").orWhere("a.expiresAt", ">", now));
  if (user.role === "admin") return base;
  let schools;
  let classes = null;
  let audiences;
  if (isFamily(user)) {
    const kids = await db("students").whereIn("id", familyIds(user)).select("schoolId", "className");
    schools = kids.map((k) => k.schoolId);
    classes = kids.map((k) => k.className);
    audiences = user.role === "student" ? ["everyone", "students"] : ["everyone", "parents"];
  } else {
    schools = schoolIds(user) || [];
    if (user.role === "teacher") classes = (user.assignments || []).map((a) => a.className);
    audiences = ["everyone", "staff"];
  }
  return (b) => {
    base(b);
    b.whereIn("a.audience", audiences);
    b.where((w) => w.whereNull("a.schoolId").orWhereIn("a.schoolId", schools));
    if (classes) b.where((w) => w.whereNull("a.className").orWhereIn("a.className", classes));
  };
}

router.get("/", h(async (req, res) => {
  const rows = await db("announcements as a")
    .leftJoin("users as u", "u.id", "a.authorId")
    .leftJoin("schools as s", "s.id", "a.schoolId")
    .where(await visibleFilter(req.user))
    .orderBy([{ column: "a.pinned", order: "desc" }, { column: "a.createdAt", order: "desc" }, { column: "a.id" }])
    .limit(100)
    .select("a.*", "u.name as authorName", "u.role as authorRole", "s.name as schoolName");
  sendSuccess(res, {
    message: "Announcements",
    data: rows.map(({ authorName, authorRole, schoolName, ...a }) => ({ ...toPublic(a), author: a.authorId ? { name: authorName, role: authorRole } : null, school: a.schoolId ? { id: a.schoolId, name: schoolName } : null })),
  });
}));

router.post(
  "/",
  perm("announcements.manage"),
  validate(z.object({
    title: z.string().trim().min(3, "Enter a title").max(160),
    body: z.string().trim().min(1, "Write the announcement").max(4000),
    school: objectId.optional(),
    className: classCode.optional(),
    audience: z.enum(AUDIENCES).default("everyone"),
    pinned: z.boolean().optional(),
    eventDate: z.coerce.date().optional(),
    expiresAt: z.coerce.date().optional(),
    notify: z.boolean().default(true),
  }).strict()),
  h(async (req, res) => {
    const b = req.valid.body;
    const allowed = schoolIds(req.user);
    if (allowed && (!b.school || !allowed.includes(b.school))) throw new ApiError(403, "Choose one of your own schools.");
    const { notify: send, ...doc } = b;
    const { school, ...rest } = doc;
    const [a] = await db("announcements").insert({ ...rest, schoolId: school || null, authorId: req.user.id }).returning("*");
    let sent = 0;
    if (send) {
      const users = [];
      if (b.audience !== "staff") {
        const kids = await db("students").whereNull("deletedAt").where({ status: "active" }).modify((q) => {
          if (b.school) q.where({ schoolId: b.school });
          if (b.className) q.where({ className: b.className });
        }).select("id");
        users.push(...(await parentsOf(kids.map((k) => k.id))).map((p) => p.id));
      }
      if (b.audience !== "parents") {
        const staff = b.school
          ? await db("users as u").where("u.active", true).where((w) => w
            .where("u.role", "admin")
            .orWhereExists(db("userSchools as us").whereRaw("us.user_id = u.id").where("us.schoolId", b.school).whereIn("u.role", ["principal", "schooladmin"]))
            .orWhereExists(db("userAssignments as ua").whereRaw("ua.user_id = u.id").where("ua.schoolId", b.school).where("u.role", "teacher")))
            .select("u.id")
          : await db("users").where({ active: true }).whereIn("role", ["admin", "principal", "schooladmin", "teacher"]).select("id");
        users.push(...staff.map((u) => u.id));
      }
      sent = await notify(users.filter((u) => String(u) !== String(req.user.id)), { type: "announcement", title: b.title, body: b.body.slice(0, 300), link: "/announcements" });
    }
    req.log.info({ event: "announcement.create", announcementId: a.id, school: b.school, notified: sent }, "Announcement posted");
    sendSuccess(res, { status: 201, message: `Announcement posted${sent ? ` and sent to ${sent} people` : ""}.`, data: toPublic(a) });
  })
);

router.delete("/:id", validateId, perm("announcements.manage"), h(async (req, res) => {
  const a = await db("announcements").where({ id: req.params.id }).first();
  const allowed = schoolIds(req.user);
  if (!a || (allowed && !allowed.includes(String(a.schoolId)))) throw ApiError.notFound("Announcement not found");
  await db("announcements").where({ id: a.id }).del();
  req.log.info({ event: "announcement.delete", announcementId: req.params.id }, "Announcement deleted");
  sendSuccess(res, { message: "Announcement deleted" });
}));

module.exports = router;
