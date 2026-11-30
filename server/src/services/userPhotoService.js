const db = require("../db");
const users = require("../repos/users");
const ApiError = require("../utils/ApiError");
const photos = require("./photoService");

async function setUserPhoto(userId, buffer) {
  const row = await db("users").where({ id: userId }).first("id", "photoId");
  if (!row) throw ApiError.notFound("User not found");
  const { fileId } = await photos.store(buffer, row.id, photos.USER_BUCKET);
  await db("users").where({ id: row.id }).update({ photoId: fileId, photoUpdatedAt: new Date(), updatedAt: db.fn.now() });
  await photos.remove(row.photoId);
  return users.findById(row.id);
}

async function removeUserPhoto(userId) {
  const row = await db("users").where({ id: userId }).first("id", "photoId");
  if (!row) throw ApiError.notFound("User not found");
  await db("users").where({ id: row.id }).update({ photoId: null, photoUpdatedAt: null, updatedAt: db.fn.now() });
  await photos.remove(row.photoId);
  return users.findById(row.id);
}

// Staff photos (admins, teachers) are visible to everyone signed in, so
// parents can recognise teachers. A parent's photo is visible only to that
// parent and to admins.
async function viewablePhoto(viewer, targetId) {
  if (!users.isUuid(targetId)) throw ApiError.notFound("No photo");
  const target = await db("users").where({ id: targetId }).first("id", "role", "photoId");
  if (!target?.photoId) throw ApiError.notFound("No photo");
  const self = String(viewer.id) === String(target.id);
  if (!self && viewer.role !== "admin" && ["parent", "student"].includes(target.role)) throw ApiError.notFound("No photo");
  return { fileId: target.photoId };
}

module.exports = { setUserPhoto, removeUserPhoto, viewablePhoto };
