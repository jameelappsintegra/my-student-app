// School operations across roles: exam timetable and hall tickets,
// parent–teacher messages and meetings, wellbeing notes, front office,
// staff leave, the photo gallery, enquiries and lesson plans.
const { pick, test, expect, uniqueChild, ensureSchool, api } = require("./fixtures");

const PW = "e2e-ops-password-123";

async function setup(request) {
  const tag = Date.now().toString(36).slice(-4);
  const school = await ensureSchool(request);
  const kid = uniqueChild();
  const section = "Q";
  const student = await api(request, "POST", "/students", {
    school: school.id, firstName: kid.firstName, lastName: "Ops", dateOfBirth: kid.dobIso, gender: "male",
    address: "5 Mill Road", className: "6", section, academicYear: "2026-2027", father: { name: "Ops Father", phone: "9876543210" },
  });
  const t = `t.ops.${tag}`, p = `p.ops.${tag}`, par = `par.ops.${tag}`;
  await api(request, "POST", "/users", { username: t, password: PW, role: "teacher", name: `Ops Teacher ${tag}`, assignments: [{ school: school.id, className: "6", section }] });
  await api(request, "POST", "/users", { username: p, password: PW, role: "principal", name: `Ops Head ${tag}`, schools: [school.id] });
  await api(request, "POST", "/users", { username: par, password: PW, role: "parent", name: `Ops Parent ${tag}`, children: [student.id] });
  return { school, student, kid, section, teacher: t, principal: p, parent: par, tag };
}

async function signInAs(browser, username) {
  const ctx = await browser.newContext({ baseURL: process.env.E2E_WEB_URL || "http://localhost:3055" });
  const page = await ctx.newPage();
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(PW);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  await expect(page.locator("main h1")).toBeVisible();
  return { ctx, page };
}

test("exams, messages, meetings, wellbeing, front office, staff leave and gallery", async ({ page, browser }) => {
  test.setTimeout(180000);
  const s = await setup(page.request);
  const { ctx: tc, page: teacher } = await signInAs(browser, s.teacher);
  const { ctx: pc, page: principal } = await signInAs(browser, s.principal);
  const { ctx: rc, page: parent } = await signInAs(browser, s.parent);
  const dialog = (p) => p.getByRole("dialog");

  // Principal: exam timetable for class 6, published to families.
  await principal.goto("/exams");
  await principal.getByRole("button", { name: "+ New exam" }).click();
  await pick(principal, "School", { label: "E2E Test School" });
  await pick(principal, "Class", "6");
  await dialog(principal).getByLabel("Exam name").fill(`Term ${s.tag}`);
  await dialog(principal).getByLabel("Subject").first().fill("Maths");
  const examDay = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
  await dialog(principal).getByLabel("Date").first().fill(examDay);
  await dialog(principal).getByRole("button", { name: "Save draft" }).click();
  await expect(principal.getByText(`Term ${s.tag} timetable saved as a draft`)).toBeVisible();
  const card = principal.locator("section", { hasText: `Term ${s.tag}` });
  await card.getByRole("button", { name: "Publish" }).click();
  await dialog(principal).getByRole("button", { name: "Publish" }).click();
  await expect(card.getByText("Published")).toBeVisible();

  // Parent: sees the timetable and their child's hall ticket.
  await parent.goto("/exams");
  const pcard = parent.locator("section", { hasText: `Term ${s.tag}` });
  await expect(pcard.getByText("Maths")).toBeVisible();
  await pcard.getByRole("link", { name: "Hall tickets" }).click();
  await expect(parent.getByText(`${s.kid.firstName} Ops`)).toBeVisible();
  await expect(parent.getByText(/Hall ticket · Term/)).toBeVisible();

  // Parent writes to the class teacher; the teacher replies.
  await parent.goto("/messages");
  await parent.getByRole("button", { name: "+ New message" }).click();
  await pick(parent, "To", { label: `Ops Teacher ${s.tag} (Teacher)` });
  await dialog(parent).getByLabel("Message").fill(`Is there a project due? ${s.tag}`);
  await dialog(parent).getByRole("button", { name: "Send" }).click();
  await expect(parent.getByText(`Is there a project due? ${s.tag}`)).toBeVisible();
  await teacher.goto("/messages");
  await teacher.getByRole("button", { name: new RegExp(`Ops Parent ${s.tag}`) }).click();
  await expect(teacher.getByText(`Is there a project due? ${s.tag}`)).toBeVisible();
  await teacher.getByLabel("Reply").fill("Yes, on Friday.");
  await teacher.getByRole("button", { name: "Send" }).click();
  await expect(teacher.getByText("Yes, on Friday.")).toBeVisible();

  // Teacher offers meeting slots; the parent books one.
  await teacher.goto("/meetings");
  await teacher.getByRole("button", { name: "+ Offer slots" }).click();
  await pick(teacher, "School", { label: "E2E Test School" });
  const meetDay = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  await dialog(teacher).getByLabel("Date").fill(meetDay);
  await dialog(teacher).getByLabel("Number of slots").fill("2");
  await dialog(teacher).getByRole("button", { name: /Offer 2 slots/ }).click();
  await expect(teacher.getByText("2 slots offered")).toBeVisible();
  await parent.goto("/meetings");
  await parent.getByRole("button", { name: new RegExp(`with Ops Teacher ${s.tag}`) }).first().click();
  await dialog(parent).getByRole("button", { name: "Book" }).click();
  await expect(parent.getByRole("heading", { name: "Your bookings" })).toBeVisible();

  // Teacher records an achievement; the parent sees it on the Wellbeing tab.
  await teacher.goto(`/students/${s.student.id}?tab=wellbeing`);
  await teacher.getByRole("button", { name: "+ Add a note" }).click();
  await dialog(teacher).getByLabel("Title").fill(`Quiz winner ${s.tag}`);
  await dialog(teacher).getByRole("button", { name: "Save" }).click();
  await expect(teacher.getByText(`Quiz winner ${s.tag}`)).toBeVisible();
  await parent.goto(`/students/${s.student.id}?tab=wellbeing`);
  await expect(parent.getByText(`Quiz winner ${s.tag}`)).toBeVisible();

  // Principal: visitor in and out, and an early pick-up.
  await principal.goto("/front-office");
  await pick(principal, "School", { label: "E2E Test School" });
  await principal.getByLabel("Name").fill(`Visitor ${s.tag}`);
  await principal.getByLabel("Purpose").fill("Delivery");
  await principal.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(principal.getByText(`Visitor ${s.tag} signed in`)).toBeVisible();
  await principal.locator("li", { hasText: `Visitor ${s.tag}` }).getByRole("button", { name: "Sign out" }).click();
  await expect(principal.getByText(`Visitor ${s.tag} signed out`)).toBeVisible();
  await principal.getByRole("tab", { name: "Gate passes" }).click();
  await principal.getByLabel("Find student").fill(s.kid.firstName);
  await principal.getByRole("button", { name: new RegExp(s.kid.firstName) }).click();
  await principal.getByLabel("Reason").fill("Unwell");
  await principal.getByLabel("Collected by").fill("Ops Father");
  await principal.getByLabel("Relation").fill("Father");
  await principal.getByRole("button", { name: "Issue gate pass" }).click();
  await expect(principal.getByText(/Gate pass issued .* parents told/)).toBeVisible();

  // Teacher asks for leave; the principal approves it.
  await teacher.goto("/staff");
  await teacher.getByRole("button", { name: "+ Ask for leave" }).click();
  await dialog(teacher).getByLabel("Reason").fill(`Family function ${s.tag}`);
  await dialog(teacher).getByRole("button", { name: "Send request" }).click();
  await expect(teacher.getByText("Leave request sent")).toBeVisible();
  await principal.goto("/staff?tab=leave");
  await pick(principal, "School", { label: "E2E Test School" });
  const row = principal.locator("li", { hasText: `Family function ${s.tag}` });
  await row.getByRole("button", { name: "Approve" }).click();
  await expect(principal.getByText(/approved/i).first()).toBeVisible();
  await expect(row).toHaveCount(0);

  // Principal makes a class album and adds a photo; the parent sees it.
  await principal.goto("/gallery");
  await principal.getByRole("button", { name: "+ New album" }).click();
  await pick(principal, "School", { label: "E2E Test School" });
  await principal.getByRole("combobox", { name: "Who can see it" }).selectOption("6");
  await dialog(principal).getByLabel("Title").fill(`Sports day ${s.tag}`);
  await dialog(principal).getByRole("button", { name: "Create" }).click();
  await expect(principal.getByRole("heading", { name: `Sports day ${s.tag}` })).toBeVisible();
  const shot = await principal.screenshot({ type: "png", clip: { x: 0, y: 0, width: 120, height: 90 } });
  await principal.locator('input[type="file"]').setInputFiles({ name: "sports.png", mimeType: "image/png", buffer: shot });
  await expect(principal.getByText("1 photo added")).toBeVisible();
  await parent.goto("/gallery");
  await parent.getByRole("button", { name: new RegExp(`Sports day ${s.tag}`) }).click();
  await expect(parent.getByRole("button", { name: "Open photo 1" })).toBeVisible();

  await Promise.all([tc.close(), pc.close(), rc.close()]);
});

