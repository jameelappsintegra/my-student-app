# EduPro: school management (my-student-app)

EduPro is a school management app. This repository holds three parts:

| Folder | What it is | Stack |
| --- | --- | --- |
| `server/` | REST API | Node.js 18+, Express 4, PostgreSQL 14+ (knex + node-postgres), zod, pino |
| `client/` | Web app | Next.js 12, React 18, Tailwind CSS + daisyUI, ECharts |
| `e2e/` | Browser tests | Playwright |

## What works today

- **Schools**: add, edit, deactivate, and delete (only when the school has no records). Each school's short code starts its admission numbers, e.g. `GVPS-2026-00001`.
- **Admissions**: apply → review → request documents → approve or reject → enrol. A rejected application can be **reopened for review** (with a reason), unless the child is already enrolled or has another open application. Duplicate applications are blocked. Enrolment creates the student record and its admission number in one transaction.
- **Students**: create, view, edit, change status and delete (a soft delete).
  - Filter by school, class, section and status.
  - Each student has a photo, stored in the database (`photos` table) and re-encoded to a 512 px JPEG with its metadata (such as GPS location) removed.
  - Records cover address, contact, transport and bus route, parents, guardian, emergency contact, and private medical notes.
- **Global search**: a type-ahead search for students across all schools. Picking a result opens the student's profile.
- **Student profile** tabs:
  - **Overview**: personal, school, address and transport details.
  - **Academics**: exam marks with totals, percentages, 9-point grades and pass/fail.
  - **Attendance**: year summary and a monthly calendar where each day can be marked or corrected.
  - **Parents**: contact details with tap-to-call.
  - **Fees**: bills, part and full payments with receipt numbers, and overdue tracking.
- **Attendance register**: pick a school, class, section and date, then mark the whole class on one screen.
  - Each student has one-tap Present / Absent / Late / Half-day / Leave buttons, plus "Mark rest present" and "Holiday" for the whole class.
  - The register remembers the last class used and warns before you leave with unsaved marks.
  - Marks show up on each student's calendar.
- **Reports**: fee defaulters, low attendance (threshold of your choice) and class lists with parent contacts. Each can be filtered by school and class, viewed on screen, or downloaded as CSV for Excel (UTF-8, with protection against spreadsheet formula injection).
- **Dashboard**: active students, admissions to review, the latest day's attendance, fees outstanding and overdue, students per school and per class. It can be filtered by school.
- **Phone layout**: an app bar, bottom tabs chosen per role, full-screen search and card lists. The app can be installed to a phone's home screen.
  - Lists never scroll sideways. Below 1280 px each row becomes a card with labelled values (two cards per row on tablets); reports are always cards, and the CSV download gives the spreadsheet view. The timetable shows one day at a time on phones, and tab bars wrap instead of scrolling.
- **School life**: notifications (a bell with unread count), announcements by school, class or audience, homework, class timetables with clash checks, leave requests that mark attendance when approved, draft → published exam results, printable report cards, year-end promotion and an audit log.
- **Student logins**: each student signs in to see their own record, published results, timetable, calendar and library catalogue. Admins create logins one at a time or for a whole class (usernames are admission numbers; random passwords are shown once and can be downloaded as CSV).
- **Online homework**: teachers can ask for work to be handed in online, optionally out of a mark. Students type an answer and/or add a link; work after the due date is flagged late (or refused, per school). Teachers see who handed in, who hasn't, mark it or return it for changes; students and parents are notified.
- **Transport**: bus routes with vehicle, driver, attendant, seats and ordered stops (pickup and drop times, per-stop fee). Students are assigned to a stop; capacity is enforced; the riders list prints with a parent phone per child. Parents and students see the bus on the profile's **Bus & library** tab.
- **Library**: catalogue per school (title, author, ISBN, category, shelf, copies), lending with a due date, returns, overdue list, and late fines worked out from the school's daily fine. Students can't borrow while a fine is unpaid or past the school's limit.
  - **Librarian accounts** (role `librarian`, linked to a school): a home dashboard with books and copies on the shelf, loans, overdue, due today, unpaid fines, fines collected this month, reservations and the most-borrowed books. They can find any student in their school to lend to, but can't open student records.
  - **Renewals** (up to 2, not when overdue or when others are waiting) and **overdue reminders** to the student and parents, one at a time or for every overdue loan (skipping those reminded in the last 2 days).
  - **Reservations**: students and parents reserve a book whose copies are all out and see their place in the queue. When a copy comes back it is kept for the first in line for 3 days; they are notified, and it can only be lent to them. Unclaimed holds expire and pass to the next student.
  - **Import books from CSV** with a template, a check-first preview and row-by-row errors; a matching ISBN (or title and author) adds copies to the existing book.
