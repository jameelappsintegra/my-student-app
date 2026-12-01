// New applications and new students reach the right staff as notifications.
const request = require("supertest");
const { createApp } = require("../../src/app");
const { startDb, clearDb, stopDb } = require("./setup");
const { signIn, schoolId, createSchool, validApplication } = require("./helpers");

const app = createApp({ loginLimit: 1000 });
jest.setTimeout(60000);
beforeAll(startDb);
afterEach(clearDb);
afterAll(stopDb);

const PW = "a long enough passphrase";
let admin, other;

async function as(username) {
  const a = request.agent(app);
  const r = await a.post("/api/auth/login").send({ username, password: PW });
  if (r.status !== 200) throw new Error(r.body.message);
  return a;
}
const titles = async (agent) => (await agent.get("/api/notifications")).body.data.items.map((n) => n.title);

beforeEach(async () => {
  admin = await signIn(app);
  other = await createSchool({ name: "Other School", code: "OTH" });
  await admin.post("/api/users").send({ username: "head.ts", password: PW, role: "principal", name: "Dr Head", schools: [schoolId()] });
  await admin.post("/api/users").send({ username: "head.oth", password: PW, role: "principal", name: "Dr Other", schools: [other] });
  await admin.post("/api/users").send({ username: "teach.2a", password: PW, role: "teacher", name: "Ms Two A", assignments: [{ school: schoolId(), className: "2", section: "A" }] });
  await admin.post("/api/users").send({ username: "teach.2b", password: PW, role: "teacher", name: "Ms Two B", assignments: [{ school: schoolId(), className: "2", section: "B" }] });
  await admin.post("/api/users").send({ username: "teach.5", password: PW, role: "teacher", name: "Mr Five", assignments: [{ school: schoolId(), className: "5" }] });
  await admin.post("/api/users").send({ username: "office.ts", password: PW, role: "schooladmin", name: "TS Office", schools: [schoolId()] });
  await admin.post("/api/users").send({ username: "office.oth", password: PW, role: "schooladmin", name: "OTH Office", schools: [other] });
  await admin.post("/api/users").send({ username: "admin2", password: PW, role: "admin", name: "Second Admin" });
});

test("a submitted application notifies admins, the school's principal and admin, and the class teachers; drafts don't", async () => {
  await admin.post("/api/admissions").send({ ...validApplication({ firstName: "Draft" }), saveAsDraft: true });
  const res = await admin.post("/api/admissions").send(validApplication());
  expect(res.status).toBe(201);

  const head = await as("head.ts");
  const [note] = (await head.get("/api/notifications")).body.data.items;
  expect(note).toMatchObject({ type: "admission", title: "New application: Aisha Rahman", link: `/admissions?search=${res.body.data.applicationNumber}` });
  expect(await titles(head)).toHaveLength(1);
  expect(await titles(await as("admin2"))).toEqual(["New application: Aisha Rahman"]);
  expect(await titles(await as("office.ts"))).toEqual(["New application: Aisha Rahman"]);
  // Teachers of the class applied for (every section) hear too; their link
  // opens that class, as they can't open applications.
  for (const t of ["teach.2a", "teach.2b"]) {
    const [n] = (await (await as(t)).get("/api/notifications")).body.data.items;
    expect(n).toMatchObject({ title: "New application: Aisha Rahman", link: `/students?school=${schoolId()}&className=2` });
  }
  // Not the admin who entered it, another school's staff, or other classes' teachers.
  expect(await titles(admin)).toEqual([]);
  expect(await titles(await as("head.oth"))).toEqual([]);
  expect(await titles(await as("teach.5"))).toEqual([]);

  // The principal can open it, read-only, and only in their own school.
  expect((await head.get(`/api/admissions?search=${res.body.data.applicationNumber}`)).body.data).toHaveLength(1);
  expect((await head.get(`/api/admissions/${res.body.data.id}`)).status).toBe(200);
  expect((await head.patch(`/api/admissions/${res.body.data.id}/status`).send({ status: "under_review" })).status).toBe(403);
  const otherHead = await as("head.oth");
  expect((await otherHead.get("/api/admissions")).body.data).toEqual([]);
  expect((await otherHead.get(`/api/admissions/${res.body.data.id}`)).status).toBe(404);
  expect((await (await as("teach.2a")).get("/api/admissions")).status).toBe(403);
});