test("enquiries and lesson plans", async ({ page }) => {
  const tag = Date.now().toString(36).slice(-4);
  await ensureSchool(page.request);
  await page.goto("/enquiries");
  await pick(page, "School", { label: "E2E Test School" });
  await page.getByRole("button", { name: "+ New enquiry" }).click();
  const d = page.getByRole("dialog");
  await d.getByLabel("Child's name").fill(`Enquiry Kid ${tag}`);
  await pick(page, "Class wanted", "2");
  await d.getByLabel("Parent's name").fill("Walk In");
  await d.getByLabel("Phone").fill("9876501234");
  await d.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(`Enquiry for Enquiry Kid ${tag} saved`)).toBeVisible();
  await page.getByRole("button", { name: new RegExp(`Enquiry Kid ${tag}`) }).click();
  await pick(page, "Stage", { label: "Contacted" });
  await d.getByLabel("Add a note").fill("Called back");
  await d.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Enquiry updated")).toBeVisible();

  await page.goto("/lessons");
  await pick(page, "School", { label: "E2E Test School" });
  await page.getByRole("button", { name: "+ Plan a lesson" }).click();
  // Pick inside the dialog: the page has its own School picker too.
  const inDialog = { waitForLoadState: () => page.waitForLoadState("networkidle"), getByRole: (...a) => d.getByRole(...a) };
  await pick(inDialog, "School", { label: "E2E Test School" });
  await pick(inDialog, "Class", "6");
  await d.getByLabel("Subject").fill("Science");
  await d.getByLabel("Topic").fill(`Plants ${tag}`);
  await d.getByRole("button", { name: "Save" }).click();
  const lesson = page.locator("li", { hasText: `Plants ${tag}` });
  await lesson.getByRole("button", { name: "Done" }).click();
  await expect(lesson.getByText("Done", { exact: true })).toBeVisible();
});
