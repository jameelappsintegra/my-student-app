// Current and previous address: kept on applications and students; the
// school office or the child's parent may update them.
const request = require("supertest");
const { createApp } = require("../../src/app");
const { startDb, clearDb, stopDb } = require("./setup");
const { signIn, schoolId, validApplication } = require("./helpers");

const app = createApp({ loginLimit: 1000 });
jest.setTimeout(60000);
beforeAll(startDb);
afterEach(clearDb);
afterAll(stopDb);

const PW = "a long enough passphrase";
const login = async (username) => {
  const a = request.agent(app);
  await a.post("/api/auth/login").send({ username, password: PW });
  return a;
};
let admin;
beforeEach(async () => { admin = await signIn(app); });

const newStudent = (extra = {}) => admin.post("/api/students").send({
  school: schoolId(), firstName: "Meera", lastName: "Nair", dateOfBirth: "2016-03-03", gender: "female",
  address: "12 Lake View, Chennai", className: "4", section: "A", academicYear: "2026-2027",
  father: { name: "Ravi Nair", phone: "9123456789" }, ...extra,
});

test("an application keeps both addresses and enrolment copies them", async () => {
  const app1 = (await admin.post("/api/admissions").send({ ...validApplication(), previousAddress: "4 Old Street, Madurai" })).body.data;
  expect(app1).toMatchObject({ previousAddress: "4 Old Street, Madurai", previousAddressSame: false });
  await admin.patch(`/api/admissions/${app1.id}/status`).send({ status: "under_review" });
  await admin.patch(`/api/admissions/${app1.id}/status`).send({ status: "approved" });
  const { student } = (await admin.post(`/api/admissions/${app1.id}/enroll`).send({ section: "A" })).body.data;
  expect((await admin.get(`/api/students/${student.id}`)).body.data).toMatchObject({ previousAddress: "4 Old Street, Madurai", previousAddressSame: false });
});

test("'same as current' keeps no separate previous address", async () => {
  const s = (await newStudent({ previousAddress: "ignored", previousAddressSame: true })).body.data;
  expect(s.previousAddressSame).toBe(true);
  expect(s.previousAddress).toBeUndefined();
});

test("the office and the child's own parent can update the addresses; others can't", async () => {
  const s = (await newStudent()).body.data;
  const other = (await newStudent({ firstName: "Arun", dateOfBirth: "2016-04-04" })).body.data;
  await admin.post("/api/users").send({ username: "parent.m", password: PW, role: "parent", name: "Ravi Nair", children: [s.id] });
  await admin.post("/api/users").send({ username: "teacher.4", password: PW, role: "teacher", name: "T", assignments: [{ school: schoolId(), className: "4" }] });
  const parent = await login("parent.m");

  const moved = await parent.put(`/api/students/${s.id}/address`).send({ address: "8 New Colony, Chennai", previousAddress: "12 Lake View, Chennai" });
  expect(moved.status).toBe(200);
  expect(moved.body.message).toBe("Address saved");
  expect(moved.body.data).toMatchObject({ address: "8 New Colony, Chennai", previousAddress: "12 Lake View, Chennai", previousAddressSame: false });
  // Same as current clears the old text.
  const same = await parent.put(`/api/students/${s.id}/address`).send({ address: "8 New Colony, Chennai", previousAddressSame: true });
  expect(same.body.data.previousAddressSame).toBe(true);
  expect(same.body.data.previousAddress).toBeUndefined();
  // A current address is required; only addresses can be changed here.
  expect((await parent.put(`/api/students/${s.id}/address`).send({ address: "" })).status).toBe(400);
  expect((await parent.put(`/api/students/${s.id}/address`).send({ address: "x road", firstName: "Hacked" })).status).toBe(400);
  // Not another family's child, and parents can't use the full edit.
  expect((await parent.put(`/api/students/${other.id}/address`).send({ address: "Somewhere" })).status).toBe(404);
  expect((await parent.put(`/api/students/${s.id}`).send({ address: "Via full edit" })).status).toBe(403);
  // Teachers can't; the office can.
  expect((await (await login("teacher.4")).put(`/api/students/${s.id}/address`).send({ address: "Teacher's guess" })).status).toBe(403);
  const office = await admin.put(`/api/students/${s.id}/address`).send({ address: "3 School Road", previousAddress: "8 New Colony, Chennai" });
  expect(office.body.data).toMatchObject({ address: "3 School Road", previousAddress: "8 New Colony, Chennai", previousAddressSame: false });
});
