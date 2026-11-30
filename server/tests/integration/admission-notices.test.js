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
  await admin.post("/api/users").send({ username: "admin2", password: PW, role: "admin", name: "Second Admin" });
});

test("a submitted application notifies admins and that school's principal; drafts don't", async () => {
  await admin.post("/api/admissions").send({ ...validApplication({ firstName: "Draft" }), saveAsDraft: true });
  const res = await admin.post("/api/admissions").send(validApplication());
  expect(res.status).toBe(201);

  const head = await as("head.ts");
  const [note] = (await head.get("/api/notifications")).body.data.items;
  expect(note).toMatchObject({ type: "admission", title: "New application: Aisha Rahman", link: `/admissions?search=${res.body.data.applicationNumber}` });
  expect(await titles(head)).toHaveLength(1);
  expect(await titles(await as("admin2"))).toEqual(["New application: Aisha Rahman"]);
  // Not the admin who entered it, not another school's principal, not teachers.
  expect(await titles(admin)).toEqual([]);
  expect(await titles(await as("head.oth"))).toEqual([]);
  expect(await titles(await as("teach.2a"))).toEqual([]);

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
  expect(await titles(await as("teach.2b"))).toEqual([]);
  expect(await titles(await as("head.oth"))).toEqual([]);
});
