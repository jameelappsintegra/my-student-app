// Vercel entry point: the whole Express API as one serverless function.
// server/vercel.json sends every path here. Migrations run in the build
// step (scripts/vercel-build.js), not on each cold start.
const { getDatabaseUrl } = require("../src/config/env");
const { connectDatabase } = require("../src/config/db");
const { createApp } = require("../src/app");

const app = createApp();
let ready = null;

module.exports = async (req, res) => {
  // The liveness check must not depend on the database.
  if (!req.url.startsWith("/api/health")) {
    ready ??= connectDatabase(getDatabaseUrl(), { migrate: false }).catch((err) => {
      ready = null; // try again on the next request
      throw err;
    });
    try {
      await ready;
    } catch (err) {
      console.error("Database connection failed:", err.message);
      res.statusCode = 503;
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify({ success: false, message: "The database is unavailable. Try again shortly." }));
    }
  }
  return app(req, res);
};
