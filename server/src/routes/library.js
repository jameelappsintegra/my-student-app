// Library catalogue, lending and late fines.
const router = require("express").Router();
const { z } = require("zod");
const db = require("../db");
const { notify, parentsOf } = require("../services/notificationService");
const { fileUpload } = require("../middleware/upload");
const { validate, validateId } = require("../middleware/validate");
const { requirePermission: perm, isFamily, familyIds } = require("../middleware/authorize");
const { can } = require("../constants/permissions");
const { objectId, optionalText } = require("../validators/common");
const { assertSchool, schoolFilter } = require("../services/schoolAccess");
const { visibleSchoolIds } = require("../services/classScope");
const { getSettings, money, todayIn } = require("../services/schoolSettings");
const { escapeLike } = require("../utils/query");
const ApiError = require("../utils/ApiError");
const h = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");
const { toPublic } = require("../utils/serialize");
const { bookPublic } = require("../domain");

const DAY = 86400000;
const day = (s) => new Date(`${s}T00:00:00.000Z`);
const isoDay = /^\d{4}-\d{2}-\d{2}$/;

const HOLD_DAYS = 3;

// Ready holds past their pick-up date expire, and the next waiting
// reservation moves up. Returns the number of copies now held.
async function refreshHolds(bookId, settings) {
  const today = day(todayIn(settings.timezone));
  await db("bookReservations").where({ bookId, status: "ready" }).where("readyUntil", "<", today).update({ status: "expired", updatedAt: db.fn.now() });
  const book = await db("books").where({ id: bookId }).first();
  if (!book) return 0;
  let held = (await db("bookReservations").where({ bookId, status: "ready" }).count({ n: "*" }))[0].n;
  // Each free copy goes to the next student in the queue.
  while (book.copies - book.issued - held > 0) {
    const readyUntil = new Date(today.getTime() + HOLD_DAYS * DAY);
    const { rows } = await db.raw(
      `update book_reservations set status = 'ready', ready_at = now(), ready_until = ?, updated_at = now()
       where id = (select id from book_reservations where book_id = ? and status = 'waiting' order by created_at, id limit 1 for update skip locked)
       returning id, student_id, ready_until`,
      [readyUntil, bookId]
    );
    const next = rows[0];
    if (!next) break;
    held += 1;
    const family = await parentsOf([next.studentId]);
    await notify(family.map((u) => u.id), { type: "library", title: `Ready to collect: ${book.title}`, body: `Your reserved book is kept at the library until ${next.readyUntil.toISOString().slice(0, 10)}.`, link: "/library" });
  }
  return held;
}

const bookBody = z.object({
  school: objectId,
  title: z.string().trim().min(1, "Enter the title").max(200),
  author: optionalText(120),
  isbn: z.preprocess((v) => (v === "" ? undefined : v), z.string().trim().regex(/^[0-9X-]{10,17}$/i, "ISBN is 10 or 13 digits").optional()),
  category: optionalText(60),
  publisher: optionalText(120),
  shelf: optionalText(30),
  copies: z.coerce.number().int().min(1, "At least one copy").max(1000),
}).strict();

// Catalogue: staff see their schools; students and parents can browse
// their own school's books.
router.get("/books", validate(z.object({ school: objectId.optional(), search: optionalText(80), available: z.enum(["true", "false"]).optional() }).strict(), "query"), h(async (req, res) => {
  const q = req.valid.query;
  let scope;
  if (isFamily(req.user)) {
    const ids = await visibleSchoolIds(req.user);
    const list = q.school ? ids.filter((x) => x === q.school) : ids;
    scope = (b) => b.whereIn("schoolId", list);
  } else scope = schoolFilter(req.user, q.school);
  const rows = await db("books")
    .where(scope)
    .modify((b) => {
      if (q.search) {
        const like = `%${escapeLike(q.search)}%`;
        b.where((w) => w.where("title", "ilike", like).orWhere("author", "ilike", like).orWhere("isbn", "ilike", like).orWhere("category", "ilike", like));
      }
      if (q.available === "true") b.whereRaw("issued < copies");
    })
    .orderBy([{ column: "title" }, { column: "id" }])
    .limit(300);
  const ids = rows.map((b) => b.id);
  const holds = ids.length
    ? await db("bookReservations").whereIn("bookId", ids).whereIn("status", ["waiting", "ready"]).groupBy("bookId", "status").select("bookId", "status").count({ n: "*" })
    : [];
  const count = (b, st) => holds.find((x) => x.bookId === b.id && x.status === st)?.n || 0;
  // Families also see whether they've reserved each book.
  const mine = isFamily(req.user) && ids.length
    ? new Map((await db("bookReservations").whereIn("bookId", ids).whereIn("studentId", familyIds(req.user)).whereIn("status", ["waiting", "ready"])).map((r) => [r.bookId, r]))
    : isFamily(req.user) ? new Map() : null;
  sendSuccess(res, {
    message: "Books",
    data: rows.map((b) => {
      const j = bookPublic(b);
      const onHold = count(b, "ready");
      const r = mine?.get(b.id);
      return { ...j, onHold, waiting: count(b, "waiting"), available: Math.max(0, j.copies - j.issued - onHold), ...(mine ? { myReservation: r ? { id: r.id, status: r.status, readyUntil: r.readyUntil || undefined } : null } : {}) };
    }),
  });
}));

