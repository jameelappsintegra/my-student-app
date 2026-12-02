// Exams, messages, meetings, wellbeing, front office, staff, gallery,
// enquiries and lesson plans.
const request = require("supertest");
const sharp = require("sharp");
const { createApp } = require("../../src/app");
const db = require("../../src/db");
const { startDb, clearDb, stopDb } = require("./setup");
const { signIn, schoolId, createSchool } = require("./helpers");

const app = createApp({ loginLimit: 1000 });
jest.setTimeout(90000);
beforeAll(startDb);
afterEach(clearDb);
afterAll(stopDb);

const PW = "a long enough passphrase";
const login = async (username) => {
  const a = request.agent(app);
  const r = await a.post("/api/auth/login").send({ username, password: PW });
  if (r.status !== 200) throw new Error(r.body.message);
  return a;
};
const titles = async (agent) => (await agent.get("/api/notifications")).body.data.items.map((n) => n.title);
const future = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

let admin, other, kid, kid2, kidOther;
beforeEach(async () => {
  admin = await signIn(app);
  other = await createSchool({ name: "Other School", code: "OTH" });
  const mk = async (extra) => (await admin.post("/api/students").send({
    school: schoolId(), firstName: "Asha", lastName: "Rao", dateOfBirth: "2016-01-01", gender: "female", address: "1 Road", className: "5", section: "A",
    academicYear: "2026-2027", father: { name: "Ravi Rao", phone: "9123456789" }, ...extra,
  })).body.data;
  kid = await mk();
  kid2 = await mk({ firstName: "Bala", dateOfBirth: "2016-02-02" });
  kidOther = await mk({ school: other, firstName: "Chitra", dateOfBirth: "2016-03-03" });
  const user = (b) => admin.post("/api/users").send({ password: PW, ...b });
  await user({ username: "head", role: "principal", name: "Dr Head", schools: [schoolId()] });
  await user({ username: "office", role: "schooladmin", name: "Office", schools: [schoolId()] });
  await user({ username: "teach", role: "teacher", name: "Ms Five", assignments: [{ school: schoolId(), className: "5", section: "A" }] });
  await user({ username: "teach6", role: "teacher", name: "Mr Six", assignments: [{ school: schoolId(), className: "6" }] });
  await user({ username: "parent", role: "parent", name: "Ravi Rao", children: [kid.id] });
  await user({ username: "parent2", role: "parent", name: "Other Parent", children: [kidOther.id] });
});

test("exams: subjects, a timetable with clash checks, publishing and hall tickets", async () => {
  const office = await login("office");
  const teacher = await login("teach");
  const parent = await login("parent");
  expect((await teacher.put("/api/exams/subjects").send({ school: schoolId(), className: "5", subjects: [] })).status).toBe(403);
  const saved = await office.put("/api/exams/subjects").send({ school: schoolId(), className: "5", subjects: [{ name: "English" }, { name: "Maths", maxMarks: 80 }] });
  expect(saved.status).toBe(200);
  expect((await office.put("/api/exams/subjects").send({ school: schoolId(), className: "5", subjects: [{ name: "English" }, { name: "english" }] })).status).toBe(400);
  expect((await teacher.get(`/api/exams/subjects?school=${schoolId()}&className=5`)).body.data.map((s) => s.name)).toEqual(["English", "Maths"]);

  const papers = [
    { subject: "English", date: future(20), startTime: "09:30", endTime: "12:30", room: "Hall 1" },
    { subject: "Maths", date: future(22), startTime: "09:30", endTime: "12:30", maxMarks: 80 },
  ];
  const clash = await office.post("/api/exams").send({ school: schoolId(), name: "Term 1", academicYear: "2026-2027", className: "5", papers: [papers[0], { ...papers[1], date: papers[0].date, startTime: "11:00", endTime: "13:00" }] });
  expect(clash.status).toBe(400);
  expect(JSON.stringify(clash.body.errors)).toMatch(/overlap/);
  const exam = (await office.post("/api/exams").send({ school: schoolId(), name: "Term 1", academicYear: "2026-2027", className: "5", papers })).body.data;
  expect(exam.status).toBe("draft");
  expect((await office.post("/api/exams").send({ school: schoolId(), name: "Term 1", academicYear: "2026-2027", className: "5", papers })).status).toBe(409);
  // Drafts are hidden from families and teachers.
  expect((await parent.get("/api/exams")).body.data).toEqual([]);
  expect((await teacher.get(`/api/exams?school=${schoolId()}`)).body.data).toEqual([]);
  const pub = await office.post(`/api/exams/${exam.id}/publish`).send({});
  expect(pub.body.message).toMatch(/1 families notified/);
  expect(await titles(parent)).toContain("Term 1 timetable");
  const seen = (await parent.get("/api/exams")).body.data;
  expect(seen[0].papers.map((p) => p.subject)).toEqual(["English", "Maths"]);
  // Hall tickets: the office gets the class; a parent only their child.
  const all = (await office.get(`/api/exams/${exam.id}/hall-tickets`)).body.data;
  expect(all.students.map((s) => s.name).sort()).toEqual(["Asha Rao", "Bala Rao"]);
  expect(all.exam.papers[0]).toMatchObject({ subject: "English", room: "Hall 1" });
  expect((await parent.get(`/api/exams/${exam.id}/hall-tickets`)).body.data.students.map((s) => s.name)).toEqual(["Asha Rao"]);
  expect((await (await login("parent2")).get(`/api/exams/${exam.id}/hall-tickets`)).body.data.students).toEqual([]);
});