- **Certificates**: transfer (TC), bonafide, character and study certificates with serial numbers like `GVPS/TC/2026/0001`, printed on the school's letterhead. A TC checks fee dues (it can be issued anyway after confirming) and marks the student as transferred; cancelling restores them. Each certificate carries a random code that anyone can check at `/verify/<code>` without signing in.
- **Progress** (parents, for each child, and students): the year's exam trend against the pass mark, each subject compared with the previous exam, attendance by month (months under 75% in red), homework handed in, missing and marked, library loans and (parents) fees due.
- **Fees & receipts** (parents): every child's bills and payments in one place, with a printable receipt for each payment (receipt number, amount in the school's currency, method, balance after payment).
- **Class insights** (teachers for their classes, principals and admins): average attendance, latest-exam average, homework hand-in rate, the last marked days as a chart, and every student flagged for low attendance, a failed exam, missing homework or (principals) overdue fees, with filters. Teachers open it from each class card on their home screen.
- **School settings** (per school): currency and number format, time zone, the month the academic year starts, weekly off days, terms, holidays, grading scale and pass mark, library fine/loan period/book limit, and whether late homework is accepted. Results, report cards, reports, fee amounts, leave approval, the register's holiday warning and "today" all follow these settings. A **Calendar** page shows holidays, terms, events and homework due dates.

- **Exams**: subjects per class with maximum marks, exam timetables (one paper per subject; clashes on the same day are refused) kept as drafts until published, and printable **hall tickets** (whole class or one section for the office; parents and students print their own).
- **Parent–teacher messages and meetings**: one conversation per child, parent and member of staff, with unread counts and notifications. Teachers offer runs of meeting slots (e.g. 4 pm, 10 minutes, 6 slots); parents of their classes book and cancel.
- **Student wellbeing** (profile tab, never shared with other schools): a health record kept by parents or the office (allergies, conditions, medicines, doctor, vaccinations), achievements and concerns (shared with parents or staff-only), and sick-room visits that notify parents.
- **Front office**: a visitor book with sign-in, badge numbers and sign-out; **gate passes** for children leaving early (parents are told who collected them); printable **student ID cards** with photo, blood group and an emergency number.
- **Staff**: daily staff attendance, leave requests (casual, sick, earned, unpaid) decided by the principal or office, salaries, and monthly **payslips** worked out from school days, absences, half days and unpaid leave.
- **Photo gallery**: albums for a whole school or one class; photos resized to 1600 px JPEGs without metadata, up to 60 per album; families are told when photos go up.
- **Admission enquiries**: a follow-up list for families who call or walk in (new → contacted → visited → applied / closed) with dated notes and due follow-ups.
- **Lesson plans**: teachers plan each week's lessons and mark them done or skipped; the principal sees every class and the syllabus progress per subject.