const bookColumns = ({ school, ...rest }) => ({ ...rest, schoolId: school });

router.post("/books", perm("library.manage"), validate(bookBody), h(async (req, res) => {
  assertSchool(req.user, req.valid.body.school);
  const [b] = await db("books").insert(bookColumns(req.valid.body)).returning("*");
  req.log.info({ event: "library.book.create", bookId: b.id }, "Book added");
  sendSuccess(res, { status: 201, message: `${b.title} added`, data: bookPublic(b) });
}));

const loadBook = async (user, id) => {
  const b = await db("books").where({ id }).first();
  if (!b) throw ApiError.notFound("Book not found");
  assertSchool(user, b.schoolId, "book");
  return b;
};

router.put("/books/:id", validateId, perm("library.manage"), validate(bookBody), h(async (req, res) => {
  const b = await loadBook(req.user, req.params.id);
  if (String(req.valid.body.school) !== String(b.schoolId)) throw ApiError.badRequest("A book can't move to another school.");
  if (req.valid.body.copies < b.issued) throw ApiError.badRequest(`${b.issued} copies are out on loan; copies can't be lower.`);
  const blank = { author: null, isbn: null, category: null, publisher: null, shelf: null };
  const [row] = await db("books").where({ id: b.id }).update({ ...blank, ...bookColumns(req.valid.body), updatedAt: db.fn.now() }).returning("*");
  sendSuccess(res, { message: `${row.title} updated`, data: bookPublic(row) });
}));

router.delete("/books/:id", validateId, perm("library.manage"), h(async (req, res) => {
  const b = await loadBook(req.user, req.params.id);
  if (b.issued > 0) throw ApiError.conflict("Copies of this book are still out on loan.");
  await db("books").where({ id: b.id }).del(); // its loan history and reservations go with it
  req.log.info({ event: "library.book.delete", bookId: req.params.id }, "Book removed");
  sendSuccess(res, { message: "Book removed" });
}));

// Loans joined with their book and student.
async function loanRows(modify, trx = db) {
  const q = trx("bookIssues as i")
    .leftJoin("books as b", "b.id", "i.bookId")
    .leftJoin("students as s", "s.id", "i.studentId")
    .select("i.*", "b.title as bTitle", "b.author as bAuthor", "s.firstName as sFirst", "s.lastName as sLast", "s.className as sClass", "s.section as sSection", "s.admissionNumber as sNumber");
  modify(q);
  const rows = await q;
  return rows.map(({ bTitle, bAuthor, sFirst, sLast, sClass, sSection, sNumber, ...r }) => ({
    ...r,
    book: bTitle !== null && bTitle !== undefined ? { id: r.bookId, title: bTitle, author: bAuthor || undefined } : r.bookId,
    student: sFirst ? { id: r.studentId, name: `${sFirst} ${sLast}`, className: sClass, section: sSection || undefined, admissionNumber: sNumber } : r.studentId,
  }));
}

const present = (x, today) => {
  const { book, student, ...rest } = x;
  return {
    ...toPublic(rest),
    book: book && typeof book === "object" ? book : rest.bookId,
    student: student && typeof student === "object" ? student : rest.studentId,
    overdue: !x.returnedAt && x.dueAt.toISOString().slice(0, 10) < today,
  };
};
const loanOut = (row) => toPublic(row);

