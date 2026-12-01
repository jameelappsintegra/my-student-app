const { escapeRegex, buildPagination, parseSort, searchFilter } = require("../../src/utils/query");
const { buildDedupeKey } = require("../../src/domain");
const { toPublic } = require("../../src/utils/serialize");
const { ADMISSION_TRANSITIONS, ADMISSION_STATUSES } = require("../../src/constants");

test("escapeRegex neutralises regex metacharacters", () => {
  const rx = new RegExp(escapeRegex(".*(a+)+$"));
  expect(rx.test(".*(a+)+$")).toBe(true);
  expect(rx.test("anything")).toBe(false);
});

test("buildPagination", () => {
  expect(buildPagination(1, 10, 0)).toEqual({ page: 1, limit: 10, total: 0, totalPages: 0 });
  expect(buildPagination(2, 10, 21)).toEqual({ page: 2, limit: 10, total: 21, totalPages: 3 });
});

test("parseSort", () => {
  expect(parseSort("-createdAt")).toEqual([{ column: "createdAt", order: "desc" }, { column: "id", order: "asc" }]);
  expect(parseSort("lastName", "s")).toEqual([{ column: "s.lastName", order: "asc" }, { column: "s.id", order: "asc" }]);
});

test("searchFilter: one escaped, lower-case word-prefix condition per word (max 5)", () => {
  const calls = [];
  const qb = { whereRaw: (sql, params) => calls.push([sql, params]) };
  searchFilter("  Aisha  RAH%_ ", "admission_number", "s")(qb);
  expect(calls.map((c) => c[1][0])).toEqual(["% aisha%", "% rah\\%\\_%"]);
  expect(calls[0][0]).toMatch(/lower\(concat_ws\(' ', "s"\.first_name/);
  calls.length = 0;
  searchFilter("   ", "admission_number")(qb);
  expect(calls).toHaveLength(0);
  searchFilter("a b c d e f g", "admission_number")(qb);
  expect(calls).toHaveLength(5);
});

test("buildDedupeKey normalises case, spacing and time of day", () => {
  const a = buildDedupeKey({ firstName: " Aisha ", lastName: "RAHMAN", dateOfBirth: "2018-03-14" });
  const b = buildDedupeKey({ firstName: "aisha", lastName: "rahman", dateOfBirth: new Date("2018-03-14T00:00:00Z") });
  expect(a).toBe(b);
  expect(a).toBe("aisha|rahman|2018-03-14");
});


test("toPublic keeps ids, renames references and hides internals", () => {
  const out = toPublic({ id: "abc", schoolId: "s1", authorId: "u1", requestId: "r1", dedupeKey: "k", version: 3, deletedAt: null, middleName: null, firstName: "A" });
  expect(out).toEqual({ id: "abc", school: "s1", author: "u1", requestId: "r1", firstName: "A" });
});

test("admission transitions: enrolled is final, rejected can only be reopened for review, nothing jumps to enrolled", () => {
  expect(ADMISSION_TRANSITIONS.rejected).toEqual(["under_review"]);
  expect(ADMISSION_TRANSITIONS.enrolled).toEqual([]);
  for (const s of ADMISSION_STATUSES) {
    expect(ADMISSION_TRANSITIONS[s]).not.toContain("enrolled");
    for (const t of ADMISSION_TRANSITIONS[s]) expect(ADMISSION_STATUSES).toContain(t);
  }
});
