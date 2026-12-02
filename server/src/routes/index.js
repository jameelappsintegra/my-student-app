const express = require("express");
const { CLASSES } = require("../constants");
const { summary } = require("../controllers/dashboardController");
const h = require("../utils/asyncHandler");
const { requireAuth } = require("../middleware/auth");
const { requirePermission: perm } = require("../middleware/authorize");

function apiRouter(options = {}) {
  const router = express.Router();
  // Public routes.
  router.use(require("./health"));
  router.use("/auth", require("./auth")(options));
  router.use(require("./certificates").verifyRouter);

  router.get("/meta/classes", (_req, res) => {
    res.json({ success: true, message: "Classes", data: CLASSES });
  });

  // Everything below requires a signed-in user.
  router.use(requireAuth);
  router.use("/me", require("./me"));
  router.use("/appearance", require("./appearance"));
  router.get("/dashboard", perm("dashboard.view"), h(summary));
  router.use("/admissions", require("./admissions"));
  router.use("/students", require("./students"));
router.use("/schools", require("./schools"));
router.use("/search", perm("students.search"), require("./search"));
router.use("/attendance", perm("attendance.mark"), require("./attendance"));
router.use("/reports", perm("reports.view"), require("./reports"));
// Profile photos are viewable by any signed-in user (with limits, see
// userPhotoService); everything else under /users is admin-only.
router.get("/users/:id/photo", h(async (req, res, next) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.params.id)) return res.status(400).json({ success: false, message: "Invalid id" });
  const photo = await require("../services/userPhotoService").viewablePhoto(req.user, req.params.id);
  return require("../services/photoService").sendPhoto(req, res, next, photo, "userPhotos");
}));
router.use("/users", perm("users.manage"), require("./users"));
router.use("/shares", require("./shares"));
router.use("/notifications", require("./notifications"));
router.use("/announcements", require("./announcements"));
router.use("/homework", require("./homework"));
router.use("/timetable", require("./timetable"));
router.use("/leave", require("./leave"));
router.use("/results", require("./results"));
router.use("/audit", perm("audit.view"), require("./audit"));
router.use("/promotion", perm("students.promote"), require("./promotion"));
router.use("/identity", require("./identity"));
router.use("/transport", require("./transport"));
router.use("/insights", perm("reports.view"), require("./insights"));
router.use("/library", require("./library"));
router.use("/certificates", require("./certificates"));
router.use("/exams", require("./exams"));
router.use("/messages", require("./messages"));
router.use("/meetings", require("./meetings"));
router.use("/front-office", perm("frontoffice.manage"), require("./frontOffice"));
router.use("/staff", require("./staff"));
router.use("/gallery", require("./gallery"));
router.use("/enquiries", perm("enquiries.manage"), require("./enquiries"));
router.use("/lessons", perm("lessons.plan"), require("./lessons"));

  return router;
}

module.exports = apiRouter;