- **Look and feel**
  - **Two dashboard looks**: *Classic* (getting-started steps, coloured number cards, schools list, students by class) and *Welcome* (a welcome banner, tinted cards, quick-access tiles, attendance by month). The super admin picks the look everyone sees and which roles may choose their own (My account → Dashboard look). The numbers' comparisons are real ("+3 this week", "−1.5% vs 27 Nov"), never made up.
  - **Menus per role**: the super admin's menu shows platform pages (Students, Admissions, Reports, Schools, Users, School settings, Audit log) and leaves out a school's day-to-day pages by default. On My account → Menu, the super admin chooses the menu for every role (or one school), and a principal chooses it for their school's teachers, parents, students and librarians. Hiding only tidies the menu; permissions still decide what people may open.
  - **Theme switch in the top bar** (palette icon): light, dark or automatic, plus the dashboard look for people allowed to switch.
  - **Design tokens**: Poppins font, Lucide icons (`lucide-react`, through `components/common/Icon.js`), primary `#155EEF` (super admin and school admin; other roles keep their own accent colour), sidebar `#102B5C`, page background `#F4F7FF`, 16px card corners, 20px icons, 14px body text, 24–28px headings. "View Guide" and "Learn More" open the getting-started guide.
  - The side menu (deep navy) can be **hidden to an icon rail** with the arrow at its top; the choice is remembered on that device. Hovering an icon shows the page name.
  - Each role has its own colour, and every colour has a **dark mode**. Under My account, choose *Follow my phone*, *Light* or *Dark*. Certificates, receipts and report cards always stay white so they print correctly.
  - **Tamil and Hindi**: the language is chosen on the sign-in page or under My account. It covers the menus, phone tabs, app frame, sign-in, My account and the parent and student screens (home, Progress, Fees & receipts, getting-started tips). Other staff pages and messages from the server are still in English.
  - **Chips instead of dropdowns**: every choice is one tap (school, class, status, gender, certificate type, filters and more). Very long lists, such as time zones or a large school's teachers, still use a dropdown, which is easier there.
  - Buttons use normal case. Messages after an action appear as a toast above the phone's tab bar: success messages fade after 6 seconds, problems stay until dismissed.
  - Loading shows grey placeholder shapes instead of a spinner. Small buttons and tabs are at least 40px tall on touch screens, and hint text is dark enough to read in sunlight.
  - Stored codes show as words ("School bus", "Half day", "Active", "Fine ₹12 · unpaid").
  - Lists: on phones the search box stays visible and other filters open from a **Filters** button. Students sort by name, admission number or roll (column headers on desktop, a Sort option on phones). Class insights sorts by attendance, marks or homework, and report cards can be sorted by any column.
  - Returning a book, removing a student from a bus, cancelling a reservation and deleting homework ask first. Returning a late book asks whether the fine was paid, waived or is still due.
  - A short **Getting started** card on each role's home screen the first time they sign in on a device. It folds away on phones.
  - **Less text, clearer actions**: each card shows one main button, and the rest (Edit, Reset password, Change status, Delete) sit behind a **⋯** menu. Page subtitles and helper notes were cut down. The menu is grouped (Daily, Students, Library & transport, Admin). New admission and Import are buttons on their own pages.
  - A single choice is picked for you: a teacher with one school, or a parent with one child, never sees a one-option picker.
  - Search boxes search as you type (no Search button). New homework opens in a dialog. The sign-in page has a show/hide password button. Charts use the role's colour. The settings Save button stays on screen while you scroll, and weekly offs are tap-to-toggle chips. Audit entries read as words ("Fee payment removed").

> 🔐 **Sign-in is required.** Every page and every data endpoint needs a session (except the certificate verification page).
> - Passwords are bcrypt-hashed.
> - The session cookie is httpOnly and SameSite=Strict, and expires after 8 hours.
> - Five failed attempts lock the account for 15 minutes, and sign-ins are rate limited per IP.

## Android app

`android/` holds a small Android app that opens EduPro full-screen (a Trusted Web Activity). GitHub Actions builds the APK (Actions → *Android app* → Artifacts); see [`android/README.md`](android/README.md) for signing and installing.

## Roles

> 📘 **User guide:** step-by-step workflows for every role are in [`docs/wiki`](docs/wiki/Home.md), written as GitHub wiki pages.

| Role | Sees | Can do | Theme |
| --- | --- | --- | --- |
| Super admin | All schools | Everything, including creating schools, user accounts and the audit log | Blue |
| School admin (school office / enroller) | Their own school | Admissions (enter, review, approve, enrol), student records, bulk import, fees, attendance, reports, certificates and announcements. No schools, users or audit log | Blue |
| Principal (head of school or department) | Their own schools | Dashboard, all students, attendance, marks, fees (view), every report; approves sharing requests | Teal |
| Teacher | Their assigned classes | Attendance register, marks, student photos, class reports; can request records from other schools | Green |
| Parent | Their own children | Profile, attendance, published results and fees (read-only); can update their child's photo and **current / previous address**; requests leave | Orange |
| Student | Their own record | Profile, attendance, published results, timetable, calendar, library catalogue and reservations; hands in homework online | Violet |
| Librarian | Their school's library | Catalogue, lending, returns, renewals, fines, reservations, reminders and book import; finds students to lend to but can't open their records | Amber |

