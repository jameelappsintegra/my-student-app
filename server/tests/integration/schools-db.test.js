// Schools created by the super admin are real database records.
const request = require("supertest");
const mongoose = require("mongoose");
const { createApp } = require("../../src/app");
const { startDb, clearDb, stopDb } = require("./setup");
const { signIn, schoolId } = require("./helpers");
const School = require("../../src/models/School");

const app = createApp({ loginLimit: 1000 });
jest.setTimeout(60000);
beforeAll(startDb);
afterEach(clearDb);
afterAll(stopDb);
const PW = "a long enough passphrase";

test("the super admin's new school is saved in the schools collection and used everywhere", async () => {
  const admin = await signIn(app);
  const res = await admin.post("/api/schools").send({ name: "Lakeview Public School", code: "lvps", board: "CBSE", city: "Cuddalore", principalName: "Mrs. Rao" });
  expect(res.status).toBe(201);

  // Stored in MongoDB's `schools` collection, code upper-cased.
  expect(School.collection.collectionName).toBe("schools");
  const raw = await mongoose.connection.db.collection("schools").findOne({ code: "LVPS" });
  expect(raw).toMatchObject({ name: "Lakeview Public School", board: "CBSE", city: "Cuddalore", active: true });
  expect(String(raw._id)).toBe(res.body.data.id);

  // Listed from the database, and usable at once for students and staff.
  expect((await admin.get("/api/schools")).body.data.map((s) => s.code)).toEqual(expect.arrayContaining(["TS", "LVPS"]));
  const kid = await admin.post("/api/students").send({ school: raw._id.toString(), firstName: "Nila", lastName: "R", dateOfBirth: "2017-02-02", gender: "female", address: "1 Lake Road", className: "3", academicYear: "2026-2027", father: { name: "R", phone: "9876543210" } });
  expect(kid.status).toBe(201);
  expect(kid.body.data.admissionNumber).toMatch(/^LVPS-2026-\d{5}$/);

  // Duplicate codes are refused by the database's unique index.
  expect((await admin.post("/api/schools").send({ name: "Another", code: "LVPS" })).status).toBe(409);

  // Edits and deletes hit the same record.
  await admin.put(`/api/schools/${raw._id}`).send({ city: "Chennai" });
  expect((await School.findById(raw._id).lean()).city).toBe("Chennai");

  // Only the super admin can create schools.
  await admin.post("/api/users").send({ username: "office.ts", password: PW, role: "schooladmin", name: "Office", schools: [schoolId()] });
  await admin.post("/api/users").send({ username: "head.ts", password: PW, role: "principal", name: "Head", schools: [schoolId()] });
  for (const u of ["office.ts", "head.ts"]) {
    const a = request.agent(app);
    await a.post("/api/auth/login").send({ username: u, password: PW });
    expect((await a.post("/api/schools").send({ name: "Sneaky", code: "SNK" })).status).toBe(403);
  }
  expect(await School.exists({ code: "SNK" })).toBeNull();
});