test("enrolling tells the class teacher and the principal", async () => {
  const { body } = await admin.post("/api/admissions").send(validApplication());
  await admin.patch(`/api/admissions/${body.data.id}/status`).send({ status: "under_review" });
  await admin.patch(`/api/admissions/${body.data.id}/status`).send({ status: "approved" });
  const enrolled = await admin.post(`/api/admissions/${body.data.id}/enroll`).send({ section: "A" });
  expect(enrolled.status).toBe(201);
  const student = enrolled.body.data.student;

  const t = await as("teach.2a");
  const [note] = (await t.get("/api/notifications")).body.data.items;
  expect(note).toMatchObject({ type: "admission", title: "New student: Aisha Rahman", link: `/students/${student.id}` });
  expect(note.body).toContain(student.admissionNumber);
  expect(await titles(await as("head.ts"))).toContain("New student: Aisha Rahman");
  // 2B's teacher heard about the application, but the student joined 2A.
  expect(await titles(await as("teach.2b"))).toEqual(["New application: Aisha Rahman"]);
  expect(await titles(await as("head.oth"))).toEqual([]);
});

test("a school admin runs admissions and records for their own school only", async () => {
  const office = await as("office.ts");
  const otherOffice = await as("office.oth");
  // Enters an application for their school; the super admins and the
  // principal hear about it.
  const mine = await office.post("/api/admissions").send(validApplication());
  expect(mine.status).toBe(201);
  expect(await titles(admin)).toEqual(["New application: Aisha Rahman"]);
  expect(await titles(await as("head.ts"))).toEqual(["New application: Aisha Rahman"]);
  // Not for another school.
  expect((await office.post("/api/admissions").send(validApplication({ school: other, firstName: "Zed" }))).status).toBe(404);
  // Decides and enrols it.
  const id = mine.body.data.id;
  expect((await office.patch(`/api/admissions/${id}/status`).send({ status: "under_review" })).status).toBe(200);
  expect((await office.patch(`/api/admissions/${id}/status`).send({ status: "approved" })).status).toBe(200);
  // The other school's office can't see or touch it.
  expect((await otherOffice.get("/api/admissions")).body.data).toEqual([]);
  expect((await otherOffice.patch(`/api/admissions/${id}/status`).send({ status: "rejected" })).status).toBe(404);
  expect((await otherOffice.post(`/api/admissions/${id}/enroll`).send({ section: "A" })).status).toBe(404);
  const enrolled = await office.post(`/api/admissions/${id}/enroll`).send({ section: "A" });
  expect(enrolled.status).toBe(201);
  const sid = enrolled.body.data.student.id;

  // Student records and fees in their school; nothing in the other one.
  expect((await office.get("/api/students")).body.data.map((s) => s.id)).toEqual([sid]);
  expect((await otherOffice.get("/api/students")).body.data).toEqual([]);
  expect((await otherOffice.get(`/api/students/${sid}`)).status).toBe(404);
  const fee = await office.post(`/api/students/${sid}/fees`).send({ academicYear: "2026-2027", title: "Term 1", amount: 5000, dueDate: "2026-12-31" });
  expect(fee.status).toBe(201);
  const direct = { school: other, firstName: "Ravi", lastName: "K", dateOfBirth: "2016-01-01", gender: "male", address: "1 Road", className: "5", academicYear: "2026-2027", father: { name: "F", phone: "9876543210" } };
  expect((await office.post("/api/students").send(direct)).status).toBe(404);
  expect((await office.post("/api/students").send({ ...direct, school: schoolId() })).status).toBe(201);

  // Super-admin-only areas stay closed.
  for (const [m, url] of [["get", "/api/users"], ["post", "/api/schools"], ["get", "/api/audit"]]) {
    expect([url, (await office[m](url).send({})).status]).toEqual([url, 403]);
  }
  // Only their own school is listed.
  expect((await office.get("/api/schools")).body.data.map((s) => s.code)).toEqual(["TS"]);
});

test("a school admin must be linked to a school", async () => {
  const res = await admin.post("/api/users").send({ username: "office.none", password: PW, role: "schooladmin", name: "Nobody" });
  expect(res.status).toBe(400);
  expect(res.body.errors.map((e) => e.message)).toContain("Choose the school they work for");
});

