// Photo gallery: albums for a whole school or one class. Staff with
// gallery.manage add photos (teachers only for their own classes);
// families see their children's school and class albums.
const router = require("express").Router();
const { z } = require("zod");
const db = require("../db");
const { validate, validateId } = require("../middleware/validate");
const { familyIds, isFamily, schoolIds } = require("../middleware/authorize");
const { photoUpload } = require("../middleware/upload");
const { objectId, optionalText } = require("../validators/common");
const { CLASS_CODES } = require("../constants");
const { storeWide, sendPhoto } = require("../services/photoService");
const { notify, parentsOf } = require("../services/notificationService");
const { can } = require("../constants/permissions");
const ApiError = require("../utils/ApiError");
const h = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");
const { toPublic } = require("../utils/serialize");

const MAX_PHOTOS = 60;
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-12-02");

// The albums this person may see (a knex where-callback).
async function visibleTo(user) {
  if (user.role === "admin") return (q) => q;
  if (isFamily(user)) {
    const kids = await db("students").whereIn("id", familyIds(user)).whereNull("deletedAt").select("schoolId", "className");
    if (!kids.length) return (q) => q.whereRaw("false");
    return (q) => q.where((w) => { for (const k of kids) w.orWhere((x) => x.where("a.schoolId", k.schoolId).where((c) => c.whereNull("a.className").orWhere("a.className", k.className))); });
  }
  const ids = schoolIds(user);
  return (q) => (ids.length ? q.whereIn("a.schoolId", ids) : q.whereRaw("false"));
}

// May this person add to / delete this album?
function canEdit(user, album) {
  if (!can(user, "gallery.manage")) return false;
  if (user.role === "admin") return true;
  if (user.role === "teacher") return Boolean(album.className) && (user.assignments || []).some((a) => String(a.school) === String(album.schoolId) && a.className === album.className);
  return schoolIds(user).includes(String(album.schoolId));
}

router.get("/", h(async (req, res) => {
  const scope = await visibleTo(req.user);
  const rows = await db("albums as a").join("schools as s", "s.id", "a.schoolId").modify(scope)
    .select("a.*", "s.name as schoolName", db.raw("(select count(*)::int from album_photos p where p.album_id = a.id) as photo_count"), db.raw("(select p.photo_id from album_photos p where p.album_id = a.id order by p.created_at limit 1) as cover_id"))
    .orderBy([{ column: "a.eventDate", order: "desc", nulls: "last" }, { column: "a.createdAt", order: "desc" }]).limit(200);
  sendSuccess(res, {
    message: "Albums",
    data: rows.map(({ schoolName, photoCount, coverId, ...a }) => ({ ...toPublic(a), eventDate: a.eventDate ? a.eventDate.toISOString().slice(0, 10) : undefined, school: { id: a.schoolId, name: schoolName }, photoCount, coverUrl: coverId ? `/api/gallery/photos/${coverId}` : null, canEdit: canEdit(req.user, a) })),
  });
}));

router.post("/", validate(z.object({
  school: objectId,
  className: z.preprocess((v) => (v === "" ? undefined : v), z.enum(CLASS_CODES).optional()),
  title: z.string().trim().min(2, "Give the album a title").max(120),
  description: optionalText(500),
  eventDate: isoDay.optional(),
}).strict()), h(async (req, res) => {
  const b = req.valid.body;
  const album = { schoolId: b.school, className: b.className || null };
  if (!canEdit(req.user, album)) throw new ApiError(403, req.user.role === "teacher" ? "Teachers make albums for their own classes." : "You don't have permission to do that.");
  const [row] = await db("albums").insert({ ...album, title: b.title, description: b.description || null, eventDate: b.eventDate || null, createdById: req.user.id }).returning("*");
  sendSuccess(res, { status: 201, message: `Album "${b.title}" created`, data: toPublic(row) });
}));

async function findAlbum(req) {
  const scope = await visibleTo(req.user);
  const a = await db("albums as a").modify(scope).where("a.id", req.params.id).first("a.*");
  if (!a) throw ApiError.notFound("Album not found");
  return a;
}

