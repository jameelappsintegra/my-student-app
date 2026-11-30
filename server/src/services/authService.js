const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const db = require("../db");
const users = require("../repos/users");
const { sessionHours, isTest } = require("../config/env");

// Cheaper hashing in tests only; 12 rounds (~250 ms) everywhere else.
const BCRYPT_ROUNDS = isTest ? 4 : 12;
// Compared against when the username does not exist, so the response time
// does not reveal which usernames are valid.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", BCRYPT_ROUNDS);

const hashToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");

async function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

function validatePasswordStrength(password) {
  if (typeof password !== "string" || password.length < 12) {
    return "Password must be at least 12 characters";
  }
  if (password.length > 128) return "Password must be at most 128 characters";
  return null;
}

// Returns { user, token, expiresAt } or { error } with a generic message.
async function login({ username, password }, { ip, userAgent }) {
  const user = await users.findByUsername(username, { withSecrets: true });
  const ok = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);

  if (!user || !user.active) return { error: "invalid" };
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    return { error: "locked", user };
  }
  if (!ok) {
    let failed = user.failedLogins + 1;
    let lockedUntil = user.lockedUntil || null;
    if (failed >= users.MAX_FAILED_LOGINS) {
      lockedUntil = new Date(Date.now() + users.LOCK_MINUTES * 60 * 1000);
      failed = 0;
    }
    await db("users").where({ id: user.id }).update({ failedLogins: failed, lockedUntil, updatedAt: db.fn.now() });
    return { error: lockedUntil && lockedUntil > new Date() ? "locked" : "invalid", user };
  }

  const lastLoginAt = new Date();
  await db("users").where({ id: user.id }).update({ failedLogins: 0, lockedUntil: null, lastLoginAt, updatedAt: db.fn.now() });

  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + sessionHours * 3600 * 1000);
  await db("sessions").insert({
    tokenHash: hashToken(token),
    userId: user.id,
    expiresAt,
    ip,
    userAgent: userAgent?.slice(0, 300),
  });
  const fresh = await users.findById(user.id);
  return { user: fresh, token, expiresAt };
}

async function findSession(token) {
  if (!token || typeof token !== "string" || token.length > 100) return null;
  const session = await db("sessions").where({ tokenHash: hashToken(token) }).where("expiresAt", ">", new Date()).first();
  if (!session) return null;
  const user = await users.findById(session.userId);
  if (!user || !user.active) return null;
  return { ...session, _id: session.id, user };
}

async function logout(token) {
  if (token) await db("sessions").where({ tokenHash: hashToken(token) }).del();
}

module.exports = {
  hashPassword,
  validatePasswordStrength,
  login,
  findSession,
  logout,
  hashToken,
};
