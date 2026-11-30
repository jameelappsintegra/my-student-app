// Each test file gets its own throwaway PostgreSQL database on the server
// named by TEST_DATABASE_URL (default: a local server on port 5433, see
// docs). It is migrated on start, emptied between tests and dropped at the
// end.
const crypto = require("crypto");
const knex = require("knex");
const { connectDatabase, disconnectDatabase, getDb } = require("../../src/config/db");

const BASE = process.env.TEST_DATABASE_URL || "postgres://postgres@127.0.0.1:5433/postgres";
let name;

const admin = () => knex({ client: "pg", connection: BASE, pool: { min: 0, max: 1 } });

async function startDb() {
  name = `edupro_test_${crypto.randomBytes(5).toString("hex")}`;
  const a = admin();
  await a.raw(`create database ${name}`);
  await a.destroy();
  const url = new URL(BASE);
  url.pathname = `/${name}`;
  process.env.DATABASE_URL = url.toString();
  await connectDatabase(url.toString());
}

async function clearDb() {
  const db = getDb();
  const { rows } = await db.raw("select tablename from pg_tables where schemaname = 'public' and tablename not like 'knex%'");
  if (rows.length) await db.raw(`truncate ${rows.map((r) => `"${r.tablename}"`).join(", ")} restart identity cascade`);
}

async function stopDb() {
  await disconnectDatabase();
  if (!name) return;
  const a = admin();
  await a.raw(`drop database if exists ${name} with (force)`);
  await a.destroy();
}

module.exports = { startDb, clearDb, stopDb };