test("messages: a parent writes to the class teacher; replies, unread counts and limits", async () => {
  const parent = await login("parent");
  const teacher = await login("teach");
  const contacts = (await parent.get("/api/messages/contacts")).body.data;
  const names = contacts[0].people.map((p) => p.name).sort();
  expect(names).toEqual(["Dr Head", "Ms Five"]);
  const teachId = contacts[0].people.find((p) => p.name === "Ms Five").id;
  const six = (await db("users").where({ username: "teach6" }).first("id")).id;
  expect((await parent.post("/api/messages").send({ student: kid.id, to: six, body: "Hello" })).status).toBe(400);
  expect((await parent.post("/api/messages").send({ student: kidOther.id, to: teachId, body: "Hello" })).status).toBe(404);
  const sent = await parent.post("/api/messages").send({ student: kid.id, to: teachId, body: "Asha has a fever today." });
  expect(sent.status).toBe(201);
  const inbox = await teacher.get("/api/messages");
  expect(inbox.body.meta.unread).toBe(1);
  expect(inbox.body.data[0]).toMatchObject({ unread: 1, last: "Asha has a fever today.", with: { name: "Ravi Rao" }, student: { name: "Asha Rao" } });
  expect(await titles(teacher)).toContain("Message from Ravi Rao");
  const thread = (await teacher.get(`/api/messages/${sent.body.data.id}`)).body.data;
  expect(thread.messages).toEqual([expect.objectContaining({ body: "Asha has a fever today.", mine: false })]);
  expect((await teacher.get("/api/messages")).body.meta.unread).toBe(0);
  await teacher.post(`/api/messages/${sent.body.data.id}`).send({ body: "Thanks, rest well." });
  expect((await parent.get("/api/messages")).body.meta.unread).toBe(1);
  // Nobody else can read it; teachers find a student's parents to start one.
  expect((await (await login("teach6")).get(`/api/messages/${sent.body.data.id}`)).status).toBe(404);
  expect((await teacher.get(`/api/messages/parents?student=${kid.id}`)).body.data.map((p) => p.name)).toEqual(["Ravi Rao"]);
  expect((await (await login("teach6")).get(`/api/messages/parents?student=${kid.id}`)).status).toBe(404);
});

