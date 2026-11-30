import { useRef, useState } from "react";
import Chips from "../../components/common/Chips";
import ActionMenu from "../../components/common/ActionMenu";
import Icon from "../../components/common/Icon";
import Layout from "../../components/layout/layout";
import { Avatar, Card, ConfirmDialog, Dialog, EmptyState, ErrorState, Loading, NoAccess, Notice, PageHeader } from "../../components/common";
import useApi from "../../hooks/useApi";
import useSchools from "../../hooks/useSchools";
import { useAuth } from "../../context/auth";
import { api, ApiError } from "../../services/api";
import { CLASSES, classLabel, formatDateTime, ROLE_LABEL } from "../../constants";
import PhotoCropper from "../../components/common/PhotoCropper";

// Roles linked to whole schools.
const SCHOOL_LINKED = ["principal", "librarian", "schooladmin"];

const ROLES = [
  ["teacher", "Teachers"],
  ["principal", "Principals"],
  ["parent", "Parents"],
  ["student", "Students"],
  ["librarian", "Librarians"],
  ["schooladmin", "School admins"],
  ["admin", "Super admins"],
];
const ROLE_HELP = {
  admin: "Full access to every school: creates schools and user accounts, sees the audit log.",
  schooladmin: "Runs the school office for their school: admissions and enrolment, student records and fees. Can't create schools or user accounts.",
  principal: "Sees everything in their schools: dashboard, students, attendance, results, fees and reports. Approves record-sharing requests.",
  teacher: "Sees only their assigned classes. Marks attendance and enters marks.",
  parent: "Sees only their own children, read-only. Can update their child's photo.",
  librarian: "Runs the library of their school: catalogue, lending, returns, fines, reservations and reminders. Can find students to lend books but can't open their records.",
  student: "Sees their own record, published results, timetable and calendar. Hands in homework online.",
};

