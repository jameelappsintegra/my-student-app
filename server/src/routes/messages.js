// Parent–teacher messages. A conversation is about one child, between one
// parent and one member of staff (the child's teachers or principal).
const router = require("express").Router();
const { z } = require("zod");
const db = require("../db");
const { validate, validateId } = require("../middleware/validate");
const { studentScope } = require("../middleware/authorize");
const { objectId } = require("../validators/common");
const { notify, staffFor } = require("../services/notificationService");
const { isStaff } = require("../services/staffDirectory");
const ApiError = require("../utils/ApiError");
const h = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");

const body = z.string().trim().min(1, "Write a message").max(2000);
const name = (u) => u?.name || u?.username;

function guard(req) {
  if (req.user.role !== "parent" && !isStaff(req.user)) throw new ApiError(403, "Messages are for parents and school staff.");
}

const myChild = (user, id) => user.role === "parent" && (user.children || []).map(String).includes(String(id));
const studentRow = (id) => db("students").where({ id }).whereNull("deletedAt").first("id", "schoolId", "className", "section", "firstName", "lastName");

// Who this person can start a conversation with.
router.get("/contacts", h(async (req, res) => {
  guard(req);
  if (req.user.role === "parent") {
    const kids = await db("students").whereIn("id", (req.user.children || []).map(String)).whereNull("deletedAt").select("id", "schoolId", "className", "section", "firstName", "lastName");
    const out = [];
    for (const k of kids) {
      const ids = await staffFor(k.schoolId, k.className, k.section);
      const staff = ids.length ? await db("users").whereIn("id", ids).orderBy("name").select("id", "name", "username", "role") : [];
      out.push({ student: { id: k.id, name: `${k.firstName} ${k.lastName}` }, people: staff.map((s) => ({ id: s.id, name: name(s), role: s.role })) });
    }
    return sendSuccess(res, { message: "Contacts", data: out });
  }
  sendSuccess(res, { message: "Contacts", data: [] });
}));

// Staff: the parents of one of their students.
router.get("/parents", validate(z.object({ student: objectId }).strict(), "query"), h(async (req, res) => {
  guard(req);
  if (req.user.role === "parent") throw new ApiError(403, "Only staff can look up parents.");
  const s = await db("students as s").where("s.id", req.valid.query.student).whereNull("s.deletedAt").where(studentScope(req.user, "s")).first("s.id");
  if (!s) throw ApiError.notFound("Student not found");
  const parents = await db("users as u").join("userChildren as c", "c.userId", "u.id").where({ "c.studentId": s.id, "u.role": "parent", "u.active": true }).select("u.id", "u.name", "u.username");
  sendSuccess(res, { message: "Parents", data: parents.map((p) => ({ id: p.id, name: name(p) })) });
}));

const listQuery = (user) =>
  db("conversations as c")
    .join("students as s", "s.id", "c.studentId")
    .join("users as p", "p.id", "c.parentId")
    .join("users as st", "st.id", "c.staffId")
    .where(user.role === "parent" ? "c.parentId" : "c.staffId", user.id)
    .select("c.*", "s.firstName", "s.lastName", "s.className", "s.section", "p.name as parentName", "p.username as parentUser", "st.name as staffName", "st.username as staffUser", "st.role as staffRole");

const presentConv = (c, user) => ({
  id: c.id,
  student: { id: c.studentId, name: `${c.firstName} ${c.lastName}`, className: c.className, section: c.section || undefined },
  with: user.role === "parent" ? { id: c.staffId, name: c.staffName || c.staffUser, role: c.staffRole } : { id: c.parentId, name: c.parentName || c.parentUser, role: "parent" },
  unread: user.role === "parent" ? c.parentUnread : c.staffUnread,
  lastMessageAt: c.lastMessageAt,
  last: c.lastBody || undefined,
});

router.get("/", h(async (req, res) => {
  guard(req);
  const rows = await listQuery(req.user).orderBy("c.lastMessageAt", "desc").limit(100);
  const last = rows.length
    ? await db.raw("select distinct on (conversation_id) conversation_id, body from messages where conversation_id = any(?) order by conversation_id, created_at desc", [rows.map((r) => r.id)])
    : { rows: [] };
  const byConv = new Map(last.rows.map((r) => [r.conversationId || r.conversation_id, r.body]));
  sendSuccess(res, { message: "Conversations", data: rows.map((r) => presentConv({ ...r, lastBody: byConv.get(r.id) }, req.user)), meta: { unread: rows.reduce((n, r) => n + (req.user.role === "parent" ? r.parentUnread : r.staffUnread), 0) } });
}));

