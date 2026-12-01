// The dashboard look: GET what applies to me, PUT my own choice, and (super
// admin) PUT the default look and which roles may switch.
const router = require("express").Router();
const { z } = require("zod");
const { validate } = require("../middleware/validate");
const h = require("../utils/asyncHandler");
const ApiError = require("../utils/ApiError");
const { sendSuccess } = require("../utils/response");
const svc = require("../services/appearanceService");

router.get("/", h(async (req, res) => {
  sendSuccess(res, { message: "Appearance", data: await svc.forUser(req.user) });
}));

router.put("/me", validate(z.object({ theme: z.enum(svc.THEMES) }).strict()), h(async (req, res) => {
  const data = await svc.setOwnTheme(req.user, req.valid.body.theme);
  req.log.info({ event: "appearance.theme", theme: req.valid.body.theme }, "Theme chosen");
  sendSuccess(res, { message: "Look changed", data });
}));

router.put("/", validate(z.object({
  defaultTheme: z.enum(svc.THEMES).optional(),
  themeSwitchRoles: z.array(z.enum(svc.GRANTABLE_ROLES)).max(svc.GRANTABLE_ROLES.length).optional(),
}).strict()), h(async (req, res) => {
  if (req.user.role !== "admin") throw new ApiError(403, "Only the super admin can change this.");
  const settings = await svc.saveSettings(req.valid.body);
  req.log.info({ event: "appearance.settings", ...settings }, "Appearance settings changed");
  sendSuccess(res, { message: "Appearance settings saved", data: await svc.forUser(req.user) });
}));

module.exports = router;