router.get("/issues", perm("library.manage"), validate(z.object({ school: objectId.optional(), status: z.enum(["open", "overdue", "returned", "fines"]).optional(), student: objectId.optional() }).strict(), "query"), h(async (req, res) => {
  const q = req.valid.query;
  const today = todayIn((await getSettings(q.school)).timezone);
  const rows = await loanRows((b) => {
    b.where(schoolFilter(req.user, q.school, "i.schoolId"));
    if (q.student) b.where("i.studentId", q.student);
    if (q.status === "open") b.whereNull("i.returnedAt");
    if (q.status === "overdue") b.whereNull("i.returnedAt").where("i.dueAt", "<", day(today));
    if (q.status === "returned") b.whereNotNull("i.returnedAt");
    if (q.status === "fines") b.where("i.fineStatus", "due");
    b.orderByRaw("i.returned_at nulls first, i.due_at, i.id").limit(300);
  });
  const st = await getSettings(q.school || rows[0]?.schoolId);
  // How many loans are in each list, for the filter chips.
  const [c] = await db("bookIssues as i").where(schoolFilter(req.user, q.school, "i.schoolId")).modify((b) => { if (q.student) b.where("i.studentId", q.student); })
    .select(
      db.raw("count(*) filter (where i.returned_at is null)::int as open"),
      db.raw("count(*) filter (where i.returned_at is null and i.due_at < ?)::int as overdue", [day(today)]),
      db.raw("count(*) filter (where i.fine_status = 'due')::int as fines"),
    );
  sendSuccess(res, { message: "Loans", data: rows.map((x) => ({ ...present(x, today), currency: st.currency, locale: st.locale })), meta: { counts: c } });
}));

// Lend a book. The copy count is checked and taken in one atomic update so
// two librarians can't lend the last copy twice.
router.post("/issues", perm("library.manage"), validate(z.object({ book: objectId, student: objectId, dueDate: z.string().regex(isoDay, "Use a date like 2026-12-10").optional() }).strict()), h(async (req, res) => {
  const b = req.valid.body;
  const book = await loadBook(req.user, b.book);
  const student = await db("students").where({ id: b.student, status: "active" }).whereNull("deletedAt").first("id", "schoolId", "firstName", "lastName");
  if (!student) throw ApiError.notFound("Student not found");
  if (String(student.schoolId) !== String(book.schoolId)) throw ApiError.badRequest("This book belongs to another school's library.");
  const settings = await getSettings(book.schoolId);
  const open = (await db("bookIssues").where({ studentId: student.id }).whereNull("returnedAt").count({ n: "*" }))[0].n;
  if (open >= settings.library.maxBooks) throw ApiError.conflict(`${student.firstName} already has ${open} books out (the limit is ${settings.library.maxBooks}).`);
  if (await db("bookIssues").where({ studentId: student.id, bookId: book.id }).whereNull("returnedAt").first("id")) throw ApiError.conflict(`${student.firstName} already has a copy of this book.`);
  const unpaid = await db("bookIssues").where({ studentId: student.id, fineStatus: "due" }).first("id");
  if (unpaid) throw ApiError.conflict(`${student.firstName} has an unpaid library fine. Collect it first.`);
  const today = todayIn(settings.timezone);
  const due = b.dueDate ? day(b.dueDate) : new Date(day(today).getTime() + settings.library.loanDays * DAY);
  if (due < day(today)) throw ApiError.badRequest("The return date can't be in the past.");
  // Copies kept for students who reserved the book can only go to them.
  const held = await refreshHolds(book.id, settings);
  const ownHold = await db("bookReservations").where({ bookId: book.id, studentId: student.id, status: "ready" }).first("id");
  const fresh = await db("books").where({ id: book.id }).first();
  if (!ownHold && fresh.copies - fresh.issued - held <= 0) {
    throw ApiError.conflict(held ? "The free copies are kept for students who reserved this book." : "No copies are available right now.");
  }
  const issue = await db.transaction(async (trx) => {
    const took = await trx("books").where({ id: book.id }).whereRaw("issued < copies").increment("issued", 1).returning("id");
    if (!took.length) throw ApiError.conflict("No copies are available right now.");
    await trx("bookReservations").where({ bookId: book.id, studentId: student.id }).whereIn("status", ["ready", "waiting"]).update({ status: "fulfilled", updatedAt: db.fn.now() });
    const [row] = await trx("bookIssues").insert({ schoolId: book.schoolId, bookId: book.id, studentId: student.id, issuedAt: new Date(), dueAt: due, issuedById: req.user.id }).returning("*");
    return row;
  });
  req.log.info({ event: "library.issue", issueId: issue.id, bookId: book.id, studentId: b.student }, "Book issued");
  sendSuccess(res, { status: 201, message: `${book.title} lent to ${student.firstName}. Due back ${due.toISOString().slice(0, 10)}.`, data: loanOut(issue) });
}));