test("the super admin picks the look and which roles may switch it", async () => {
  const head = await as("head.ts");
  const teacher = await as("teach.2a");
  // Default: everyone sees the classic look; only the super admin may switch.
  expect((await teacher.get("/api/appearance")).body.data).toEqual({ theme: "classic", canSwitch: false, themes: ["classic", "welcome"], menu: { hidden: [] } });
  expect((await teacher.put("/api/appearance/me").send({ theme: "welcome" })).status).toBe(403);
  const mine = (await admin.get("/api/appearance")).body.data;
  expect(mine).toMatchObject({ theme: "classic", canSwitch: true, settings: { defaultTheme: "classic", themeSwitchRoles: [] } });
  expect(mine.grantableRoles).toEqual(expect.arrayContaining(["teacher", "principal", "schooladmin"]));
  expect(mine.grantableRoles).not.toContain("admin");

  // Only the super admin changes the rules.
  expect((await head.put("/api/appearance").send({ themeSwitchRoles: ["principal"] })).status).toBe(403);
  expect((await admin.put("/api/appearance").send({ themeSwitchRoles: ["admin"] })).status).toBe(400);
  const saved = await admin.put("/api/appearance").send({ defaultTheme: "welcome", themeSwitchRoles: ["teacher"] });
  expect(saved.body.data.settings).toEqual({ defaultTheme: "welcome", themeSwitchRoles: ["teacher"] });

  // Everyone now sees the new default; teachers may pick their own.
  expect((await head.get("/api/appearance")).body.data).toMatchObject({ theme: "welcome", canSwitch: false });
  expect((await teacher.put("/api/appearance/me").send({ theme: "classic" })).body.data).toMatchObject({ theme: "classic", canSwitch: true });
  expect((await teacher.get("/api/appearance")).body.data.theme).toBe("classic");
  expect((await teacher.put("/api/appearance/me").send({ theme: "neon" })).status).toBe(400);

  // Taking the permission away brings back the default look.
  await admin.put("/api/appearance").send({ themeSwitchRoles: [] });
  expect((await teacher.get("/api/appearance")).body.data).toMatchObject({ theme: "welcome", canSwitch: false });
  // The super admin's own choice.
  expect((await admin.put("/api/appearance/me").send({ theme: "classic" })).body.data.theme).toBe("classic");
});

test("menus: the super admin sees platform pages; principals tidy their school's menus", async () => {
  const head = await as("head.ts");
  const teacher = await as("teach.2a");
  const otherHead = await as("head.oth");
  const menuOf = async (agent) => (await agent.get("/api/appearance")).body.data.menu;

  // By default the super admin's menu leaves out the school's day-to-day pages.
  const mine = await menuOf(admin);
  expect(mine.hidden).toEqual(expect.arrayContaining(["/attendance", "/announcements", "/homework", "/library"]));
  expect(mine.hidden).not.toContain("/schools");
  expect(mine.manage.global.roles).toContain("teacher");
  expect(mine.manage.permissions.teacher).toContain("attendance.mark");
  // Others see their full menu and can't change anything.
  expect(await menuOf(teacher)).toEqual({ hidden: [] });
  expect((await menuOf(head)).manage.school.schools.map((x) => x.name)).toEqual(["Test School"]);

  // The super admin shows Attendance again for themselves and hides Reports for teachers.
  expect((await admin.put("/api/appearance/menu").send({ role: "admin", hidden: ["/announcements"] })).body.data.menu.hidden).toEqual(["/announcements"]);
  await admin.put("/api/appearance/menu").send({ role: "teacher", hidden: ["/reports"] });
  expect((await menuOf(teacher)).hidden).toEqual(["/reports"]);
  expect((await head.put("/api/appearance/menu").send({ role: "teacher", hidden: [] })).status).toBe(403);
  expect((await admin.put("/api/appearance/menu").send({ role: "teacher", hidden: ["/nowhere"] })).status).toBe(400);

  // The principal hides Calendar for their school's teachers.
  const saved = await head.put("/api/appearance/school-menu").send({ school: schoolId(), role: "teacher", hidden: ["/calendar"] });
  expect(saved.status).toBe(200);
  expect(saved.body.data.menu.manage.school.schools[0].hidden.teacher).toEqual(["/calendar"]);
  expect((await menuOf(teacher)).hidden.sort()).toEqual(["/calendar", "/reports"]);
  // Not for another school, not for principals, and teachers can't.
  expect((await otherHead.put("/api/appearance/school-menu").send({ school: schoolId(), role: "teacher", hidden: [] })).status).toBe(404);
  expect((await head.put("/api/appearance/school-menu").send({ school: schoolId(), role: "principal", hidden: [] })).status).toBe(400);
  expect((await teacher.put("/api/appearance/school-menu").send({ school: schoolId(), role: "teacher", hidden: [] })).status).toBe(403);
  // School settings saved later keep the menu choice.
  await head.put(`/api/schools/${schoolId()}/settings`).send({ passPercentage: 40 });
  expect((await menuOf(teacher)).hidden).toContain("/calendar");
});
