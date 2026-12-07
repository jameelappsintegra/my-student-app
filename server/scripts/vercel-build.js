// Vercel build step for the API project (see docs/DEPLOYMENT.md, "Vercel").
// Runs with the project's environment variables, before the new deployment
// takes traffic:
// 1. schema migrations and clean-up of expired records (db-maintenance.js)
// 2. creates or resets the admin login when ADMIN_PASSWORD is set
// 3. loads sample data when SEED_DEMO_DATA=true (skipped once loaded)
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
// Vercel wants an output directory even though the API is only a function.
fs.mkdirSync(path.join(root, "public"), { recursive: true });

const run = (script, args = [], env = {}) =>
  execFileSync(process.execPath, [path.join(__dirname, script), ...args], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, ...env },
  });

if (!process.env.DATABASE_URL) {
  const message = "DATABASE_URL is not set for this environment. Add it in the Vercel project settings (Settings → Environment Variables) and redeploy.";
  // Preview deployments may run without a database; production must not.
  if (process.env.VERCEL_ENV === "production") {
    console.error(message);
    process.exit(1);
  }
  console.warn(`${message} Skipping database steps.`);
  process.exit(0);
}

run("db-maintenance.js");

if (process.env.ADMIN_PASSWORD) {
  run("create-admin.js", [process.env.ADMIN_USERNAME || "admin", "Super Admin"], {
    EDUPRO_ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
  });
}

if (process.env.SEED_DEMO_DATA === "true") {
  try {
    run("seed.js", ["--force", "--if-incomplete"]);
    console.log("Sample data loaded.");
  } catch {
    console.log("Sample data already present (or loading failed); skipping.");
  }
}
