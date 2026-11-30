// Small helpers for "may this staff member work with this school?".
const ApiError = require("../utils/ApiError");
const { schoolIds, NOTHING, ALL } = require("../middleware/authorize");

// True for admins, principals of the school, and teachers assigned there.
const inSchool = (user, school) => {
  const ids = schoolIds(user);
  return ids === null || ids.includes(String(school));
};
function assertSchool(user, school, what = "school") {
  if (!inSchool(user, school)) throw ApiError.notFound(`${what[0].toUpperCase()}${what.slice(1)} not found`);
}
// Where-callback for rows with a school column (`col`) this staff user may
// see, optionally narrowed to one requested school.
function schoolFilter(user, requested, col = "schoolId") {
  const ids = schoolIds(user);
  if (requested) {
    if (ids !== null && !ids.includes(String(requested))) return NOTHING;
    return (b) => b.where(col, String(requested));
  }
  return ids === null ? ALL : (b) => b.whereIn(col, ids);
}

module.exports = { inSchool, assertSchool, schoolFilter };