router.post("/issues/:id/return", validateId, perm("library.manage"), validate(z.object({ fine: z.enum(["collect", "waive", "later"]).optional() }).strict()), h(async (req, res) => {
  const issue = await db("bookIssues").where({ id: req.params.id }).first();
  if (!issue) throw ApiError.notFound("Loan not found");
  assertSchool(req.user, issue.schoolId, "loan");
  if (issue.returnedAt) throw ApiError.conflict("This book was already returned.");
  const settings = await getSettings(issue.schoolId);
  const today = day(todayIn(settings.timezone));
  const dueDay = day(issue.dueAt.toISOString().slice(0, 10));
  const daysLate = Math.max(0, Math.round((today - dueDay) / DAY));
  const fine = daysLate * settings.library.finePerDay;
  const choice = req.valid.body.fine || "later";
  // Mark returned first (atomic on returnedAt) so a double click can't
  // return the copy to the shelf twice.
  const updated = await db.transaction(async (trx) => {
    const [row] = await trx("bookIssues")
      .where({ id: issue.id })
      .whereNull("returnedAt")
      .update({ returnedAt: new Date(), returnedToId: req.user.id, fine, fineStatus: fine === 0 ? "none" : choice === "collect" ? "paid" : choice === "waive" ? "waived" : "due", ...(fine && choice !== "later" ? { fineSettledAt: new Date() } : {}), updatedAt: db.fn.now() })
      .returning("*");
    if (!row) throw ApiError.conflict("This book was already returned.");
    await trx("books").where({ id: issue.bookId }).where("issued", ">", 0).decrement("issued", 1);
    return row;
  });
  const before = (await db("bookReservations").where({ bookId: issue.bookId, status: "ready" }).count({ n: "*" }))[0].n;
  const held = await refreshHolds(issue.bookId, settings);
  req.log.info({ event: "library.return", issueId: issue.id, daysLate, fine }, "Book returned");
  const hold = held > before ? " Keep this copy aside: it's reserved for the next student, who has been told." : "";
  const msg = (fine ? `Returned ${daysLate} days late. Fine ${money(settings, fine)} ${updated.fineStatus === "paid" ? "collected" : updated.fineStatus === "waived" ? "waived" : "is due"}.` : "Returned on time.") + hold;
  sendSuccess(res, { message: msg, data: loanOut(updated) });
}));

router.post("/issues/:id/fine", validateId, perm("library.manage"), validate(z.object({ action: z.enum(["collect", "waive"]) }).strict()), h(async (req, res) => {
  const issue = await db("bookIssues").where({ id: req.params.id }).first();
  if (!issue) throw ApiError.notFound("Loan not found");
  assertSchool(req.user, issue.schoolId, "loan");
  if (issue.fineStatus !== "due") throw ApiError.badRequest("There is no unpaid fine on this loan.");
  const [row] = await db("bookIssues").where({ id: issue.id }).update({ fineStatus: req.valid.body.action === "collect" ? "paid" : "waived", fineSettledAt: new Date(), updatedAt: db.fn.now() }).returning("*");
  req.log.info({ event: `library.fine.${req.valid.body.action}`, issueId: issue.id, fine: issue.fine }, "Library fine settled");
  sendSuccess(res, { message: row.fineStatus === "paid" ? "Fine collected." : "Fine waived.", data: loanOut(row) });
}));

// ---------- Renewals and reminders ----------
const MAX_RENEWALS = 2;

