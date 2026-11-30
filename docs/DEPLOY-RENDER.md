# Put EduPro online (free, about 10 minutes)

You get a permanent link like `https://edupro-xxxx.onrender.com`. Everything runs from this repository's `Dockerfile` and `render.yaml`.

## 1. Free database (Neon PostgreSQL)

1. Sign up at https://neon.tech (GitHub sign-in works) and create a **project**. Pick the region closest to where Render runs your app. For India, choose Singapore for both.
2. On the project dashboard, click **Connect** and copy the connection string. It looks like:
   `postgresql://neondb_owner:YOUR-PASSWORD@ep-cool-name-123456.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`
3. Keep it private: anyone with this string can read and change the data.

The free plan's database goes to sleep when nobody uses it and wakes on the next request, so the first page after a quiet spell can take a second or two longer. EduPro creates its tables by itself on the first start.

## 2. Deploy (Render)

Already deployed with MongoDB? Open the service on Render → **Environment**, add `DATABASE_URL` with the Neon string, delete `MONGODB_URI`, and **Save** (Render redeploys). The sample data is loaded into Neon on that first start; nothing is copied from MongoDB.


1. Sign up at https://render.com with your GitHub account and allow access to `my-student-app`.
2. **New → Blueprint**, pick the repository and the branch `claude/app-summary-3jf06g` (or `main` once it's merged).
3. Render reads `render.yaml` and asks for these values:
   - `DATABASE_URL`: the connection string from step 1.
   - `ADMIN_PASSWORD`: 12+ characters. This is the password for the `admin` login.
   - `SEED_USER_PASSWORD`: 12+ characters. All the demo accounts use it.
4. Click **Apply**. The first build takes about 5–10 minutes. When the status is **Live**, open the URL shown at the top.

## 3. Sign in

| Username | Role |
| --- | --- |
| `admin` | **Super admin**: every school; creates schools and user accounts, sees the audit log (`ADMIN_PASSWORD`) |
| `office.gvps` / `office.smms` | **School admins** (school office): admissions, enrolment, student records and fees for their one school |
| `principal.gvps` / `principal.smms` | Principals of Green Valley / St. Mary's |
| `teacher.gvps` / `teacher.smms` | Teachers at those schools (`teacher.gvps` can import CSV and also runs the library) |
| `parent.demo` | Parent of two Green Valley children |
| `student.gvps` | A Class 7 A student at Green Valley (one of `parent.demo`'s children) |
| `librarian.gvps` | Green Valley's librarian |
| `parent.smms` / `student.smms` | A parent and their child (Class 5) at St. Mary's |

All the demo accounts use `SEED_USER_PASSWORD`. The super admin is separate and uses `ADMIN_PASSWORD`, so the shared demo password never gives full access.

If the sample data was loaded before these accounts existed, the next restart reloads it (the start script sees the newest demo account is missing). That replaces the sample schools' students, admissions and records; your own schools, and the super admin, are never touched.

## Notes

- **Sample data loads in the background** after the app starts. The site is usable within seconds; the sample schools, students and demo logins appear a minute or two later (watch for "Sample data loaded." in the Logs). If a start is interrupted part-way, the next start finishes the job.
- **Free tier sleeps** after about 15 idle minutes. The first visit after that takes 30–60 seconds to wake it up.
- **Sample data** is added only when the database has no schools yet. For real use, set `SEED_DEMO_DATA` to `false` in the Render dashboard and start with an empty database, or delete the sample schools.
- **Changing the admin password**: update `ADMIN_PASSWORD` and redeploy. This resets the password and signs the admin out everywhere.
- **Aadhaar signature check**: add the UIDAI certificate as a Render secret file and set `UIDAI_OFFLINE_KYC_CERT` to its path.
- **Other hosts** (Railway, Fly.io, a VPS with Docker): build the `Dockerfile` and set the same environment variables. The container serves everything on `$PORT`.