router.get("/:id", validateId, h(async (req, res) => {
  const a = await findAlbum(req);
  const photos = await db("albumPhotos").where({ albumId: a.id }).orderBy("createdAt").select("id", "photoId", "caption", "createdAt");
  sendSuccess(res, {
    message: "Album",
    data: { ...toPublic(a), eventDate: a.eventDate ? a.eventDate.toISOString().slice(0, 10) : undefined, canEdit: canEdit(req.user, a), photos: photos.map((p) => ({ id: p.id, url: `/api/gallery/photos/${p.photoId}`, caption: p.caption || undefined })) },
  });
}));

router.delete("/:id", validateId, h(async (req, res) => {
  const a = await findAlbum(req);
  if (!canEdit(req.user, a)) throw new ApiError(403, "You don't have permission to do that.");
  const photoIds = (await db("albumPhotos").where({ albumId: a.id }).select("photoId")).map((p) => p.photoId);
  await db.transaction(async (trx) => {
    await trx("albums").where({ id: a.id }).del();
    if (photoIds.length) await trx("photos").whereIn("id", photoIds).del();
  });
  sendSuccess(res, { message: "Album deleted" });
}));

// One photo per request (field "photo"); caption in the query string.
router.post("/:id/photos", validateId, validate(z.object({ caption: optionalText(200), notify: z.enum(["0", "1"]).optional() }).strict(), "query"), photoUpload, h(async (req, res) => {
  const a = await findAlbum(req);
  if (!canEdit(req.user, a)) throw new ApiError(403, "You don't have permission to do that.");
  if (!req.file) throw ApiError.badRequest("Choose a photo.");
  const { count } = await db("albumPhotos").where({ albumId: a.id }).count("* as count").first();
  if (Number(count) >= MAX_PHOTOS) throw ApiError.badRequest(`An album holds up to ${MAX_PHOTOS} photos. Start another album.`);
  const stored = await storeWide(req.file.buffer, a.id);
  const [row] = await db("albumPhotos").insert({ albumId: a.id, photoId: stored.fileId, caption: req.valid.query.caption || null, addedById: req.user.id }).returning("*");
  // Tell families once, with the first photo (or when asked).
  if (Number(count) === 0 || req.valid.query.notify === "1") {
    const q = db("students").where({ schoolId: a.schoolId, status: "active" }).whereNull("deletedAt");
    if (a.className) q.where("className", a.className);
    const kids = await q.select("id");
    await notify(await parentsOf(kids.map((k) => k.id)), { type: "general", title: `New photos: ${a.title}`, body: "New photos in the gallery.", link: `/gallery?album=${a.id}` });
  }
  sendSuccess(res, { status: 201, message: "Photo added", data: { id: row.id, url: `/api/gallery/photos/${stored.fileId}` } });
}));

router.delete("/:id/photos/:photoId", validateId, h(async (req, res) => {
  const a = await findAlbum(req);
  if (!canEdit(req.user, a)) throw new ApiError(403, "You don't have permission to do that.");
  if (!require("../repos/users").isUuid(req.params.photoId)) throw ApiError.badRequest("Invalid id");
  const p = await db("albumPhotos").where({ id: req.params.photoId, albumId: a.id }).first("id", "photoId");
  if (!p) throw ApiError.notFound("Photo not found");
  await db("photos").where({ id: p.photoId }).del();
  sendSuccess(res, { message: "Photo removed" });
}));

// The image itself, for people who can see its album.
router.get("/photos/:photoId", h(async (req, res, next) => {
  if (!require("../repos/users").isUuid(req.params.photoId)) throw ApiError.badRequest("Invalid id");
  const scope = await visibleTo(req.user);
  const ok = await db("albumPhotos as p").join("albums as a", "a.id", "p.albumId").modify(scope).where("p.photoId", req.params.photoId).first("p.id");
  if (!ok) throw ApiError.notFound("Photo not found");
  return sendPhoto(req, res, next, { fileId: req.params.photoId });
}));

module.exports = router;
