// Shared look. Buttons and tabs use normal case (not ALL CAPS).
const base = {
  "--btn-text-case": "none",
  "--rounded-btn": "0.6rem",
  "--tab-radius": "0.5rem",
};
const light = (primary) => ({
  ...base,
  primary,
  "primary-content": "#ffffff",
  secondary: "#0ea5e9",
  accent: "#14b8a6",
  neutral: "#334155",
  "neutral-content": "#ffffff",
  "base-100": "#ffffff",
  "base-200": "#f8fafc",
  "base-300": "#e2e8f0",
  "base-content": "#1e293b",
  info: "#0284c7",
  success: "#16a34a",
  warning: "#d97706",
  error: "#dc2626",
});
// Dark variants keep each role's colour, a touch lighter for contrast.
const dark = (primary) => ({
  ...light(primary),
  neutral: "#475569",
  "base-100": "#1e293b",
  "base-200": "#0f172a",
  "base-300": "#334155",
  "base-content": "#e2e8f0",
  info: "#38bdf8",
  success: "#22c55e",
  warning: "#f59e0b",
  error: "#f87171",
});
const ROLES = {
  edupro: "#1769f5", // super admin: brand blue
  "edupro-principal": "#0f766e", // principal: teal
  "edupro-teacher": "#15803d", // teacher: green
  "edupro-parent": "#c2410c", // parent: orange
  "edupro-student": "#7c3aed", // student: violet
  "edupro-librarian": "#a16207", // librarian: amber
  "edupro-schooladmin": "#1769f5", // school admin: brand blue
};
const DARK = {
  edupro: "#6ea2ff", "edupro-principal": "#2dd4bf", "edupro-teacher": "#4ade80",
  "edupro-parent": "#fb923c", "edupro-student": "#a78bfa", "edupro-librarian": "#facc15",
  "edupro-schooladmin": "#60a5fa",
};

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx}",
    "./components/**/*.{js,ts,jsx,tsx}",
    // Status colours (attendance, fees) are defined here as class names.
    "./constants/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: "class",
  theme: { extend: {} },
  plugins: [require("daisyui")],
  daisyui: {
    // One theme per role so people can tell at a glance whose view this is,
    // each with a dark variant ("<name>-dark").
    themes: Object.entries(ROLES).flatMap(([name, c]) => [
      { [name]: light(c) },
      { [`${name}-dark`]: { ...dark(DARK[name]), "primary-content": name === "edupro-librarian" ? "#1e293b" : "#0f172a" } },
    ]),
  },
};
