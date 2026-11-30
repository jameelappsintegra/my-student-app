const router = require("express").Router();
const c = require("../controllers/admissionController");
const v = require("../validators/admission");
const { validate, validateId } = require("../middleware/validate");
const { requirePermission: perm } = require("../middleware/authorize");
const { can } = require("../constants/permissions");
const ApiError = require("../utils/ApiError");
const h = require("../utils/asyncHandler");

// Admins manage applications; principals can read their own schools'.
const view = (req, _res, next) =>
  can(req.user, "admissions.manage") || can(req.user, "admissions.view")
    ? next()
    : next(new ApiError(403, "You don't have permission to do that."));
const manage = perm("admissions.manage");

router.get("/", view, validate(v.listAdmissions, "query"), h(c.list));
router.post("/", manage, validate(v.createAdmission), h(c.create));
router.get("/:id", view, validateId, h(c.get));
router.patch(
  "/:id/status",
  manage,
  validateId,
  validate(v.updateStatus),
  h(c.updateStatus)
);
router.post("/:id/enroll", manage, validateId, validate(v.enroll), h(c.enroll));

module.exports = router;
