# Deploying EduPro

> EduPro requires sign-in and checks every request against the person's role (super admin, school admin, principal, teacher, librarian, parent, student). See the Roles section in the README.

## 1. Components

| Component | Runs as | Needs |
| --- | --- | --- |
| API (`server/`) | `node src/server.js` (Node 18+), stateless, can run several instances | PostgreSQL, env vars below |
| Web (`client/`) | `next build` then `next start` (or any Node host / Vercel) | `NEXT_PUBLIC_API_URL` at **build** time |
| Database | PostgreSQL 14+: hosted (Neon, Render, Supabase, AWS RDS, Cloud SQL) or self-managed | The schema is created and upgraded on start-up by the migrations in `server/src/db/migrations` |

## 2. Configuration

API (validated at start-up; an invalid value stops the process with a clear message):

| Variable | Required | Default | Notes |
| --- | --- | --- | --- |
| `NODE_ENV` | yes in prod | `development` | `production` gives JSON logs |
| `DATABASE_URL` | yes | – | `postgres://user:password@host/db`. TLS is used for any non-local host (add `?sslmode=disable` only for a private network without TLS). The user needs to create tables in its own database (for migrations) and read/write them; no superuser rights. |
| `PORT` | no | `5000` | |
| `CORS_ORIGIN` | yes in prod | `http://localhost:3000` | Exact web origin(s), comma-separated. No wildcards. |
| `TRUST_PROXY` | behind a proxy | `0` | Number of proxies, so rate limiting sees real client IPs |
| `LOG_LEVEL` | no | `info` in prod | |
| `RATE_LIMIT_MAX` | no | `300` | Per IP per 15 minutes. With several instances, each counts separately (in-memory store). |
| `SHUTDOWN_TIMEOUT_MS` | no | `10000` | Keep below your orchestrator's kill grace period |
| `SESSION_HOURS` | no | `8` | Session lifetime |
| `COOKIE_SECURE` | no | `true` in production | Leave on. Turn off only for plain-HTTP previews. |
| `LOGIN_RATE_LIMIT_MAX` | no | `10` | Failed sign-ins per IP per 15 minutes |

Web: `API_INTERNAL_URL=http://<api-host>:5000` is the address the Next.js server proxies `/api/*` to. It is read at **build** time, so rebuild when it changes. Browsers only ever talk to the web origin, which keeps the session cookie first-party, so the API does not need to be public. Never put secrets in `NEXT_PUBLIC_*`.

Keep secrets in your platform's secret store, not in files in the repo. `.env` files are git-ignored.

## 3. Release steps

```bash
# API
cd server && npm ci --omit=dev
npm run db:maintain          # sync indexes, backfill search tokens; safe to re-run
EDUPRO_ADMIN_PASSWORD='…' npm run create-admin -- admin "School Admin"   # first deploy only
NODE_ENV=production node src/server.js

# Web
cd client && npm ci && API_INTERNAL_URL=http://<api-host>:5000 npm run build && npm start
```

Run `db:maintain` once per release, before starting new API instances. It builds the unique indexes that enforce duplicate and roll-number rules.

## 4. Behind a load balancer / orchestrator

- **Liveness probe:** `GET /api/health`. It does not touch the database, so a database blip won't restart healthy pods.
- **Readiness probe:** `GET /api/ready`. It returns 503 while the database is unreachable, so traffic is routed away.
- **Shutdown:** on `SIGTERM` the API stops accepting connections, finishes in-flight requests, closes the database pool, and exits 0. It force-exits after `SHUTDOWN_TIMEOUT_MS`.
- **Timeouts:** keep-alive is 65 s, which suits load balancers with a 60 s idle timeout.
- **TLS:** terminate HTTPS at the proxy and set `TRUST_PROXY`. Serve the web app and API over HTTPS only.

## 5. Logging and monitoring

- Production logs are one JSON object per line on stdout (pino): `level`, `time`, `service`, `req.id`, `req.method`, `req.url`, `res.statusCode`, `responseTime`.
  - `Authorization` and cookie headers are redacted.
  - Request bodies are never logged, because they contain children's personal data.
- Ship stdout to your log platform (CloudWatch, Datadog, Loki and so on) and alert on:
  - `level >= 50` (errors)
  - a rising 5xx rate
  - `/api/ready` returning 503
  - database connection errors (`ECONNREFUSED`, `Connection terminated`)
- `X-Request-Id` is returned to clients and appears in every log line for that request.

## 6. Backups and recovery

- **Hosted:** turn on the provider's point-in-time restore (Neon keeps history for a limited window on the free plan; paid plans keep more). Keep daily backups for at least 30 days and monthly ones for at least 12 months, or whatever your school's records policy requires.
- **Any PostgreSQL:** run `pg_dump "$DATABASE_URL" --format=custom --file=edupro-$(date +%F).dump` nightly. Encrypt the dumps, copy them off-site, and keep the same retention. Restore with `pg_restore --dbname=<empty database> edupro-YYYY-MM-DD.dump`.
- **Test restores** at least once a term: restore into a separate database, run `npm run db:maintain` against it, and spot-check records.
- Soft-deleted students are still in the database (`deletedAt` set). A restore is only needed for real data loss.
- Photos are in the `photos` table, so `pg_dump` and provider backups include them.
- Never run `npm run seed` against a live school database. It refuses when `NODE_ENV=production` unless `--force` is given, and `--reset` deletes all schools, students, records and photos.
- Write down who may trigger a restore, and how fast you need to recover (RPO/RTO).

