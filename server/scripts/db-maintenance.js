// Run after each deploy (the start script does): `npm run db:maintain`.
// - Applies any pending schema migrations.
// - Removes what has expired: sessions past their end, notifications older
//   than 180 days and audit entries older than 12 months.
const { getDatabaseUrl } = require("../src/config/env");
const logger = require("../src/config/logger");
const { connectDatabase, disconnectDatabase, getDb } = require("../src/config/db");

const DAY = 86400000;

(async () => {
  await connectDatabase(getDatabaseUrl()); // migrates
  const db = getDb();
  const sessions = await db("sessions").where("expiresAt", "<", new Date()).del();
  const notifications = await db("notifications").where("createdAt", "<", new Date(Date.now() - 180 * DAY)).del();
  const audit = await db("auditLogs").where("at", "<", new Date(Date.now() - 365 * DAY)).del();
  logger.info({ sessions, notifications, audit }, "Expired records removed");
  await disconnectDatabase();
})().catch(async (err) => {
  logger.fatal({ err }, "Maintenance failed");
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});