// Creates logins for every student in a class who has none, and shows the
// passwords once so the office can print or hand them out.
function BulkStudentLogins({ onClose, onSaved }) {
  const { schools } = useSchools();
  const [f, setF] = useState({ school: "", className: "", section: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const csv = () => {
    const rows = [["Name", "Section", "Roll", "Username", "Password"], ...result.created.map((r) => [r.name, r.section || "", r.rollNumber || "", r.username, r.password])];
    return `data:text/csv;charset=utf-8,${encodeURIComponent(rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n"))}`;
  };
  return (
    <Dialog
      title="Create student logins for a class"
      onClose={result ? () => onSaved(result.message) : onClose}
      footer={result ? (
        <>{result.created.length > 0 && <a className="btn btn-ghost" href={csv()} download="student-logins.csv">Download CSV</a>}<button className="btn btn-primary" onClick={() => onSaved(result.message)}>Done</button></>
      ) : (
        <><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className={`btn btn-primary ${busy ? "loading" : ""}`} disabled={busy || !f.school || !f.className} onClick={async () => {
          setBusy(true); setError(null);
          try { const r = await api.users.studentLogins({ ...f, section: f.section.trim() || undefined }); setResult({ ...r.data, message: r.message }); } catch (err) { setError(err); } finally { setBusy(false); }
        }}>Create logins</button></>
      )}
    >
      {!result ? (
        <>
          <p className="text-sm text-slate-500 mb-3">Each student without a login gets one. The username is their admission number; the password is random and shown only once.</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Chips className="select select-bordered select-sm" aria-label="School" value={f.school} onChange={(e) => setF({ ...f, school: e.target.value })}>
              <option value="">School…</option>
              {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Chips>
            <Chips className="select select-bordered select-sm" aria-label="Class" value={f.className} onChange={(e) => setF({ ...f, className: e.target.value })}>
              <option value="">Class…</option>
              {CLASSES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
            </Chips>
            <input className="input input-bordered input-sm" placeholder="Section (optional)" aria-label="Section" value={f.section} onChange={(e) => setF({ ...f, section: e.target.value })} />
          </div>
          {error && <div className="alert alert-error mt-3 py-2" role="alert"><span>{error.message}</span></div>}
        </>
      ) : (
        <>
          <div className="alert alert-warning py-2 mb-3" role="status"><span>{result.message}</span></div>
          {result.created.length > 0 && (
            <div className="xl:overflow-x-auto max-h-72 overflow-y-auto">
              <table className="table table-compact w-full text-sm table-stack">
                <thead><tr><th>Student</th><th>Username</th><th>Password</th></tr></thead>
                <tbody>{result.created.map((r) => <tr key={r.student}><td data-primary>{r.name}</td><td data-label="Username" className="font-mono">{r.username}</td><td data-label="Password" className="font-mono">{r.password}</td></tr>)}</tbody>
              </table>
            </div>
          )}
          {result.skipped > 0 && <p className="text-xs text-slate-500 mt-2">{result.skipped} students already had a login.</p>}
        </>
      )}
    </Dialog>
  );
}

function ChildPicker({ value, onChange }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const search = async (text) => {
    setQ(text);
    if (text.trim().length < 2) return setResults([]);
    try {
      setResults((await api.search(text.trim())).data);
    } catch {
      setResults([]);
    }
    return undefined;
  };
  return (
    <div>
      <ul className="flex flex-wrap gap-2 mb-2">
        {value.map((c) => (
          <li key={c.id} className="badge badge-lg gap-2">
            {c.name} <span className="text-xs opacity-70">{c.admissionNumber}</span>
            <button type="button" aria-label={`Remove ${c.name}`} onClick={() => onChange(value.filter((x) => x.id !== c.id))}>✕</button>
          </li>
        ))}
      </ul>
      <input className="input input-bordered input-sm w-full" placeholder="Search a child by name or admission number" value={q} onChange={(e) => search(e.target.value)} aria-label="Find child" />
      {results.length > 0 && (
        <ul className="border border-slate-200 rounded-lg mt-1 max-h-40 overflow-auto">
          {results.filter((r) => !value.some((v) => v.id === r.id)).map((r) => (
            <li key={r.id}>
              <button type="button" className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50" onClick={() => { onChange([...value, { id: r.id, name: `${r.firstName} ${r.lastName}`, admissionNumber: r.admissionNumber }]); setQ(""); setResults([]); }}>
                {r.firstName} {r.lastName} <span className="text-xs text-slate-500">{r.admissionNumber} · {classLabel(r.className)} {r.section || ""} · {r.school?.code}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function UserDialog({ user, role: initialRole, onClose, onSaved }) {
  const { schools } = useSchools();
  const isNew = !user;
  const [f, setF] = useState(() => ({
    role: user?.role || initialRole,
    name: user?.name || "",
    username: user?.username || "",
    password: "",
    phone: user?.phone || "",
    active: user?.active ?? true,
    assignments: (user?.assignments || []).map((a) => ({ school: a.school, className: a.className, section: a.section || "" })),
    schools: user?.schools || [],
    children: user?.childDetails || [],
    student: user?.studentDetails ? [user.studentDetails] : [],
    canImport: (user?.grants || []).includes("students.import"),
    canLibrary: (user?.grants || []).includes("library.manage"),
    canTransport: (user?.grants || []).includes("transport.manage"),
  }));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));

  const save = async () => {
    setBusy(true);
    setError(null);
    const body = { name: f.name.trim(), phone: f.phone.trim(), active: f.active };
    if (f.role === "teacher") body.assignments = f.assignments.filter((a) => a.school && a.className).map((a) => ({ ...a, section: a.section.trim() }));
    if (SCHOOL_LINKED.includes(f.role)) body.schools = f.schools;
    if (f.role === "parent") body.children = f.children.map((c) => c.id);
    if (f.role === "student" && isNew) body.student = f.student[0]?.id;
    if (f.role === "teacher" || f.role === "principal") {
      body.grants = [f.canImport && "students.import", f.role === "teacher" && f.canLibrary && "library.manage", f.role === "teacher" && f.canTransport && "transport.manage"].filter(Boolean);
    }
    try {
      const res = isNew
        ? await api.users.create({ ...body, role: f.role, username: f.username.trim(), password: f.password })
        : await api.users.update(user.id, body);
      onSaved(res.message);
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldErrors());
      setError(err);
      setBusy(false);
    }
  };

  const field = (k, label, props = {}) => (
    <label className="form-control" key={k}>
      <span className="label-text mb-1">{label}</span>
      <input className={`input input-bordered ${errors[k] ? "input-error" : ""}`} value={f[k]} onChange={(e) => set(k, e.target.value)} {...props} />
      {errors[k] && <span className="text-error text-xs mt-1">{errors[k]}</span>}
    </label>
  );

  return (
    <Dialog
      title={isNew ? `New ${ROLE_LABEL[f.role].toLowerCase()}` : `Edit ${user.name}`}
      onClose={onClose}
      footer={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className={`btn btn-primary ${busy ? "loading" : ""}`} onClick={save} disabled={busy}>Save</button></>}
    >
      <p className="text-sm text-slate-500 mb-3">{ROLE_HELP[f.role]}</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {field("name", "Full name")}
        {field("phone", "Phone", { type: "tel" })}
        {isNew && field("username", "Username", { autoCapitalize: "none", placeholder: "e.g. meera.k" })}
        {isNew && field("password", "Temporary password", { type: "text", placeholder: "At least 12 characters" })}
      </div>

      {f.role === "teacher" && (
        <div className="mt-4">
          <p className="font-medium text-sm mb-2">Classes taught</p>
          {f.assignments.map((a, i) => (
            <div key={i} className="grid grid-cols-[1fr_7rem_4rem_2rem] gap-2 mb-2">
              <Chips className="select select-bordered select-sm" aria-label="School" value={a.school} onChange={(e) => set("assignments", f.assignments.map((x, j) => (j === i ? { ...x, school: e.target.value } : x)))}>
                <option value="">School…</option>
                {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Chips>
              <Chips className="select select-bordered select-sm" aria-label="Class" value={a.className} onChange={(e) => set("assignments", f.assignments.map((x, j) => (j === i ? { ...x, className: e.target.value } : x)))}>
                <option value="">Class…</option>
                {CLASSES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
              </Chips>
              <input className="input input-bordered input-sm" aria-label="Section" placeholder="All" maxLength={5} value={a.section} onChange={(e) => set("assignments", f.assignments.map((x, j) => (j === i ? { ...x, section: e.target.value.replace(/[^A-Za-z]/g, "").toUpperCase() } : x)))} />
              <button type="button" className="btn btn-ghost btn-sm" aria-label="Remove class" onClick={() => set("assignments", f.assignments.filter((_, j) => j !== i))}><Icon name="x" className="w-4 h-4" /></button>
            </div>
          ))}
          <button type="button" className="btn btn-ghost btn-sm gap-1" onClick={() => set("assignments", [...f.assignments, { school: schools[0]?.id || "", className: "", section: "" }])}><Icon name="plus" className="w-4 h-4" />Add class</button>
          {errors.assignments && <p className="text-error text-xs">{errors.assignments}</p>}
        </div>
      )}
      {SCHOOL_LINKED.includes(f.role) && (
        <div className="mt-4">
          <p className="font-medium text-sm mb-2">{{ librarian: "Library of", schooladmin: "School office of" }[f.role] || "Schools they head"}</p>
          {schools.map((s) => (
            <label key={s.id} className="label cursor-pointer justify-start gap-3 py-1">
              <input type="checkbox" className="checkbox checkbox-sm checkbox-primary" checked={f.schools.includes(s.id)} onChange={(e) => set("schools", e.target.checked ? [...f.schools, s.id] : f.schools.filter((x) => x !== s.id))} />
              <span className="label-text">{s.name}</span>
            </label>
          ))}
        </div>
      )}
      {f.role === "parent" && (
        <div className="mt-4">
          <p className="font-medium text-sm mb-2">Children</p>
          <ChildPicker value={f.children} onChange={(v) => set("children", v)} />
          {errors.children && <p className="text-error text-xs">{errors.children}</p>}
        </div>
      )}
      {f.role === "student" && (
        <div className="mt-4">
          <p className="font-medium text-sm mb-2">Student record</p>
          {isNew ? <ChildPicker value={f.student} onChange={(v) => set("student", v.slice(-1))} /> : <p className="text-sm">{f.student[0]?.name} <span className="text-xs text-slate-500">{f.student[0]?.admissionNumber}</span></p>}
          {errors.student && <p className="text-error text-xs">{errors.student}</p>}
        </div>
      )}
      {f.role === "teacher" && (
        <>
          <label className="label cursor-pointer justify-start gap-3 mt-3">
            <input type="checkbox" className="toggle toggle-primary" checked={f.canLibrary} onChange={(e) => set("canLibrary", e.target.checked)} />
            <span className="label-text">Runs the library (lend books, collect fines)</span>
          </label>
          <label className="label cursor-pointer justify-start gap-3">
            <input type="checkbox" className="toggle toggle-primary" checked={f.canTransport} onChange={(e) => set("canTransport", e.target.checked)} />
            <span className="label-text">Manages school buses (routes and riders)</span>
          </label>
        </>
      )}
      {(f.role === "teacher" || f.role === "principal") && (
        <label className="label cursor-pointer justify-start gap-3 mt-3">
          <input type="checkbox" className="toggle toggle-primary" checked={f.canImport} onChange={(e) => set("canImport", e.target.checked)} />
          <span className="label-text">Can import students from CSV {f.role === "teacher" ? "(into their own classes)" : "(into their schools)"}</span>
        </label>
      )}
      {!isNew && (
        <label className="label cursor-pointer justify-start gap-3">
          <input type="checkbox" className="toggle toggle-success" checked={f.active} onChange={(e) => set("active", e.target.checked)} />
          <span className="label-text">Account active (turning this off signs them out at once)</span>
        </label>
      )}
      {error && <div className="alert alert-error mt-3 py-2" role="alert"><span>{error.message}</span></div>}
    </Dialog>
  );
}

function PasswordDialog({ user, onClose, onSaved }) {
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  return (
    <Dialog
      title={`Reset password for ${user.name}`}
      onClose={onClose}
      footer={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className={`btn btn-primary ${busy ? "loading" : ""}`} disabled={busy} onClick={async () => {
        setBusy(true); setError(null);
        try { const r = await api.users.resetPassword(user.id, pw); onSaved(r.message); } catch (err) { setError(err.errors?.[0] || err); setBusy(false); }
      }}>Reset password</button></>}
    >
      <label className="form-control">
        <span className="label-text mb-1">New temporary password (12+ characters)</span>
        <input className="input input-bordered" value={pw} onChange={(e) => setPw(e.target.value)} />
      </label>
      <p className="text-xs text-slate-500 mt-2">They are signed out everywhere. Give them the new password in person or by phone, and ask them to change it from My account.</p>
      {error && <div className="alert alert-error mt-3 py-2"><span>{error.message}</span></div>}
    </Dialog>
  );
}

export default function Users() {
  const { can, user: me } = useAuth();
  const [role, setRole] = useState("teacher");
  const { data, loading, error, reload } = useApi(() => (can("users.manage") ? api.users.list({ role }) : Promise.resolve({ data: [] })), [role]);
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [delError, setDelError] = useState(null);
  const fileRef = useRef(null);
  const [photoFor, setPhotoFor] = useState(null);
  const [cropping, setCropping] = useState(null);
  const done = (msg) => { setDialog(null); setNotice(msg); reload(); };

  if (!can("users.manage")) return <Layout title="Users"><NoAccess /></Layout>;
  return (
    <Layout title="Users">
      <PageHeader title="Users" actions={<>{role === "student" && <button className="btn btn-outline gap-1" onClick={() => setDialog({ kind: "bulk" })}><Icon name="users" className="w-4 h-4" />Logins for a class</button>}<button className="btn btn-primary gap-1" onClick={() => setDialog({ kind: "edit" })}><Icon name="userPlus" className="w-4 h-4" />New {ROLE_LABEL[role].toLowerCase()}</button></>} />
      <Notice message={notice} onDismiss={() => setNotice(null)} />
      <div className="mb-4">
        <div className="tabs tabs-boxed bg-white border border-slate-200 flex flex-wrap gap-1 sm:inline-flex" role="tablist">
          {ROLES.map(([k, label]) => (
            <button key={k} role="tab" aria-selected={role === k} className={`tab whitespace-nowrap ${role === k ? "tab-active" : ""}`} onClick={() => setRole(k)}>{label}</button>
          ))}
        </div>
      </div>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" aria-label="Choose photo" onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file || !photoFor) return;
        if (file.size > 5 * 1024 * 1024) { setNotice({ tone: "error", text: "Photos must be 5 MB or smaller." }); return; }
        setCropping(file);
      }} />
      {cropping && photoFor && <PhotoCropper file={cropping} title={`Photo of ${photoFor.name}`} onCancel={() => setCropping(null)} onDone={async (file) => {
        setCropping(null);
        try { await api.users.uploadPhoto(photoFor.id, file); setNotice(`Photo updated for ${photoFor.name}`); reload(); } catch (err) { setNotice({ tone: "error", text: err.message }); }
      }} />}
      {loading && !data ? (
        <Loading />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : data.length === 0 ? (
        <Card><EmptyState title={`No ${ROLE_LABEL[role].toLowerCase()}s yet`} message={ROLE_HELP[role]} /></Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {data.map((u) => (
            <Card key={u.id}>
              <div className="flex items-start gap-3">
                <button className="shrink-0" aria-label={`Change photo of ${u.name}`} onClick={() => { setPhotoFor(u); fileRef.current?.click(); }}>
                  <Avatar person={u} size="w-12 h-12" />
                </button>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-900 truncate">{u.name} {!u.active && <span className="badge badge-ghost badge-sm">Inactive</span>}</p>
                  <p className="text-xs text-slate-500">@{u.username}{u.phone ? ` · ${u.phone}` : ""}</p>
                  {u.assignments?.length > 0 && <p className="text-sm text-slate-600 mt-1">{u.assignments.map((a) => `${a.schoolCode} ${classLabel(a.className)}${a.section ? ` ${a.section}` : ""}`).join(", ")}</p>}
                  {u.schoolDetails?.length > 0 && <p className="text-sm text-slate-600 mt-1">{u.schoolDetails.map((s) => s.name).join(", ")}</p>}
                  {u.childDetails?.length > 0 && <p className="text-sm text-slate-600 mt-1">Children: {u.childDetails.map((c) => c.name).join(", ")}</p>}
                  {u.studentDetails && <p className="text-sm text-slate-600 mt-1">{u.studentDetails.admissionNumber} · {classLabel(u.studentDetails.className)} {u.studentDetails.section || ""} · {u.studentDetails.school}</p>}
                  <div className="flex flex-wrap gap-1">
                    {u.grants?.includes("students.import") && <span className="badge badge-primary badge-outline badge-sm mt-1">Can import students</span>}
                    {u.grants?.includes("library.manage") && <span className="badge badge-primary badge-outline badge-sm mt-1">Librarian</span>}
                    {u.grants?.includes("transport.manage") && <span className="badge badge-primary badge-outline badge-sm mt-1">Transport</span>}
                  </div>
                  {u.lastLoginAt && <p className="text-xs text-slate-500 mt-1">Last sign-in {formatDateTime(u.lastLoginAt)}</p>}
                </div>
                <ActionMenu label={`More actions for ${u.name}`} items={[
                  { label: "Edit", icon: "edit", onClick: () => setDialog({ kind: "edit", user: u }) },
                  { label: "Reset password", icon: "lock", onClick: () => setDialog({ kind: "password", user: u }) },
                  u.id !== me?.id && { label: "Delete", icon: "trash", danger: true, onClick: () => { setDelError(null); setDialog({ kind: "delete", user: u }); } },
                ]} />
              </div>
            </Card>
          ))}
        </div>
      )}
      {dialog?.kind === "edit" && <UserDialog user={dialog.user} role={role} onClose={() => setDialog(null)} onSaved={done} />}
      {dialog?.kind === "bulk" && <BulkStudentLogins onClose={() => setDialog(null)} onSaved={done} />}
      {dialog?.kind === "password" && <PasswordDialog user={dialog.user} onClose={() => setDialog(null)} onSaved={done} />}
      {dialog?.kind === "delete" && (
        <ConfirmDialog
          title={`Delete ${dialog.user.name}'s account?`}
          message="They lose access immediately. To keep their history, turn the account off from Edit instead."
          busy={busy} error={delError} onClose={() => setDialog(null)}
          onConfirm={async () => { setBusy(true); try { await api.users.remove(dialog.user.id); done("Account deleted"); } catch (err) { setDelError(err); } finally { setBusy(false); } }}
        />
      )}
    </Layout>
  );
}
