const { test, expect, uniqueChild, seedStudent } = require("./fixtures");

test("pages fit a phone screen and the menu works", async ({ page }) => {
  for (const path of ["/", "/admissions", "/newadmission", "/students", "/students/new", "/schools", "/attendance", "/reports"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(0);
  }
  await page.goto("/");
  // Bottom tabs like a native app.
  const tabs = page.getByRole("navigation", { name: "Tabs" });
  await expect(tabs).toBeVisible();
  // The super admin's tabs leave out the school day pages like Attendance.
  await expect(tabs.getByRole("link", { name: "Attendance" })).toHaveCount(0);
  await tabs.getByRole("link", { name: "Students" }).click();
  await expect(page).toHaveURL(/\/students$/);
  await expect(tabs.getByRole("link", { name: "Students" })).toHaveAttribute("aria-current", "page");
  // The side menu still opens for the rest.
  await page.getByLabel("Open menu").click();
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Admissions" }).click();
  await expect(page).toHaveURL(/\/admissions$/);
  await expect(page.locator(".drawer-toggle")).not.toBeChecked();
});

test("phone search opens a student profile", async ({ page }) => {
  const child = uniqueChild();
  await seedStudent(page.request, child);
  await page.goto("/");
  await page.getByRole("button", { name: "Search students" }).click();
  const box = page.getByRole("dialog", { name: "Search students" }).getByRole("combobox");
  await expect(box).toBeFocused();
  await box.fill(child.firstName);
  await page.getByRole("option", { name: new RegExp(child.firstName) }).click();
  await expect(page.getByRole("heading", { level: 1, name: `${child.firstName} ${child.lastName}` })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  // The installable-app manifest is served.
  const manifest = await page.request.get("/manifest.json");
  expect((await manifest.json()).display).toBe("standalone");
});

test("lists show as cards on a phone: nothing scrolls sideways or is cut off", async ({ page }) => {
  await seedStudent(page.request, uniqueChild());
  for (const path of ["/students", "/admissions", "/reports", "/audit", "/users", "/certificates", "/library", "/transport", "/timetable"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle");
    const problems = await page.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll("main *")) {
        if (el.offsetParent === null) continue;
        const cs = getComputedStyle(el);
        // Tab bars are the one thing meant to scroll sideways (one row, edge arrows).
        if (/(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 2 && !el.classList.contains("tabs-scroll")) out.push(`scrolls: ${el.tagName} ${el.className}`);
        if (el.matches("table, tr") && el.getBoundingClientRect().right > window.innerWidth + 1) out.push(`cut off: ${el.tagName}`);
      }
      return out;
    });
    expect(problems, path).toEqual([]);
  }
  // A tab bar that doesn't fit stays on one row and scrolls from its edge arrow.
  await page.goto("/users");
  const bar = page.getByRole("tablist", { name: "Role" });
  const rows = await bar.evaluate((l) => new Set([...l.querySelectorAll("[role=tab]")].map((t) => Math.round(t.getBoundingClientRect().top))).size);
  expect(rows).toBe(1);
  await page.locator(".tab-edge-right").first().click();
  await expect.poll(() => bar.evaluate((l) => l.scrollLeft)).toBeGreaterThan(0);
  await expect(page.locator(".tab-edge-left").first()).toBeVisible();
  // Rows are cards with labelled values.
  await page.goto("/reports");
  const card = page.locator("tbody tr").first();
  await expect(card).toBeVisible();
  expect(await card.evaluate((tr) => getComputedStyle(tr).display)).toBe("flex");
  expect(await page.locator("thead").first().evaluate((t) => getComputedStyle(t).display)).toBe("none");
});

test("a long page scrolls with a finger and the app bar stays on top", async ({ page }) => {
  await page.goto("/students");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // Make the page long, then swipe up with real touch events.
  await page.evaluate(() => { const d = document.createElement("div"); d.style.height = "2500px"; document.querySelector("main").appendChild(d); });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 180, y: 560 }] });
  for (let i = 1; i <= 12; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 180, y: 560 - i * 35 }] });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  // The page itself scrolls (no inner box), so phone browsers handle it natively.
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
  expect(await page.locator("header").first().evaluate((h) => Math.round(h.getBoundingClientRect().top))).toBe(0);
  await expect(page.getByRole("navigation", { name: "Tabs" })).toBeInViewport();
  // And a new page opens at the top.
  await page.getByRole("navigation", { name: "Tabs" }).getByRole("link", { name: "Home" }).click();
  await expect(page).toHaveURL(/\/$/);
  // Next.js returns to the top once the new page has rendered.
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test("on a phone, swipe a student's profile to the next student; Back returns to the list", async ({ page }) => {
  await seedStudent(page.request, uniqueChild());
  await seedStudent(page.request, uniqueChild());
  await page.goto("/students");
  await page.waitForLoadState("networkidle");
  const href = await page.locator("main a:visible").evaluateAll((as) => as.map((a) => a.getAttribute("href")).find((h) => /^\/students\/[0-9a-f-]{36}$/.test(h || "")));
  await page.locator(`main a[href="${href}"]:visible`).first().click();
  await expect(page).toHaveURL(/\/students\/[0-9a-f-]{36}/);
  const first = page.url();
  const others = page.getByRole("navigation", { name: "Other students" });
  await expect(others).toContainText(/1 of \d+/);
  // Details read as rows: grey label on the left, bold value on the right.
  const row = page.getByRole("tabpanel").locator("dl > div").first();
  expect(await row.evaluate((r) => getComputedStyle(r).display)).toBe("flex");
  // Swipe left with a finger.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 320, y: 450 }] });
  for (let i = 1; i <= 8; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 320 - i * 30, y: 452 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(page).not.toHaveURL(first);
  await expect(others).toContainText(/2 of \d+/);
  // The arrow goes back, and the app's Back returns to the list (not student by student).
  await others.getByRole("button", { name: /Previous student/ }).click();
  await expect(page).toHaveURL(first);
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/students$/);
});
