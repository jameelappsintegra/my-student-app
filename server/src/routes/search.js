const router = require("express").Router();
const db = require("../db");
const { studentPublic } = require("../domain");
const { searchFilter } = require("../utils/query");
const { validate } = require("../middleware/validate");
const v = require("../validators/records");
const h = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");
const { studentScope } = require("../middleware/authorize");

// Global search box: quick name / admission-number matches across schools.
router.get("/", validate(v.search, "query"), h(async (req, res) => {
  const { q, limit } = req.valid.query;
  const items = await db("students as s")
    .leftJoin("schools as sc", "sc.id", "s.schoolId")
    .whereNull("s.deletedAt")
    .where(searchFilter(q, "admission_number", "s"))
    .where(studentScope(req.user, "s"))
    .orderBy([{ column: "s.lastName" }, { column: "s.firstName" }, { column: "s.id" }])
    .limit(limit)
    .select("s.id", "s.admissionNumber", "s.firstName", "s.middleName", "s.lastName", "s.className", "s.section", "s.schoolId", "s.status", "s.photoId", "s.photoUpdatedAt", "sc.name as schoolName", "sc.code as schoolCode");
  sendSuccess(res, { message: "Search results", data: items.map(({ schoolName, schoolCode, ...s }) => studentPublic(s, { id: s.schoolId, name: schoolName, code: schoolCode })) });
}));

module.exports = router;
