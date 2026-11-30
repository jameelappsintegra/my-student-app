const { Counter } = require("../domain");

// GVPS-2026-00001: school code, academic start year, sequence per school+year.
async function nextAdmissionNumber(school, academicYear, trx) {
  const year = academicYear.slice(0, 4);
  const seq = await Counter.next(`admission:${school.code}:${year}`, trx);
  return `${school.code}-${year}-${String(seq).padStart(5, "0")}`;
}

module.exports = { nextAdmissionNumber };