test("meetings: a teacher offers slots, a parent books one; double booking is refused", async () => {
  const teacher = await login("teach");
  const parent = await login("parent");
  const made = await teacher.post("/api/meetings/slots").send({ school: schoolId(), date: future(5), start: "16:00", minutes: 10, count: 3, place: "Room 5A" });
  expect(made.body.message).toBe("3 slots offered");
  const slots = (await parent.get("/api/meetings")).body.data;
  expect(slots).toHaveLength(3);
  expect((await parent.post(`/api/meetings/${slots[0].id}/book`).send({ student: kid.id, note: "Maths marks" })).status).toBe(200);
  expect(await titles(teacher)).toContain("Meeting booked: Asha Rao");
  expect((await parent.post(`/api/meetings/${slots[0].id}/book`).send({ student: kid.id })).status).toBe(409);
  const mine = (await teacher.get("/api/meetings")).body.data.find((s) => s.id === slots[0].id);
  expect(mine).toMatchObject({ booked: true, parent: "Ravi Rao", note: "Maths marks" });
  // Another family can't see the booked slot's details or book this teacher.
  expect((await (await login("parent2")).get("/api/meetings")).body.data).toEqual([]);
  await parent.post(`/api/meetings/${slots[0].id}/cancel`).send({});
  expect((await teacher.get("/api/meetings")).body.data.find((s) => s.id === slots[0].id).booked).toBe(false);
});

test("wellbeing: health record, behaviour notes shared or private, sick-room visits", async () => {
  const teacher = await login("teach");
  const parent = await login("parent");
  const office = await login("office");
  expect((await teacher.put(`/api/students/${kid.id}/wellbeing/health`).send({ allergies: "Peanuts" })).status).toBe(403);
  expect((await parent.put(`/api/students/${kid.id}/wellbeing/health`).send({ allergies: "Peanuts", vaccinations: [{ name: "MMR", date: "2018-01-01" }] })).status).toBe(200);
  expect((await office.put(`/api/students/${kid.id}/wellbeing/health`).send({ allergies: "Peanuts, dust", doctorPhone: "9876543210" })).status).toBe(200);
  await teacher.post(`/api/students/${kid.id}/wellbeing/notes`).send({ kind: "achievement", title: "Won the quiz", date: future(0) });
  await teacher.post(`/api/students/${kid.id}/wellbeing/notes`).send({ kind: "concern", title: "Seems tired", date: future(0), shareWithParents: false });
  expect((await parent.post(`/api/students/${kid.id}/wellbeing/notes`).send({ kind: "positive", title: "x", date: future(0) })).status).toBe(403);
  const visit = await teacher.post(`/api/students/${kid.id}/wellbeing/visits`).send({ complaint: "Headache", action: "Rested 20 minutes", sentHome: false });
  expect(visit.status).toBe(201);
  expect(await titles(parent)).toEqual(expect.arrayContaining(["Achievement: Asha", "Asha visited the sick room"]));
  const forParent = (await parent.get(`/api/students/${kid.id}/wellbeing`)).body.data;
  expect(forParent.health).toMatchObject({ allergies: "Peanuts, dust", doctorPhone: "9876543210" });
  expect(forParent.notes.map((n) => n.title)).toEqual(["Won the quiz"]);
  expect(forParent.visits[0].complaint).toBe("Headache");
  expect((await teacher.get(`/api/students/${kid.id}/wellbeing`)).body.data.notes).toHaveLength(2);
  // Another family and another class's teacher can't open it.
  expect((await (await login("parent2")).get(`/api/students/${kid.id}/wellbeing`)).status).toBe(404);
  expect((await (await login("teach6")).get(`/api/students/${kid.id}/wellbeing`)).status).toBe(404);
});