## 7. File storage

**Student and staff photos** are stored in the same PostgreSQL database (the `photos` table). That means backups and restores cover them automatically.
- Each upload is checked by decoding it, so a renamed file is rejected.
- Uploads are limited to 5 MB and re-encoded to a 512 px JPEG, which also removes metadata such as GPS location.
- Photos are served only to signed-in users, with `Cache-Control: private`.
- Allow roughly 50 KB per student.

**Other documents** (birth certificates, transfer certificates) aren't supported yet. When they are added they should:

- Store files in private object storage (S3, GCS or Azure Blob) with encryption at rest and public access blocked. Do not store them on the API's local disk (instances are stateless) or in a public bucket.
- Keep only metadata in PostgreSQL: owner record, type, size, checksum, storage key and uploader.
- Validate size (for example ≤ 5 MB) and type by content sniffing, not by file extension. Allow only PDF, JPEG and PNG. Strip image metadata. Generate thumbnails server-side and serve resized images instead of the originals.
- Serve downloads through short-lived signed URLs, after a permission check.
- Optionally scan uploads for malware before marking them available.

## 8. Security checklist before go-live

- [ ] The old MongoDB Atlas user whose password was exposed in early commits has been deleted (see docs/AUDIT.md §2); EduPro no longer uses MongoDB
- [ ] The PostgreSQL connection string is stored only as a secret in the host (never committed)
- [ ] The database user has least privilege (its own database only, not a superuser)
- [ ] `CORS_ORIGIN` is the exact production web origin
- [ ] HTTPS everywhere; `TRUST_PROXY` set correctly
- [ ] Admin accounts created with strong, unique passwords (12+ characters), only for staff who need full access
- [ ] `COOKIE_SECURE` is on (the default in production)
- [ ] Backups enabled and a restore tested
- [ ] Log shipping and alerts configured

## 9. Vercel

EduPro runs on Vercel as **two projects from the same repository**: the API (`server/`) as one serverless function, and the web app (`client/`), which proxies `/api/*` to it. Browsers only talk to the web app, so the sign-in cookie stays first-party.

**1. Database.** Create a PostgreSQL database, for example Neon from the Vercel Marketplace (Storage → Neon). Use the **pooled** connection string (the host contains `-pooler`): serverless functions open many short-lived connections.

**2. API project.** In Vercel: Add New → Project → import this repository.
- Root Directory: `server`. Leave the framework as "Other". `server/vercel.json` sets the install and build commands.
- Environment variables:

  | Variable | Value |
  | --- | --- |
  | `DATABASE_URL` | the pooled connection string (Production only, or a separate Neon branch for Preview) |
  | `NODE_ENV` | `production` |
  | `ADMIN_PASSWORD` | 12+ characters. Creates or resets the `admin` login on each deploy; remove it after the first deploy if you prefer |
  | `TRUST_PROXY` | `1` |
  | `CORS_ORIGIN` | the web app's address, for example `https://edupro-web.vercel.app` |
  | `SEED_DEMO_DATA` | optional, `true` loads the sample schools on the first deploy (not for a real school) |
  | `SEED_USER_PASSWORD` | optional, with `SEED_DEMO_DATA`: password for the demo accounts |

- Deploy, then open `https://<api-project>.vercel.app/api/health`. It should answer `"success":true`.

The build step (`server/scripts/vercel-build.js`) runs the migrations and clean-up (`db-maintenance.js`), creates the admin, and loads sample data if asked, before the new version takes traffic.

**3. Web project.** Add New → Project → import the same repository again.
- Root Directory: `client`. Framework: Next.js (detected).
- Environment variable `API_INTERNAL_URL` = `https://<api-project>.vercel.app` (no trailing slash). It is read at build time, so redeploy the web project after changing it.
- Deploy and sign in as `admin`.

**Notes**
- Keep the API project's production address public (Vercel's default "Standard Protection" only protects preview URLs). If the API requires Vercel sign-in, the web app's proxy calls fail with 401.
- On Vercel every request reaches the API from Vercel's proxy, so the API can't see each person's IP. It detects Vercel (`VERCEL=1`) and then limits failed sign-ins per username instead of per IP, and leaves the general per-IP limit to Vercel's firewall.
- Vercel limits request bodies to 4.5 MB. Profile photos are cropped and shrunk in the browser first, so they are well under it, but a gallery photo between 4.5 and 5 MB is rejected on Vercel (the Docker deployment accepts up to 5 MB).
- Expired sessions and old notifications are cleaned up on each API deploy. If you deploy rarely, redeploy the API now and then or run `npm run db:maintain` from your computer.
