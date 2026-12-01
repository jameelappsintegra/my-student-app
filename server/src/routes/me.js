// The signed-in teacher's classes and parent's children.
const { SHARE_SCOPES } = require("../domain");
const router = require("express").Router();
const db = require("../db");
const { studentPublic } = require("../domain");
const records = require("../services/recordsService");
const h = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");
const { photoUpload } = require("../middleware/upload");
const userPhotos = require("../services/userPhotoService");

// Everyone can set or remove their own profile photo.
router.put("/photo", photoUpload, h(async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'Choose a photo to upload (form field "photo").' });
  const user = await userPhotos.setUserPhoto(req.user.id, req.file.buffer);
  req.log.info({ event: "user.photo.set", userId: user.id }, "Profile photo updated");
  return sendSuccess(res, { message: "Your photo was updated", data: user });
}));
router.delete("/photo", h(async (req, res) => {
  const user = await userPhotos.removeUserPhoto(req.user.id);
  sendSuccess(res, { message: "Your photo was removed", data: user });
}));

const { getSettings, todayIn } = require("../services/schoolSettings");
// Today in the school's time zone, as a UTC-midnight date.
const today = async (school) => new Date(`${todayIn((await getSettings(school)).timezone)}T00:00:00.000Z`);

router.get("/classes", h(async (req, res) => {
  const list = req.user.role === "teacher" ? req.user.assignments || [] : [];
  const schools = list.length ? await db("schools").whereIn("id", list.map((a) => String(a.school))).select("id", "name", "code") : [];
  const byId = new Map(schools.map((s) => [s.id, s]));
  const data = await Promise.all(
    list.map(async (a) => {
      const ids = (await db("students").where({ schoolId: String(a.school), className: a.className, status: "active" }).whereNull("deletedAt").modify((q) => { if (a.section) q.where({ section: a.section }); }).select("id")).map((s) => s.id);
      const marked = ids.length ? (await db("attendance").whereIn("studentId", ids).where({ date: await today(a.school) }).count({ n: "*" }))[0].n : 0;
      const s = byId.get(String(a.school));
      return { school: { id: String(a.school), name: s?.name, code: s?.code }, className: a.className, section: a.section || null, students: ids.length, markedToday: marked };
    })
  );
  sendSuccess(res, { message: "Your classes", data });
}));

router.get("/shared", h(async (req, res) => {
  const rows = await db("accessShares as a")
    .join("students as s", "s.id", "a.studentId")
    .leftJoin("schools as sc", "sc.id", "s.schoolId")
    .where({ "a.requesterId": req.user.id, "a.status": "approved" })
    .where("a.expiresAt", ">", new Date())
    .whereNull("s.deletedAt")
    .orderBy("a.expiresAt")
    .select("a.id as shareId", "a.scopes", "a.expiresAt as shareExpiresAt", "s.id", "s.admissionNumber", "s.firstName", "s.lastName", "s.className", "s.section", "s.photoId", "s.photoUpdatedAt", "s.schoolId", "sc.name as schoolName", "sc.code as schoolCode");
  const data = rows.map(({ shareId, scopes, shareExpiresAt, schoolName, schoolCode, ...st }) => ({
    ...studentPublic(st, { id: st.schoolId, name: schoolName, code: schoolCode }),
    shareId,
    // Older requests could include fees; they are never shared.
    scopes: (scopes || []).filter((x) => SHARE_SCOPES.includes(x)),
    expiresAt: shareExpiresAt,
  }));
  sendSuccess(res, { message: "Shared with you", data });
}));

router.get("/children", h(async (req, res) => {
  const ids = require("../middleware/authorize").familyIds(req.user);
  const order = new Map(ids.map((id, i) => [String(id), i]));
  const kids = ids.length
    ? (await db("students as s").leftJoin("schools as sc", "sc.id", "s.schoolId").whereIn("s.id", ids).whereNull("s.deletedAt")
        .select("s.id", "s.admissionNumber", "s.firstName", "s.middleName", "s.lastName", "s.className", "s.section", "s.rollNumber", "s.schoolId", "s.photoId", "s.photoUpdatedAt", "s.status", "sc.name as schoolName", "sc.code as schoolCode"))
        .sort((a, b) => order.get(a.id) - order.get(b.id))
    : [];
  const data = await Promise.all(
    kids.map(async (k) => {
      const [attendance, results, fees] = await Promise.all([
        records.getAttendance(k.id, {}),
        records.listResults(k.id, { publishedOnly: true }),
        records.listFees(k.id),
      ]);
      return {
        ...studentPublic((({ schoolName, schoolCode, ...x }) => x)(k), { id: k.schoolId, name: k.schoolName, code: k.schoolCode }),
        attendance: attendance.summary,
        latestResult: results[0] ? { exam: results[0].exam, percentage: results[0].percentage, grade: results[0].grade } : null,
        fees: fees.summary,
      };
    })
  );
  sendSuccess(res, { message: "Your children", data });
}));

module.exports = router;