router.post("/issues/:id/renew", validateId, perm("library.manage"), h(async (req, res) => {
  const [issue] = await loanRows((b) => b.where("i.id", req.params.id));
  if (!issue) throw ApiError.notFound("Loan not found");
  assertSchool(req.user, issue.schoolId, "loan");
  if (issue.returnedAt) throw ApiError.conflict("This book was already returned.");
  const settings = await getSettings(issue.schoolId);
  const today = todayIn(settings.timezone);
  if (issue.dueAt.toISOString().slice(0, 10) < today) throw ApiError.badRequest("This loan is overdue. Return it (and settle any fine) instead of renewing.");
  if (issue.renewals >= MAX_RENEWALS) throw ApiError.badRequest(`A loan can be renewed at most ${MAX_RENEWALS} times.`);
  if (await db("bookReservations").where({ bookId: issue.bookId, status: "waiting" }).first("id")) throw ApiError.conflict("Other students are waiting for this book, so it can't be renewed.");
  const base = issue.dueAt > day(today) ? issue.dueAt : day(today);
  const dueAt = new Date(base.getTime() + settings.library.loanDays * DAY);
  const [row] = await db("bookIssues").where({ id: issue.id }).update({ dueAt, renewals: issue.renewals + 1, updatedAt: db.fn.now() }).returning("*");
  req.log.info({ event: "library.renew", issueId: issue.id, renewals: row.renewals }, "Loan renewed");
  sendSuccess(res, { message: `Renewed. ${issue.book.title} is now due back ${dueAt.toISOString().slice(0, 10)}.`, data: loanOut(row) });
}));

async function remindOne(issue, settings) {
  const today = day(todayIn(settings.timezone));
  const daysLate = Math.max(0, Math.round((today - day(issue.dueAt.toISOString().slice(0, 10))) / DAY));
  const family = await parentsOf([issue.studentId]);
  await notify(family.map((u) => u.id), {
    type: "library",
    title: `Library book overdue: ${issue.book.title}`,
    body: `Due back ${issue.dueAt.toISOString().slice(0, 10)} (${daysLate} day${daysLate === 1 ? "" : "s"} late). Fine so far ${money(settings, daysLate * settings.library.finePerDay)}. Please return it to the library.`,
    link: "/library",
  });
  await db("bookIssues").where({ id: issue.id }).update({ remindedAt: new Date() });
  return family.length;
}

router.post("/issues/:id/remind", validateId, perm("library.manage"), h(async (req, res) => {
  const [issue] = await loanRows((b) => b.where("i.id", req.params.id));
  if (!issue) throw ApiError.notFound("Loan not found");
  assertSchool(req.user, issue.schoolId, "loan");
  const settings = await getSettings(issue.schoolId);
  if (issue.returnedAt || issue.dueAt.toISOString().slice(0, 10) >= todayIn(settings.timezone)) throw ApiError.badRequest("Only overdue loans need a reminder.");
  const n = await remindOne(issue, settings);
  req.log.info({ event: "library.remind", issueId: issue.id }, "Overdue reminder sent");
  sendSuccess(res, { message: n ? `Reminder sent to ${n} family account${n === 1 ? "" : "s"}.` : "No parent or student login is linked to this student, so nobody could be told in the app." });
}));

// Remind everyone overdue at a school (skipping those reminded in the last 2 days).
router.post("/remind-overdue", perm("library.manage"), validate(z.object({ school: objectId }).strict()), h(async (req, res) => {
  assertSchool(req.user, req.valid.body.school);
  const settings = await getSettings(req.valid.body.school);
  const today = day(todayIn(settings.timezone));
  const list = await loanRows((b) => b
    .where("i.schoolId", req.valid.body.school)
    .whereNull("i.returnedAt")
    .where("i.dueAt", "<", today)
    .where((w) => w.whereNull("i.remindedAt").orWhere("i.remindedAt", "<", new Date(Date.now() - 2 * DAY)))
    .orderBy("i.dueAt"));
  let sent = 0;
  for (const issue of list) if (await remindOne(issue, settings)) sent += 1;
  req.log.info({ event: "library.remind.bulk", loans: list.length, sent }, "Overdue reminders sent");
  sendSuccess(res, { message: list.length ? `Reminders sent for ${sent} of ${list.length} overdue loans.` : "Nothing to send: every overdue loan was reminded in the last 2 days.", data: { loans: list.length, sent } });
}));