test("front office: visitors in and out, gate passes tell parents, ID cards", async () => {
  const office = await login("office");
  const parent = await login("parent");
  expect((await (await login("teach")).get(`/api/front-office/visitors?school=${schoolId()}`)).status).toBe(403);
  const v = (await office.post("/api/front-office/visitors").send({ school: schoolId(), name: "Courier", purpose: "Delivery", badgeNumber: "7" })).body.data;
  expect((await office.get(`/api/front-office/visitors?school=${schoolId()}`)).body.meta.inside).toBe(1);
  await office.post(`/api/front-office/visitors/${v.id}/out`).send({});
  expect((await office.get(`/api/front-office/visitors?school=${schoolId()}`)).body.meta.inside).toBe(0);
  expect((await office.post(`/api/front-office/visitors/${v.id}/out`).send({})).status).toBe(400);
  expect((await office.get(`/api/front-office/visitors?school=${other}`)).status).toBe(404);

  const pass = await office.post("/api/front-office/gate-passes").send({ student: kid.id, reason: "Doctor's appointment", collectedBy: "Ravi Rao", relation: "Father" });
  expect(pass.status).toBe(201);
  expect(await titles(parent)).toContain("Asha left school early");
  expect((await office.get(`/api/front-office/gate-passes?school=${schoolId()}`)).body.data[0].student.name).toBe("Asha Rao");
  expect((await office.post("/api/front-office/gate-passes").send({ student: kidOther.id, reason: "x x x", collectedBy: "Someone", relation: "Uncle" })).status).toBe(404);

  const cards = (await office.get(`/api/front-office/id-cards?school=${schoolId()}&className=5&section=A`)).body.data;
  expect(cards.school.code).toBe("TS");
  expect(cards.students.map((s) => s.name).sort()).toEqual(["Asha Rao", "Bala Rao"]);
  expect(cards.students[0].emergencyPhone).toBe("9123456789");
});

test("staff: attendance, leave approved into attendance, salaries and payslips", async () => {
  const office = await login("office");
  const head = await login("head");
  const teacher = await login("teach");
  const teachId = (await db("users").where({ username: "teach" }).first("id")).id;
  const day = "2026-12-02"; // a Wednesday
  const list = (await office.get(`/api/staff/attendance?school=${schoolId()}&date=${day}`)).body.data;
  expect(list.map((s) => s.name).sort()).toEqual(["Dr Head", "Mr Six", "Ms Five", "Office"]);
  expect((await teacher.get(`/api/staff/attendance?school=${schoolId()}&date=${day}`)).status).toBe(403);
  await office.put("/api/staff/attendance").send({ school: schoolId(), date: day, marks: [{ user: teachId, status: "absent" }] });
  await office.put("/api/staff/attendance").send({ school: schoolId(), date: "2026-12-03", marks: [{ user: teachId, status: "half_day" }] });

  const leave = await teacher.post("/api/staff/leave").send({ school: schoolId(), from: "2026-12-07", to: "2026-12-08", kind: "unpaid", reason: "Family function" });
  expect(leave.status).toBe(201);
  expect(await titles(head)).toContain("Staff leave: Ms Five");
  expect((await teacher.post(`/api/staff/leave/${leave.body.data.id}/decision`).send({ approve: true })).status).toBe(403);
  expect((await head.post(`/api/staff/leave/${leave.body.data.id}/decision`).send({ approve: true })).status).toBe(200);
  const me = (await teacher.get("/api/staff/me")).body.data;
  expect(me.attendance.filter((a) => a.status === "leave").map((a) => a.date).sort()).toEqual(["2026-12-07", "2026-12-08"]);

  // Payroll: office only (the principal manages staff, not pay).
  expect((await head.get(`/api/staff/salaries?school=${schoolId()}`)).status).toBe(403);
  await office.put(`/api/staff/salaries/${teachId}`).send({ school: schoolId(), basic: 30000, allowances: 3000, deductions: 1000 });
  const made = await office.post("/api/staff/payslips").send({ school: schoolId(), month: "2026-12" });
  expect(made.status).toBe(201);
  const slip = (await office.get(`/api/staff/payslips?school=${schoolId()}&month=2026-12`)).body.data[0];
  // Absent 1 + half day 0.5 + unpaid leave 2 = 3.5 days lost.
  expect(Number(slip.workingDays) - Number(slip.paidDays)).toBe(3.5);
  const gross = 33000;
  const lost = Math.round(((gross * 3.5) / Number(slip.workingDays)) * 100) / 100;
  expect(Number(slip.leaveDeduction)).toBe(lost);
  expect(Number(slip.net)).toBe(Math.round((gross - lost - 1000) * 100) / 100);
  // The teacher sees their own payslip, not others'.
  expect((await teacher.get(`/api/staff/payslips/${slip.id}`)).status).toBe(200);
  expect((await (await login("teach6")).get(`/api/staff/payslips/${slip.id}`)).status).toBe(404);
});

