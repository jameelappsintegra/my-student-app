// Creates an admin, or resets an existing admin's password.
//   EDUPRO_ADMIN_PASSWORD='…' npm run create-admin -- <username> ["Full Name"]
// The password is read from the environment so it never appears in shell
// history or the process list.
const { getDatabaseUrl } = require("../src/config/env");
const { connectDatabase, disconnectDatabase } = require("../src/config/db");
const { getDb } = require("../src/config/db");
const { hashPassword, validatePasswordStrength } = require("../src/services/authService");

(async () => {
  const [username, name] = process.argv.slice(2);
  const password = process.env.EDUPRO_ADMIN_PASSWORD;
  if (!username) throw new Error("Usage: npm run create-admin -- <username> [\"Full Name\"]");
  const weak = validatePasswordStrength(password);
  if (weak) throw new Error(`EDUPRO_ADMIN_PASSWORD: ${weak}`);

  await connectDatabase(getDatabaseUrl());
  const db = getDb();
  const passwordHash = await hashPassword(password);
  const existing = await db("users").where({ username: username.toLowerCase() }).first("id", "username");
  if (existing) {
    await db("users").where({ id: existing.id }).update({ passwordHash, active: true, failedLogins: 0, lockedUntil: null, ...(name ? { name } : {}), updatedAt: db.fn.now() });
    // A password reset signs out every existing session.
    await db("sessions").where({ userId: existing.id }).del();
    console.log(`Password reset for ${existing.username}; existing sessions revoked.`);
  } else {
    await db("users").insert({ username: username.toLowerCase(), name, passwordHash, role: "admin" });
    console.log(`Admin ${username.toLowerCase()} created.`);
  }
  await disconnectDatabase();
})().catch(async (err) => {
  console.error(err.message);
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});
