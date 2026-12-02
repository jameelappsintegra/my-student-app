const sharp = require("sharp");
const db = require("../db");
const ApiError = require("../utils/ApiError");

// Photos are rows in the `photos` table (kind "student" or "user").
const BUCKET = "student";
const USER_BUCKET = "user";
const ALLOWED = new Set(["jpeg", "png", "webp", "heif", "avif"]);
const OUTPUT_SIZE = 512;

// Decodes the upload (rejecting anything that is not a real image),
// crops it to a square, and re-encodes it as JPEG. Re-encoding drops EXIF
// metadata such as GPS location and neutralises crafted files.
async function normalise(buffer) {
  let meta;
  try {
    meta = await sharp(buffer, { limitInputPixels: 40e6 }).metadata();
  } catch {
    throw ApiError.badRequest("That file is not a supported image. Use a JPEG, PNG or WebP photo.");
  }
  if (!ALLOWED.has(meta.format)) {
    throw ApiError.badRequest("That file is not a supported image. Use a JPEG, PNG or WebP photo.");
  }
  return sharp(buffer, { limitInputPixels: 40e6 })
    .rotate() // honour camera orientation before metadata is dropped
    .resize(OUTPUT_SIZE, OUTPUT_SIZE, { fit: "cover", position: "attention" })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}

async function store(buffer, ownerId, kind = BUCKET, trx = db) {
  const jpeg = await normalise(buffer);
  const [row] = await trx("photos").insert({ kind, ownerId, data: jpeg, contentType: "image/jpeg" }).returning("id");
  return { fileId: row.id, size: jpeg.length };
}

// Gallery photos keep their shape: at most 1600 px on the long side,
// re-encoded (metadata such as GPS location dropped).
async function storeWide(buffer, ownerId, kind = "gallery", trx = db) {
  await normalise(buffer); // same checks as profile photos
  const jpeg = await sharp(buffer, { limitInputPixels: 40e6 }).rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 78, mozjpeg: true }).toBuffer();
  const [row] = await trx("photos").insert({ kind, ownerId, data: jpeg, contentType: "image/jpeg" }).returning("id");
  return { fileId: row.id, size: jpeg.length };
}

async function remove(fileId, _kind, trx = db) {
  if (!fileId) return;
  await trx("photos").where({ id: fileId }).del();
}

// Sends a stored JPEG with private caching and ETag support.
async function sendPhoto(req, res, next, photo) {
  const etag = `"${photo.fileId}"`;
  res.set({ "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=86400", ETag: etag });
  if (req.get("if-none-match") === etag) return res.status(304).end();
  try {
    const row = await db("photos").where({ id: photo.fileId }).first("data", "contentType");
    if (!row) return res.status(404).json({ success: false, message: "No photo" });
    return res.type(row.contentType).send(row.data);
  } catch (err) {
    return next(err);
  }
}

module.exports = { store, storeWide, remove, sendPhoto, normalise, BUCKET, USER_BUCKET };