// ---------- Reservations ----------
// Students reserve for themselves, parents for a child, library staff for anyone in their school.
router.post("/books/:id/reserve", validateId, validate(z.object({ student: objectId.optional() }).strict()), h(async (req, res) => {
  const book = await db("books").where({ id: req.params.id }).first();
  if (!book) throw ApiError.notFound("Book not found");
  let studentId = req.valid.body.student;
  if (req.user.role === "student") studentId = String(req.user.student);
  else if (req.user.role === "parent") {
    if (!studentId) studentId = familyIds(req.user)[0];
    if (!familyIds(req.user).includes(String(studentId))) throw ApiError.notFound("Student not found");
  } else if (!can(req.user, "library.manage")) throw new ApiError(403, "You don't have permission to do that.");
  else assertSchool(req.user, book.schoolId, "book");
  if (!studentId) throw ApiError.badRequest("Choose the student.");
  const student = await db("students").where({ id: String(studentId), status: "active" }).whereNull("deletedAt").first("id", "schoolId", "firstName");
  if (!student || String(student.schoolId) !== String(book.schoolId)) throw ApiError.notFound("Book not found");
  const settings = await getSettings(book.schoolId);
  const held = await refreshHolds(book.id, settings);
  if (book.copies - book.issued - held > 0) throw ApiError.badRequest("A copy is on the shelf now. Ask at the library desk.");
  if (await db("bookIssues").where({ studentId: student.id, bookId: book.id }).whereNull("returnedAt").first("id")) throw ApiError.conflict(`${student.firstName} already has this book.`);
  if ((await db("bookReservations").where({ studentId: student.id }).whereIn("status", ["waiting", "ready"]).count({ n: "*" }))[0].n >= 3) throw ApiError.conflict("At most 3 reservations at a time.");
  try {
    const [r] = await db("bookReservations").insert({ schoolId: book.schoolId, bookId: book.id, studentId: student.id, requestedById: req.user.id }).returning("*");
    // Compared in SQL: database timestamps are finer than JavaScript dates.
    const place = (await db("bookReservations").where({ bookId: book.id, status: "waiting" }).whereRaw("created_at <= (select created_at from book_reservations where id = ?)", [r.id]).count({ n: "*" }))[0].n;
    req.log.info({ event: "library.reserve", bookId: book.id, studentId: student.id }, "Book reserved");
    sendSuccess(res, { status: 201, message: `Reserved. ${student.firstName} is number ${place} in the queue; you'll be told when it's ready to collect.`, data: { ...toPublic(r), place } });
  } catch (err) {
    if (err.code === "23505") throw ApiError.conflict(`${student.firstName} has already reserved this book.`);
    throw err;
  }
}));

router.get("/reservations", validate(z.object({ school: objectId.optional(), status: z.enum(["waiting", "ready", "open"]).optional() }).strict(), "query"), h(async (req, res) => {
  const q = req.valid.query;
  let scope;
  if (isFamily(req.user)) scope = (b) => b.whereIn("r.studentId", familyIds(req.user));
  else if (can(req.user, "library.manage")) scope = schoolFilter(req.user, q.school, "r.schoolId");
  else throw new ApiError(403, "You don't have permission to do that.");
  const rows = await db("bookReservations as r")
    .leftJoin("books as b", "b.id", "r.bookId")
    .leftJoin("students as s", "s.id", "r.studentId")
    .where(scope)
    .modify((b) => (q.status && q.status !== "open" ? b.where("r.status", q.status) : b.whereIn("r.status", ["waiting", "ready"])))
    .orderBy([{ column: "r.status", order: "desc" }, { column: "r.createdAt" }, { column: "r.id" }])
    .limit(300)
    .select("r.*", "b.title as bTitle", "b.author as bAuthor", "s.firstName as sFirst", "s.lastName as sLast", "s.className as sClass", "s.section as sSection", "s.admissionNumber as sNumber");
  sendSuccess(res, {
    message: "Reservations",
    data: rows.map(({ bTitle, bAuthor, sFirst, sLast, sClass, sSection, sNumber, ...r }) => ({
      ...toPublic(r),
      book: bTitle ? { id: r.bookId, title: bTitle, author: bAuthor || undefined } : null,
      student: sFirst ? { id: r.studentId, name: `${sFirst} ${sLast}`, className: sClass, section: sSection || undefined, admissionNumber: sNumber } : null,
    })),
  });
}));