async function send(req, conv, text) {
  const mineIsParent = req.user.role === "parent";
  await db.transaction(async (trx) => {
    await trx("messages").insert({ conversationId: conv.id, senderId: req.user.id, body: text });
    await trx("conversations").where({ id: conv.id }).update({
      lastMessageAt: db.fn.now(),
      updatedAt: db.fn.now(),
      ...(mineIsParent ? { staffUnread: db.raw("staff_unread + 1") } : { parentUnread: db.raw("parent_unread + 1") }),
    });
  });
  const student = await studentRow(conv.studentId);
  await notify([mineIsParent ? conv.staffId : conv.parentId], {
    type: "general", title: `Message from ${name(req.user)}`, body: `About ${student.firstName} ${student.lastName}: ${text.slice(0, 140)}`, link: `/messages?c=${conv.id}`,
  });
}

// Start (or continue) a conversation about a child.
router.post("/", validate(z.object({ student: objectId, to: objectId, body }).strict()), h(async (req, res) => {
  guard(req);
  const { student: sid, to, body: text } = req.valid.body;
  const student = await studentRow(sid);
  if (!student) throw ApiError.notFound("Student not found");
  let parentId;
  let staffId;
  if (req.user.role === "parent") {
    if (!myChild(req.user, sid)) throw ApiError.notFound("Student not found");
    const allowed = await staffFor(student.schoolId, student.className, student.section);
    if (!allowed.includes(to)) throw ApiError.badRequest("You can message your child's teachers and principal.");
    parentId = req.user.id;
    staffId = to;
  } else {
    const ok = await db("students as s").where("s.id", sid).where(studentScope(req.user, "s")).first("s.id");
    if (!ok) throw ApiError.notFound("Student not found");
    const link = await db("userChildren as c").join("users as u", "u.id", "c.userId").where({ "c.studentId": sid, "c.userId": to, "u.role": "parent" }).first("u.id");
    if (!link) throw ApiError.badRequest("That person isn't a parent of this student.");
    parentId = to;
    staffId = req.user.id;
  }
  await db("conversations").insert({ schoolId: student.schoolId, studentId: sid, parentId, staffId }).onConflict(["studentId", "parentId", "staffId"]).ignore();
  const conv = await db("conversations").where({ studentId: sid, parentId, staffId }).first();
  await send(req, conv, text);
  req.log.info({ event: "message.send", conversationId: conv.id }, "Message sent");
  sendSuccess(res, { status: 201, message: "Message sent", data: { id: conv.id } });
}));

const mine = async (req) => {
  const conv = await db("conversations").where({ id: req.params.id }).first();
  if (!conv || (conv.parentId !== req.user.id && conv.staffId !== req.user.id)) throw ApiError.notFound("Conversation not found");
  return conv;
};

// The messages of a conversation (marks them read for me).
router.get("/:id", validateId, h(async (req, res) => {
  guard(req);
  const conv = await mine(req);
  const rows = await db("messages as m").join("users as u", "u.id", "m.senderId").where("m.conversationId", conv.id)
    .orderBy("m.createdAt").limit(500).select("m.id", "m.body", "m.createdAt", "m.senderId", "u.name", "u.username");
  await db("conversations").where({ id: conv.id }).update(conv.parentId === req.user.id ? { parentUnread: 0 } : { staffUnread: 0 });
  const [c] = await listQuery(req.user).where("c.id", conv.id);
  sendSuccess(res, {
    message: "Messages",
    data: { conversation: presentConv(c, req.user), messages: rows.map((m) => ({ id: m.id, body: m.body, at: m.createdAt, mine: m.senderId === req.user.id, from: m.name || m.username })) },
  });
}));

router.post("/:id", validateId, validate(z.object({ body }).strict()), h(async (req, res) => {
  guard(req);
  const conv = await mine(req);
  await send(req, conv, req.valid.body.body);
  sendSuccess(res, { status: 201, message: "Message sent" });
}));

module.exports = router;
