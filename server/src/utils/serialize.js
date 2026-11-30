// Turns database rows into API objects, keeping the shapes the web app
// already uses:
//   - reference columns lose their "Id" suffix: schoolId → school,
//     authorId → author (populated objects can replace them later);
//   - internal columns are hidden;
//   - empty (null) columns are left out, as missing fields were before.
const INTERNAL = new Set(["dedupeKey", "isActiveApplication", "deletedAt", "searchTokens", "version", "passwordHash", "failedLogins", "lockedUntil"]);
const KEEP_ID_SUFFIX = new Set(["id", "requestId", "photoId"]);

function toPublic(row) {
  if (!row) return row;
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    if (INTERNAL.has(k) || v === null || v === undefined) continue;
    const key = k.endsWith("Id") && !KEEP_ID_SUFFIX.has(k) ? k.slice(0, -2) : k;
    out[key] = v;
  }
  return out;
}

// Kept for older callers: same as toPublic.
const cleanTransform = (_doc, ret) => toPublic(ret);

module.exports = { toPublic, cleanTransform };
