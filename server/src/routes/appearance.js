// The dashboard look: GET what applies to me, PUT my own choice, and (super
// admin) PUT the default look and which roles may switch.
const router = require("express").Router();
const { z } = require("zod");
const { validate } = require("../middleware/validate");
const h = require("../utils/asyncHandler");
const ApiError = require("../utils/ApiError");
const { sendSuccess } = require("../utils/response");
const svc = require("../services/appearanceService");
const { ROLES } = require("../constants/permissions");
const menu = require("../services/menuService");

// Look plus the menu: the links hidden for me and, for the super admin and
// principals, the menu rules they may change.
async function everything(user) {
  const [look, hidden, manage] = await Promise.all([svc.forUser(user), menu.hiddenFor(user), menu.manageFor(user)]);
  return { ...look, menu: { hidden, ...(manage ? { manage } : {}) } };
}

router.get("/", h(async (req, res) => {
  sendSuccess(res, { message: "Appearance", data: await everything(req.user) });
}));

// Super admin: the links hidden for everyone with a role.
router.put("/menu", validate(z.object({
  role: z.enum(ROLES),
  hidden: z.array(z.enum(menu.LINKS)).max(menu.LINKS.length),
}).strict()), h(async (req, res) => {
  if (req.user.role !== "admin") throw new ApiError(403, "Only the super admin can change this.");
  await menu.saveGlobal(req.valid.body.role, req.valid.body.hidden);
  req.log.info({ event: "menu.global", role: req.valid.body.role, hidden: req.valid.body.hidden }, "Menu changed");
  sendSuccess(res, { message: "Menu saved", data: await everything(req.user) });
}));

// Principal (their schools) or super admin (any school): the links hidden
// for that school's teachers, parents, students or librarians.
router.put("/school-menu", validate(z.object({
  school: z.string().uuid(),
  role: z.enum(menu.SCHOOL_ROLES),
  hidden: z.array(z.enum(menu.LINKS)).max(menu.LINKS.length),
}).strict()), h(async (req, res) => {
  if (!["admin", "principal"].includes(req.user.role)) throw new ApiError(403, "Only a principal or the super admin can change this.");
  const { school, role, hidden } = req.valid.body;
  const s = await menu.saveSchool(req.user, school, role, hidden);
  req.log.info({ event: "menu.school", schoolId: s.id, role, hidden }, "School menu changed");
  sendSuccess(res, { message: `Menu saved for ${s.name}`, data: await everything(req.user) });
}));

router.put("/me", validate(z.object({ theme: z.enum(svc.THEMES) }).strict()), h(async (req, res) => {
  const data = await svc.setOwnTheme(req.user, req.valid.body.theme);
  req.log.info({ event: "appearance.theme", theme: req.valid.body.theme }, "Theme chosen");
  sendSuccess(res, { message: "Look changed", data: { ...data, menu: (await everything(req.user)).menu } });
}));

router.put("/", validate(z.object({
  defaultTheme: z.enum(svc.THEMES).optional(),
  themeSwitchRoles: z.array(z.enum(svc.GRANTABLE_ROLES)).max(svc.GRANTABLE_ROLES.length).optional(),
}).strict()), h(async (req, res) => {
  if (req.user.role !== "admin") throw new ApiError(403, "Only the super admin can change this.");
  const settings = await svc.saveSettings(req.valid.body);
  req.log.info({ event: "appearance.settings", ...settings }, "Appearance settings changed");
  sendSuccess(res, { message: "Appearance settings saved", data: await everything(req.user) });
}));

module.exports = router;