test("gallery: class albums for the class's families, photos re-encoded, teachers only their classes", async () => {
  const teacher = await login("teach");
  const parent = await login("parent");
  const parent2 = await login("parent2");
  expect((await teacher.post("/api/gallery").send({ school: schoolId(), className: "6", title: "Not mine" })).status).toBe(403);
  const album = (await teacher.post("/api/gallery").send({ school: schoolId(), className: "5", title: "Sports day", eventDate: "2026-11-20" })).body.data;
  const png = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: "#3366ff" } }).png().toBuffer();
  const up = await teacher.post(`/api/gallery/${album.id}/photos?caption=Relay`).set("X-Requested-With", "EduPro").attach("photo", png, "relay.png");
  expect(up.status).toBe(201);
  expect(await titles(parent)).toContain("New photos: Sports day");
  const seen = (await parent.get("/api/gallery")).body.data;
  expect(seen).toEqual([expect.objectContaining({ title: "Sports day", photoCount: 1, canEdit: false })]);
  const photo = await parent.get(up.body.data.url).buffer(true).parse((res, cb) => { const c = []; res.on("data", (d) => c.push(d)); res.on("end", () => cb(null, Buffer.concat(c))); });
  expect(photo.status).toBe(200);
  const meta = await sharp(photo.body).metadata();
  expect([meta.format, meta.width, meta.height]).toEqual(["jpeg", 1600, 800]);
  // Another school's family sees nothing, not even the photo by its address.
  expect((await parent2.get("/api/gallery")).body.data).toEqual([]);
  expect((await parent2.get(up.body.data.url)).status).toBe(404);
  expect((await teacher.post(`/api/gallery/${album.id}/photos`).set("X-Requested-With", "EduPro").attach("photo", Buffer.from("not an image"), "x.png")).status).toBe(400);
});

test("enquiries and lesson plans", async () => {
  const office = await login("office");
  const teacher = await login("teach");
  expect((await teacher.get("/api/enquiries")).status).toBe(403);
  const e = (await office.post("/api/enquiries").send({ school: schoolId(), childName: "Dev", parentName: "Meena", phone: "9000000001", classWanted: "1", followUpOn: "2026-12-01", note: "Called about LKG fees" })).body.data;
  const due = (await office.get("/api/enquiries?due=1")).body;
  expect(due.data.map((x) => x.childName)).toEqual(["Dev"]);
  const moved = (await office.patch(`/api/enquiries/${e.id}`).send({ status: "visited", note: "Visited with father" })).body.data;
  expect(moved.status).toBe("visited");
  expect(moved.notes.map((n) => n.text)).toEqual(["Called about LKG fees", "Visited with father"]);
  expect((await office.get("/api/enquiries")).body.meta.counts).toEqual({ visited: 1 });

  expect((await teacher.post("/api/lessons").send({ school: schoolId(), className: "6", subject: "Maths", topic: "Fractions", plannedOn: "2026-12-04" })).status).toBe(403);
  const l = (await teacher.post("/api/lessons").send({ school: schoolId(), className: "5", section: "A", subject: "Maths", topic: "Fractions", plannedOn: "2026-12-04" })).body.data;
  await teacher.post("/api/lessons").send({ school: schoolId(), className: "5", section: "A", subject: "Maths", topic: "Decimals", plannedOn: "2026-12-05" });
  await teacher.patch(`/api/lessons/${l.id}`).send({ status: "done" });
  const head = await login("head");
  const view = (await head.get(`/api/lessons?school=${schoolId()}&className=5`)).body;
  expect(view.meta.progress).toEqual([{ className: "5", subject: "Maths", done: 1, total: 2 }]);
});