router.delete("/reservations/:id", validateId, h(async (req, res) => {
  const r = await db("bookReservations").where({ id: req.params.id }).first();
  const mine = r && isFamily(req.user) && familyIds(req.user).includes(String(r.studentId));
  const staff = r && can(req.user, "library.manage") && require("../services/schoolAccess").inSchool(req.user, r.schoolId);
  if (!r || (!mine && !staff)) throw ApiError.notFound("Reservation not found");
  if (!["waiting", "ready"].includes(r.status)) throw ApiError.badRequest(`This reservation is already ${r.status}.`);
  await db("bookReservations").where({ id: r.id }).update({ status: "cancelled", updatedAt: db.fn.now() });
  await refreshHolds(r.bookId, await getSettings(r.schoolId));
  sendSuccess(res, { message: "Reservation cancelled." });
}));

// ---------- Book import (CSV) ----------
const COLUMNS = ["title", "author", "isbn", "category", "publisher", "shelf", "copies"];

router.post("/books/import", perm("library.manage"), fileUpload, h(async (req, res) => {
  const school = req.body?.school;
  if (!school || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(school)) throw ApiError.badRequest("Choose the school.");
  assertSchool(req.user, school);
  if (!req.file) throw ApiError.badRequest('Choose a CSV file (form field "file").');
  const dryRun = req.query.dryRun === "true";
  let rows;
  try {
    rows = require("csv-parse/sync").parse(req.file.buffer, { columns: (h) => h.map((x) => x.trim().toLowerCase()), skip_empty_lines: true, trim: true, bom: true, relax_column_count: true });
  } catch {
    throw ApiError.badRequest("That file isn't a readable CSV.");
  }
  if (!rows.length) throw ApiError.badRequest("The file has no rows.");
  if (rows.length > 2000) throw ApiError.badRequest("Import at most 2000 books at a time.");
  if (!("title" in rows[0])) throw ApiError.badRequest(`The first row must name the columns: ${COLUMNS.join(", ")}.`);
  const errors = [];
  const good = [];
  rows.forEach((r, i) => {
    const parsed = bookBody.safeParse({ school, ...Object.fromEntries(COLUMNS.map((c) => [c, r[c] === undefined || r[c] === "" ? (c === "copies" ? 1 : undefined) : r[c]])) });
    if (parsed.success) good.push({ row: i + 2, data: parsed.data });
    else errors.push(...parsed.error.issues.map((e) => ({ row: i + 2, field: e.path.join("."), message: e.message })));
  });
  // Same ISBN (or same title and author) as a book already in the library adds copies.
  const existing = await db("books").where({ schoolId: school }).select("id", "title", "author", "isbn");
  const keyOf = (b) => (b.isbn ? `isbn:${b.isbn.replace(/-/g, "")}` : `t:${b.title.toLowerCase()}|${(b.author || "").toLowerCase()}`);
  const byKey = new Map(existing.map((b) => [keyOf(b), b]));
  const plan = good.map((g) => ({ ...g, match: byKey.get(keyOf(g.data)) }));
  const summary = { rows: rows.length, newBooks: plan.filter((p) => !p.match).length, addedCopiesTo: plan.filter((p) => p.match).length, copies: plan.reduce((a, p) => a + p.data.copies, 0), errors };
  if (errors.length) return res.status(dryRun ? 200 : 400).json({ success: !dryRun ? false : true, message: dryRun ? `${errors.length} problems to fix before importing.` : "Nothing was imported: fix the problems and upload again.", data: summary, errors });
  if (dryRun) return sendSuccess(res, { message: `Ready to import ${summary.newBooks} new books and add copies to ${summary.addedCopiesTo}.`, data: summary });
  await db.transaction(async (trx) => {
    for (const p of plan) {
      const match = byKey.get(keyOf(p.data));
      if (match) await trx("books").where({ id: match.id }).increment("copies", p.data.copies);
      else {
        const [created] = await trx("books").insert(bookColumns(p.data)).returning(["id", "title", "author", "isbn"]);
        byKey.set(keyOf(p.data), created);
      }
    }
  });
  req.log.info({ event: "library.import", school, newBooks: summary.newBooks, addedCopiesTo: summary.addedCopiesTo }, "Books imported");
  sendSuccess(res, { status: 201, message: `Imported ${summary.newBooks} new books and added copies to ${summary.addedCopiesTo}.`, data: summary });
}));

