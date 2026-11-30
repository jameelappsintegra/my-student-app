// `db` is the shared knex instance: db("students").where(...), db.raw(...),
// db.transaction(...). It is usable once connectDatabase() has run.
const { getDb } = require("../config/db");

const db = new Proxy(function knexProxy() {}, {
  apply: (_t, _this, args) => getDb()(...args),
  get: (_t, prop) => {
    const real = getDb();
    const v = real[prop];
    return typeof v === "function" ? v.bind(real) : v;
  },
});

module.exports = db;