- Permissions live in `server/src/constants/permissions.js` and are checked on every API route. Records outside someone's scope return 404.
- Admins can switch on extra permissions per person: **Can import students** (teacher or principal; a teacher imports only into their own classes), **Runs the library** and **Manages school buses** (teachers).
- Principals also manage transport, the library, certificates and their school's settings. They can see their schools' admission applications (read-only; admins decide them).
- **Admission notices**: a submitted application notifies the super admins, that school's admins and principals, and the teachers of the class applied for (every section). Teachers' notices open that class, since they can't open applications. When it's enrolled, the class teachers and principals hear that a new student joined.
- **Schools** are records in the database (the `schools` collection), created and edited by the super admin on the Schools page. A new school can take students straight away; its short code starts every admission number and must be unique.
- **Profile photos** (yours, a student's or a staff member's) open a crop step first: drag to position, zoom with the slider or a pinch, rotate, then *Use photo*. The saved photo is a 512 × 512 square. Photos the browser can't preview (HEIC outside Safari) upload as they are and the server crops them.
- **Cross-school sharing**: a teacher or principal finds the student by name or admission number (the search shows only name, admission number, class and school) and says which kinds of record they need: academic, attendance or personal details (parents, address, contacts). **Fees are never shared between schools**, including on older requests. The student's principal (or an admin) approves, possibly narrowing the request, or rejects it. Shared access is read-only, expires automatically (30 days by default) and can be revoked.
- **Profile photos**: everyone can set their own under My account. Staff photos are visible to signed-in users; a parent's photo is visible only to them and to admins.

## Bulk import and Aadhaar

- **Students → Import CSV** (`/students/import`): download the template, fill it in Excel, then upload.
  - Every row is checked first, and the problems are listed by row and column.
  - Nothing is saved until the whole file is clean; then all rows are added in one transaction, and admission numbers are generated.
  - Accepted formats include dates as DD/MM/YYYY or YYYY-MM-DD, classes as 5, V or "Class 5", and gender as M/F.
- **Fill from Aadhaar** (New Admission and Add student) uses UIDAI's **Paperless Offline e-KYC**. The parent downloads the ZIP from myaadhaar.uidai.gov.in with a 4-character share code. EduPro reads the name, date of birth, gender, address, father or guardian, and photo to fill in the form.
  - To verify UIDAI's signature, set `UIDAI_OFFLINE_KYC_CERT` to the UIDAI public certificate (a PEM file). Without it, the details are shown as "not verified".
  - The file is processed in memory and never stored. EduPro doesn't save the Aadhaar number.
  - Live Aadhaar e-KYC or DigiLocker would need a UIDAI KUA licence or DigiLocker partner registration. They are not included.

## Quick start (local development)

