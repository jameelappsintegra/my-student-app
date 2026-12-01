// Dashboard looks ("themes") and who may switch between them.
// The super admin always may; they choose which other roles may too, and
// the look everyone else sees.
const db = require("../db");
const ApiError = require("../utils/ApiError");
const { ROLES } = require("../constants/permissions");

const THEMES = ["classic", "welcome"];
const KEY = "appearance";
const DEFAULTS = { defaultTheme: "classic", themeSwitchRoles: [] };
// Roles the super admin can let switch (the super admin always can).
const GRANTABLE_ROLES = ROLES.filter((r) => r !== "admin");

async function getSettings() {
  const row = await db("appSettings").where({ key: KEY }).first("value");
  const v = { ...DEFAULTS, ...(row?.value || {}) };
  return {
    defaultTheme: THEMES.includes(v.defaultTheme) ? v.defaultTheme : DEFAULTS.defaultTheme,
    themeSwitchRoles: (v.themeSwitchRoles || []).filter((r) => GRANTABLE_ROLES.includes(r)),
  };
}

const canSwitch = (user, settings) => user.role === "admin" || settings.themeSwitchRoles.includes(user.role);

// What this person sees and may change.
async function forUser(user) {
  const settings = await getSettings();
  const may = canSwitch(user, settings);
  const row = await db("users").where({ id: user.id }).first("uiTheme");
  const own = may && THEMES.includes(row?.uiTheme) ? row.uiTheme : null;
  return {
    theme: own || settings.defaultTheme,
    canSwitch: may,
    themes: THEMES,
    ...(user.role === "admin" ? { settings, grantableRoles: GRANTABLE_ROLES } : {}),
  };
}

async function setOwnTheme(user, theme) {
  const settings = await getSettings();
  if (!canSwitch(user, settings)) throw new ApiError(403, "Ask the super admin to let your role change the look.");
  await db("users").where({ id: user.id }).update({ uiTheme: theme, updatedAt: db.fn.now() });
  return forUser(user);
}

// Super admin only (checked by the route).
async function saveSettings(changes) {
  const next = { ...(await getSettings()), ...changes };
  await db("appSettings")
    .insert({ key: KEY, value: JSON.stringify(next) })
    .onConflict("key")
    .merge({ value: JSON.stringify(next), updatedAt: db.fn.now() });
  return getSettings();
}

module.exports = { THEMES, GRANTABLE_ROLES, getSettings, forUser, setOwnTheme, saveSettings };
