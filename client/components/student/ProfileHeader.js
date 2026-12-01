import { useRef, useState } from "react";
import Chips from "../common/Chips";
import Link from "next/link";
import { Avatar, ConfirmDialog, Dialog } from "../common";
import ActionMenu from "../common/ActionMenu";
import Icon from "../common/Icon";
import { api } from "../../services/api";
import { STUDENT_STATUS, ageFrom, classLabel, fullName, money, humanize } from "../../constants";
import { useAuth } from "../../context/auth";
import PhotoCropper from "../common/PhotoCropper";

const STATUSES = ["active", "inactive", "transferred", "withdrawn", "graduated"];
// Status chip colours (a dot and a soft background).
const STATUS_CHIP = {
  active: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
  inactive: "bg-slate-100 text-slate-600 border-slate-200",
  transferred: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
  withdrawn: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
  graduated: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30",
};
const gradeChip = (g = "") => (g.startsWith("A") ? "bg-emerald-100 text-emerald-700" : g.startsWith("B") ? "bg-sky-100 text-sky-700" : g.startsWith("C") ? "bg-amber-100 text-amber-700" : "bg-rose-100 text-rose-700");
const DOT = { active: "bg-emerald-500", inactive: "bg-slate-400", transferred: "bg-amber-500", withdrawn: "bg-rose-500", graduated: "bg-indigo-500" };

