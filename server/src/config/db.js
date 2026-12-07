// PostgreSQL connection (knex + node-postgres).
//
// Code uses camelCase names; tables and columns are snake_case. knex maps
// between them, so `db("students").where({ schoolId })` queries
// `students.school_id` and rows come back as { schoolId, ... }. Raw SQL
// (db.raw) is written with the snake_case names.
const knex = require("knex");
const { types } = require("pg");
const logger = require("./logger");

// Counts (bigint) and money (numeric) come back as JS numbers.
types.setTypeParser(20, (v) => (v === null ? null : Number(v)));
types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));

const toSnake = (s) => s.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const toCamel = (s) => s.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());

function camelRow(row) {
  if (!row || typeof row !== "object" || Array.isArray(row) || row instanceof Date || Buffer.isBuffer(row)) return row;
  const out = {};
  for (const [k, v] of Object.entries(row)) out[toCamel(k)] = v;
  return out;
}

function postProcessResponse(result) {
  if (Array.isArray(result)) return result.map(camelRow);
  // db.raw() returns the pg result object; map its rows.
  if (result && Array.isArray(result.rows)) return { ...result, rows: result.rows.map(camelRow) };
  return camelRow(result);
}

let db = null;

function makeClient(connectionString) {
  // Hosted Postgres (Neon, Render, Supabase) needs TLS. `sslmode=disable`
  // in the URL, or a localhost URL, turns it off.
  const local = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(connectionString) || /[?&]host=\//.test(connectionString);
  const noSsl = /[?&]sslmode=disable/.test(connectionString) || local;
  return knex({
    client: "pg",
    connection: { connectionString, ssl: noSsl ? false : { rejectUnauthorized: true } },
    // Serverless (Vercel) runs many small instances: keep each one's pool small.
    pool: { min: 0, max: process.env.VERCEL === "1" ? 3 : 10, idleTimeoutMillis: 30000 },
    acquireConnectionTimeout: 15000,
    wrapIdentifier: (value, orig) => orig(value === "*" ? value : toSnake(value)),
    postProcessResponse,
  });
}

async function connectDatabase(connectionString, { migrate = true } = {}) {
  if (db) return db;
  db = makeClient(connectionString);
  await db.raw("select 1");
  if (migrate) {
    const [, applied] = await db.migrate.latest({ directory: require("path").join(__dirname, "../db/migrations"), loadExtensions: [".js"] });
    if (applied.length) logger.info({ applied }, "Database migrations applied");
  }
  return db;
}

async function disconnectDatabase() {
  if (!db) return;
  const d = db;
  db = null;
  await d.destroy();
}

async function pingDatabase() {
  if (!db) return false;
  try {
    await db.raw("select 1");
    return true;
  } catch {
    return false;
  }
}

// The shared knex instance. Throws if called before connectDatabase().
function getDb() {
  if (!db) throw new Error("Database not connected");
  return db;
}

module.exports = { connectDatabase, disconnectDatabase, pingDatabase, getDb, toSnake, toCamel, camelRow };
