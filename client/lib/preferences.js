// Per-device preferences: appearance (system / light / dark), language and
// whether the desktop side menu is open or collapsed.
// Stored in localStorage; every read and write is guarded because storage
// can be unavailable (private windows, blocked site data).
import { useEffect, useState } from "react";

const KEYS = { mode: "edupro.mode", lang: "edupro.lang", sidebar: "edupro.sidebar" };
const DEFAULTS = { mode: "system", lang: "en", sidebar: "open" };
const listeners = new Set();

export function getPref(name) {
  try {
    return window.localStorage.getItem(KEYS[name]) || DEFAULTS[name];
  } catch {
    return DEFAULTS[name];
  }
}

export function setPref(name, value) {
  try {
    window.localStorage.setItem(KEYS[name], value);
  } catch {
    // Not saved; still applies until the page is closed.
  }
  current[name] = value;
  listeners.forEach((fn) => fn({ ...current }));
}

const current = { ...DEFAULTS };
if (typeof window !== "undefined") {
  current.mode = getPref("mode");
  current.lang = getPref("lang");
  current.sidebar = getPref("sidebar");
}

export function systemDark() {
  try {
    return Boolean(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
  } catch {
    return false;
  }
}

export const isDark = (mode = current.mode) => mode === "dark" || (mode === "system" && systemDark());

// The first render uses the defaults, exactly as the server rendered the
// page; the saved choices apply right after (no hydration mismatch).
export function usePrefs() {
  const [prefs, setPrefs] = useState(DEFAULTS);
  useEffect(() => {
    const fn = (p) => setPrefs(p);
    fn({ ...current });
    listeners.add(fn);
    // The phone switching between light and dark while the app is open.
    let mq;
    try {
      mq = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)");
      mq?.addEventListener?.("change", () => fn({ ...current }));
    } catch {
      mq = null;
    }
    return () => listeners.delete(fn);
  }, []);
  return prefs;
}

// Printable documents (certificates, receipts, report cards) are always
// shown on white, whatever the appearance setting.
export function useForceLight() {
  useEffect(() => {
    const html = document.documentElement;
    const theme = html.getAttribute("data-theme") || "";
    const wasDark = html.classList.contains("dark");
    html.classList.remove("dark");
    if (theme.endsWith("-dark")) html.setAttribute("data-theme", theme.slice(0, -5));
    return () => {
      if (wasDark) html.classList.add("dark");
      if (theme) html.setAttribute("data-theme", theme);
    };
  }, []);
}