export default function ProfileHeader({ student, attendance, results, fees, onChange, onDeleted }) {
  const { can } = useAuth();
  const shared = Boolean(student.sharedAccess);
  const canManage = !shared && can("students.manage");
  const canPhoto = !shared && can("students.photo");
  const fileRef = useRef(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState(null);
  const [dialog, setDialog] = useState(null); // "status" | "delete" | "photo"
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState(student.status);

  const [cropping, setCropping] = useState(null);
  // A chosen photo is cropped first, then uploaded.
  const choose = (file) => {
    if (!file) return;
    setPhotoError(null);
    if (fileRef.current) fileRef.current.value = "";
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError("Photos must be 5 MB or smaller.");
      return;
    }
    setCropping(file);
  };
  const upload = async (file) => {
    setCropping(null);
    setPhotoBusy(true);
    try {
      const res = await api.students.uploadPhoto(student.id, file);
      onChange(res.data, "Photo updated");
    } catch (err) {
      setPhotoError(err.message);
    } finally {
      setPhotoBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const run = async (fn) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      setDialog(null);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const latest = results?.[0];
  const age = ageFrom(student.dateOfBirth);

  return (
    <section className="relative overflow-hidden bg-white rounded-2xl border border-slate-200 p-4 pt-12 sm:p-5 shadow-[0_2px_12px_rgba(15,23,42,0.06)] sm:shadow-none">
      {/* Phones: a blue wave banner behind the photo. */}
      <div className="profile-banner sm:hidden absolute inset-x-0 top-0 h-24" aria-hidden="true">
        <svg className="absolute inset-0 w-full h-full" viewBox="0 0 400 96" preserveAspectRatio="none">
          <path d="M0 60c60-40 120-50 190-20s130 30 210-10V0H0z" fill="#fff" fillOpacity="0.18" />
          <path d="M0 96V74c70-30 150-34 220-6s120 20 180-10v38z" fill="#fff" fillOpacity="0.9" />
        </svg>
      </div>
      <div className="relative flex flex-col sm:flex-row gap-3 sm:gap-5 sm:items-center">
        <div className="relative self-center sm:self-auto rounded-full ring-4 ring-white shadow-lg sm:ring-0 sm:shadow-none">
          <Avatar student={student} size="w-24 h-24 sm:w-28 sm:h-28" text="text-3xl" />
          {canPhoto && <button
            className={`btn btn-circle btn-sm btn-primary absolute -bottom-1 -right-1 ${photoBusy ? "loading" : ""}`}
            aria-label={student.photoUrl ? "Change photo" : "Add photo"}
            onClick={() => (student.photoUrl ? setDialog("photo") : fileRef.current?.click())}
            disabled={photoBusy}
          >
            {!photoBusy && <Icon name="camera" className="w-4 h-4" />}
          </button>}
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic"
            className="hidden"
            aria-label="Choose a photo"
            data-testid="photo-input"
            onChange={(e) => choose(e.target.files?.[0])}
          />
        </div>
        <div className="min-w-0 flex-1 text-center sm:text-left">
          <h1 className="text-2xl font-bold sm:font-semibold text-slate-900">{fullName(student)}</h1>
          <p className="text-sm text-slate-500 mt-1">
            <span className="font-mono">{student.admissionNumber}</span> · {student.school?.name}
          </p>
          <p className="text-sm text-slate-600 mt-1">
            {classLabel(student.className)}
            {student.section ? ` – Section ${student.section}` : ""}
            {student.rollNumber ? ` · Roll ${student.rollNumber}` : ""}
            {age !== null ? ` · ${age} years` : ""}
          </p>
          <div className="mt-2 flex flex-wrap gap-2 justify-center sm:justify-start">
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-sm font-medium ${STATUS_CHIP[student.status] || STATUS_CHIP.inactive}`}>
              <span className={`w-2 h-2 rounded-full ${DOT[student.status] || DOT.inactive}`} aria-hidden="true" />{humanize(student.status)}
            </span>
            {student.bloodGroup && <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-3 py-0.5 text-sm font-medium text-slate-700 dark:bg-sky-500/10 dark:border-sky-500/30 dark:text-slate-200"><Icon name="drop" className="w-3.5 h-3.5 text-sky-600" />Blood {student.bloodGroup}</span>}
          </div>
        </div>
        {canManage && <div className="flex gap-1 justify-center items-center sm:self-start">
          <Link href={`/students/${student.id}/edit`}>
            <a className="btn btn-sm btn-primary gap-1"><Icon name="edit" className="w-4 h-4" />Edit</a>
          </Link>
          <ActionMenu items={[
            { label: "Change status", icon: "refresh", onClick: () => { setStatus(student.status); setDialog("status"); } },
            { label: "Delete", icon: "trash", danger: true, onClick: () => setDialog("delete") },
          ]} />
        </div>}
      </div>
      {photoError && <div className="alert alert-error mt-4 py-2" role="alert"><span>{photoError}</span></div>}
      {cropping && <PhotoCropper file={cropping} title="Student photo" onCancel={() => setCropping(null)} onDone={upload} />}

      <dl className="relative grid grid-cols-3 gap-2 mt-4 sm:mt-5 text-left sm:text-center">
        <div className="rounded-xl sm:rounded-lg bg-sky-50 dark:bg-sky-500/10 sm:bg-slate-50 p-2.5 sm:p-3">
          <Icon name="calendar" className="sm:hidden w-5 h-5 text-sky-600 mb-1" />
          <dt className="text-xs text-sky-700 dark:text-sky-300 sm:text-slate-500">Attendance</dt>
          <dd className={`text-base sm:text-lg font-semibold leading-tight ${attendance?.summary?.percentage < 75 ? "text-error" : "text-slate-900"}`}>
            {attendance?.summary?.percentage != null ? `${attendance.summary.percentage}%` : "—"}
          </dd>
        </div>
        <div className="rounded-xl sm:rounded-lg bg-violet-50 dark:bg-violet-500/10 sm:bg-slate-50 p-2.5 sm:p-3">
          <Icon name="barsSolid" className="sm:hidden w-5 h-5 text-violet-600 mb-1" />
          <dt className="text-xs text-violet-700 dark:text-violet-300 sm:text-slate-500 truncate">{latest ? latest.exam : "Latest result"}</dt>
          <dd className="text-base sm:text-lg font-semibold leading-tight text-slate-900">{latest ? <>{latest.percentage}% <span className={`rounded-full ${gradeChip(latest.grade)} px-1.5 text-sm sm:bg-transparent sm:px-0 sm:text-base sm:text-slate-500 font-semibold sm:font-medium`}>{latest.grade}</span></> : "—"}</dd>
        </div>
        <div className={`rounded-xl sm:rounded-lg ${fees?.summary?.balance ? "bg-rose-50 dark:bg-rose-500/10" : "bg-emerald-50 dark:bg-emerald-500/10"} sm:bg-slate-50 p-2.5 sm:p-3`}>
          <Icon name="wallet" className={`sm:hidden w-5 h-5 mb-1 ${fees?.summary?.balance ? "text-rose-500" : "text-emerald-600"}`} />
          <dt className="text-xs text-slate-600 dark:text-slate-300 sm:text-slate-500">Fees due</dt>
          <dd className={`text-base sm:text-lg font-semibold leading-tight ${fees?.summary?.overdue ? "text-error" : "text-slate-900"}`}>
            {fees ? (fees.summary.balance ? money(fees.summary.balance, fees.summary.currency, fees.summary.locale) : "Paid") : "—"}
          </dd>
        </div>
      </dl>

      {dialog === "photo" && (
        <Dialog title="Student photo" onClose={() => setDialog(null)}>
          <div className="flex flex-col gap-2">
            <button className="btn btn-primary" onClick={() => { setDialog(null); fileRef.current?.click(); }}>Choose a new photo</button>
            <button
              className={`btn btn-ghost text-error ${busy ? "loading" : ""}`}
              onClick={() => run(async () => { const res = await api.students.removePhoto(student.id); onChange(res.data, "Photo removed"); })}
            >
              Remove photo
            </button>
            {error && <div className="alert alert-error py-2"><span>{error.message}</span></div>}
          </div>
        </Dialog>
      )}
      {dialog === "status" && (
        <Dialog
          title="Change status"
          onClose={() => setDialog(null)}
          footer={
            <>
              <button className="btn btn-ghost" onClick={() => setDialog(null)}>Cancel</button>
              <button
                className={`btn btn-primary ${busy ? "loading" : ""}`}
                onClick={() => run(async () => { const res = await api.students.setStatus(student.id, status); onChange(res.data, `Status changed to ${status}`); })}
              >
                Save
              </button>
            </>
          }
        >
          <Chips label="Status" className="form-control"  value={status} onChange={(e) => setStatus(e.target.value)}>
              {STATUSES.map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
            </Chips>
          {error && <div className="alert alert-error mt-3 py-2"><span>{error.message}</span></div>}
        </Dialog>
      )}
      {dialog === "delete" && (
        <ConfirmDialog
          title={`Delete ${fullName(student)}?`}
          message="The student disappears from lists and search. Their record is kept in the database for history, and their roll number is freed."
          busy={busy}
          error={error}
          onClose={() => setDialog(null)}
          onConfirm={() => run(async () => { await api.students.remove(student.id); onDeleted(); })}
        />
      )}
    </section>
  );
}