router.get("/books/import/template", perm("library.manage"), (_req, res) => {
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="library-books-template.csv"');
  res.send(`\uFEFF${COLUMNS.join(",")}\nWings of Fire,A. P. J. Abdul Kalam,978-8173711466,Biography,Universities Press,B-2,3\nMalgudi Days,R. K. Narayan,,Fiction,,A-1,2\n`);
});

// ---------- Dashboard ----------
router.get("/dashboard", perm("library.manage"), validate(z.object({ school: objectId.optional() }).strict(), "query"), h(async (req, res) => {
  const f = schoolFilter(req.user, req.valid.query.school);
  const fi = schoolFilter(req.user, req.valid.query.school, "i.schoolId");
  const settings = await getSettings(req.valid.query.school || (await db("books").where(f).first("schoolId"))?.schoolId);
  const todayIso = todayIn(settings.timezone);
  const today = day(todayIso);
  const monthStart = day(`${todayIso.slice(0, 8)}01`);
  const count = async (q) => (await q.count({ n: "*" }))[0].n;
  const issues = () => db("bookIssues").where(f);
  const [books] = await db("books").where(f).select(db.raw("count(*) as titles, coalesce(sum(copies), 0) as copies, coalesce(sum(issued), 0) as issued"));
  const [onLoan, overdue, dueToday, loansThisMonth, returnsThisMonth] = await Promise.all([
    count(issues().whereNull("returnedAt")),
    count(issues().whereNull("returnedAt").where("dueAt", "<", today)),
    count(issues().whereNull("returnedAt").where("dueAt", today)),
    count(issues().where("issuedAt", ">=", monthStart)),
    count(issues().where("returnedAt", ">=", monthStart)),
  ]);
  const [fines] = await issues().where("fine", ">", 0).select(db.raw(
    `coalesce(sum(fine) filter (where fine_status = 'due'), 0) as due,
     coalesce(sum(fine) filter (where fine_status = 'paid' and fine_settled_at >= ?), 0) as collected_this_month,
     coalesce(sum(fine) filter (where fine_status = 'waived' and fine_settled_at >= ?), 0) as waived_this_month`,
    [monthStart, monthStart]
  ));
  const popular = await db("bookIssues as i").join("books as b", "b.id", "i.bookId").where(fi).where("i.issuedAt", ">=", new Date(today.getTime() - 90 * DAY))
    .groupBy("b.id", "b.title", "b.author").select("b.id", "b.title", "b.author").count({ loans: "*" })
    .orderBy([{ column: "loans", order: "desc" }, { column: "b.title" }]).limit(5);
  const overdueList = await loanRows((b) => b.where(fi).whereNull("i.returnedAt").where("i.dueAt", "<", today).orderBy([{ column: "i.dueAt" }, { column: "i.id" }]).limit(10));
  const holds = await db("bookReservations").where(f).whereIn("status", ["waiting", "ready"]).groupBy("status").select("status").count({ n: "*" });
  sendSuccess(res, {
    message: "Library dashboard",
    data: {
      currency: settings.currency,
      locale: settings.locale,
      books: { titles: books?.titles || 0, copies: books?.copies || 0, onShelf: Math.max(0, (books?.copies || 0) - (books?.issued || 0)) },
      loans: { onLoan, overdue, dueToday, thisMonth: loansThisMonth, returnsThisMonth },
      fines: { due: fines?.due || 0, collectedThisMonth: fines?.collectedThisMonth || 0, waivedThisMonth: fines?.waivedThisMonth || 0, finePerDay: settings.library.finePerDay },
      reservations: { waiting: holds.find((x) => x.status === "waiting")?.n || 0, ready: holds.find((x) => x.status === "ready")?.n || 0 },
      popular: popular.map((p) => ({ id: p.id, title: p.title, author: p.author || undefined, loans: p.loans })),
      overdue: overdueList.map((x) => ({ ...present(x, todayIso), daysLate: Math.round((today - day(x.dueAt.toISOString().slice(0, 10))) / DAY), remindedAt: x.remindedAt || undefined })),
    },
  });
}));

module.exports = router;
module.exports.present = present;
module.exports.loanRows = loanRows;