You need Node.js 18 or later and PostgreSQL 14 or later: a free hosted database (for example [Neon](https://neon.tech)) or a local server. The tables are created automatically on first start (migrations in `server/src/db/migrations`).

```bash
# 1. API
cd server
cp .env.example .env      # set DATABASE_URL; CORS_ORIGIN if the web app is not on :3000
npm install
npm run db:maintain       # applies migrations, clears expired sessions (run again after each deploy)
EDUPRO_ADMIN_PASSWORD='at least 12 characters' npm run create-admin -- admin "Super Admin"
npm run seed              # optional: 3 sample schools with ~85 students, photos, marks, attendance, fees
                          # (npm run seed -- --reset replaces them; refused when NODE_ENV=production)
                          # SEED_USER_PASSWORD='…' also creates demo accounts for each role:
                          # principal.gvps, teacher.gvps, principal.smms, teacher.smms, parent.demo, student.gvps,
                          # librarian.gvps, office.gvps, office.smms (school admins), parent.smms, student.smms.
npm run dev               # http://localhost:5000/api

# 2. Web app (second terminal)
cd client
cp .env.example .env.local   # API_INTERNAL_URL, default http://localhost:5000
npm install
npm run dev                  # http://localhost:3000 – sign in as the admin you created
```

## Architecture

```
Browser ──► Next.js (client/)  pages + /api/* proxy (same origin, so the cookie is first-party)
               │
               ▼
           Express app (server/src/app.js)
             pino-http (request id, JSON log) → helmet → CORS allow-list
             → compression → rate limit → cookie parser → JSON-only writes
             → JSON body (100 kB) → sanitize
             → public routes (/health, /ready, /auth/*, /meta/classes)
             → requireAuth (session lookup) → data routes → 404 → error handler
               │
   routes ─► validators (zod) ─► controllers ─► services ─► knex queries
                                                               │
                                                          PostgreSQL
```

- `server/src/config`: environment validation (`env.js`), logger, database connection (`db.js`; camelCase in code, snake_case in the database).
- `server/src/db/migrations`: the schema. 25 tables with foreign keys; unique rules (one roll number per section, one open application per child, one timetable slot per teacher) are partial unique indexes. Contact details, school settings, exam subject marks and bus stops are `jsonb`.
- `server/src/domain.js`: grading, fee balances, numbering and other rules shared by the services.
- `server/src/services`: the business rules (status transitions, duplicate checks, the enrolment transaction). Controllers only translate HTTP.
- Every response has the same shape: `{ success, message, data?, pagination?, errors? }`. Internal errors are logged with the request id and answered with a generic message.
- Records expose `id` (a uuid). References keep their API names (`school`, `student`, `author`). Internal columns (`dedupeKey`, `deletedAt`, `version`, `medicalNotes`, password hashes) are never returned.
- Money moves in transactions with row locks: two cashiers recording payments on the same bill at once can't overpay it, and enrolment creates the student and closes the application together or not at all.

Deploying: one Docker container (`Dockerfile`, `render.yaml` for Render), or two Vercel projects (see [docs/DEPLOYMENT.md §9](docs/DEPLOYMENT.md#9-vercel)).

More detail: [docs/API.md](docs/API.md) · [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) · [docs/AUDIT.md](docs/AUDIT.md)

## Tests

| Command | What it covers | Count |
| --- | --- | --- |
| `cd server && npm run test:unit` | validators, query helpers, sanitizer, error mapping, env config, password hashing | 52 |
| `cd server && npm run test:integration` | API against a real PostgreSQL database (a throwaway one per test file): auth, roles and scoping, admissions, students, records, register, reports, import, sharing, Aadhaar, school-life modules, student logins, homework submissions, settings and calendar, transport, library, certificates, progress, class insights, receipts, the librarian module, school admins and admission notices | 150 |
| `cd server && npm test` | both of the above (`npm run test:coverage` for coverage) | 202 |
| `cd client && npm test` | React pages and components for every role, including homework hand-in and marking, settings, library, certificates, verification, calendar, student home, progress, fees and receipts, class insights, the librarian screens, dark mode, languages, toasts, tips, confirmations and the photo cropper | 88 |
| `cd e2e && npm install && npm test` | builds the web app, starts a throwaway database, an admin and the API, then runs Playwright on desktop and a phone | 28 |

The server and e2e tests need a PostgreSQL server they can create databases on: `TEST_DATABASE_URL` (server) and `E2E_DATABASE_URL` (e2e), both defaulting to `postgres://postgres@127.0.0.1:5433/postgres`. A quick local one: `docker run -d -p 5433:5432 -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16`. Each test file gets its own database, dropped afterwards. The e2e suite uses Playwright's Chromium (`npx playwright install chromium`).

CI (`.github/workflows/ci.yml`) runs all of these on every push.

## Known limitations

- Password reset is done by an admin (Users → Reset password). There's no email reset yet.
- Notifications are in-app only; email, SMS and WhatsApp aren't connected.
- No online payment gateway; fee payments are recorded by staff.
- Homework hand-in takes text and links, not file uploads.
- A teacher who runs the buses finds students through search, which only covers their own classes (librarian accounts and principals can find any student in their school).
- Not built yet: hostel, inventory, payroll and HR, exam timetables and seating plans, ID cards.
- Classes are a fixed list (LKG–12). Sections are free text.
- Parent and guardian details are stored on each admission and student record, not as separate parent records.
- Editing a student cannot clear an optional field (an empty box keeps the old value).
- Counting uses `countDocuments` on every list request. That is fine for a single school (tens of thousands of records). Very large tenants would want cached or estimated totals.
