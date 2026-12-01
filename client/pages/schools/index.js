import { useState } from "react";
import Chips from "../../components/common/Chips";
import Link from "next/link";
import ActionMenu from "../../components/common/ActionMenu";
import Icon from "../../components/common/Icon";
import Layout from "../../components/layout/layout";
import { Card, ConfirmDialog, Dialog, EmptyState, ErrorState, Loading, NoAccess, Notice, PageHeader } from "../../components/common";
import { useAuth } from "../../context/auth";
import useApi from "../../hooks/useApi";
import { api, ApiError } from "../../services/api";
import { SCHOOL_BOARDS } from "../../constants";

const blank = { name: "", code: "", board: "State Board", address: "", city: "", phone: "", email: "", principalName: "", active: true };

function SchoolDialog({ school, onClose, onSaved }) {
  const [f, setF] = useState(school ? { ...blank, ...Object.fromEntries(Object.entries(school).filter(([k]) => k in blank).map(([k, v]) => [k, v ?? ""])) } : blank);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const input = (k, extra = {}) => (
    <label className="form-control" key={k}>
      <span className="label-text mb-1">{extra.label}</span>
      <input
        className={`input input-bordered ${errors[k] ? "input-error" : ""}`}
        value={f[k]}
        onChange={(e) => setF({ ...f, [k]: e.target.value })}
        {...(extra.props || {})}
      />
      {errors[k] && <span className="text-error text-xs mt-1">{errors[k]}</span>}
    </label>
  );
  const save = async () => {
    setBusy(true);
    setError(null);
    const body = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]));
    try {
      const res = school ? await api.schools.update(school.id, body) : await api.schools.create(body);
      onSaved(res.message);
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldErrors());
      setError(err);
      setBusy(false);
    }
  };
  return (
    <Dialog
      title={school ? `Edit ${school.name}` : "Add school"}
      onClose={onClose}
      footer={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className={`btn btn-primary ${busy ? "loading" : ""}`} onClick={save} disabled={busy}>Save</button></>}
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="sm:col-span-2">{input("name", { label: "School name *" })}</div>
        {input("code", { label: "Short code *", props: { maxLength: 8, autoCapitalize: "characters", placeholder: "GVPS" } })}
        <Chips label="Board" className="form-control"  value={f.board} onChange={(e) => setF({ ...f, board: e.target.value })}>
            {SCHOOL_BOARDS.map((b) => <option key={b}>{b}</option>)}
          </Chips>
        {input("principalName", { label: "Principal" })}
        {input("city", { label: "Town / city" })}
        <div className="sm:col-span-2">{input("address", { label: "Address" })}</div>
        {input("phone", { label: "Phone", props: { type: "tel" } })}
        {input("email", { label: "Email", props: { type: "email" } })}
        <label className="label cursor-pointer justify-start gap-3 sm:col-span-2">
          <input type="checkbox" className="toggle toggle-primary" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />
          <span className="label-text">Accepting new students</span>
        </label>
      </div>
      <p className="text-xs text-slate-500 mt-2">The short code starts every admission number (e.g. {f.code || "GVPS"}-2026-00001) and can&apos;t change once students exist.</p>
      {error && <div className="alert alert-error mt-3 py-2" role="alert"><span>{error.message}</span></div>}
    </Dialog>
  );
}

// Card colours on phones, one per school in turn.
const TONES = [
  { bar: "bg-emerald-500", tile: "bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300", pill: "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300", text: "text-emerald-500" },
  { bar: "bg-violet-500", tile: "bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300", pill: "bg-violet-50 text-violet-700 hover:bg-violet-100 dark:bg-violet-500/15 dark:text-violet-300", text: "text-violet-500" },
  { bar: "bg-amber-500", tile: "bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300", pill: "bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-500/15 dark:text-amber-300", text: "text-amber-500" },
  { bar: "bg-sky-500", tile: "bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300", pill: "bg-sky-50 text-sky-700 hover:bg-sky-100 dark:bg-sky-500/15 dark:text-sky-300", text: "text-sky-500" },
  { bar: "bg-rose-500", tile: "bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300", pill: "bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-500/15 dark:text-rose-300", text: "text-rose-500" },
];

export default function Schools() {
  const { can } = useAuth();
  const allowed = can("schools.manage");
  const { data, loading, error, reload } = useApi(() => (allowed ? api.schools.list({ limit: 100 }) : Promise.resolve({ data: [] })), [allowed]);
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [delError, setDelError] = useState(null);
  const done = (msg) => { setDialog(null); setNotice(msg); reload(); };

  if (!allowed) return <Layout title="Schools"><NoAccess /></Layout>;
  return (
    <Layout title="Schools">
      <PageHeader title="Schools" actions={<button className="btn btn-primary gap-1" onClick={() => setDialog({ kind: "edit" })}><Icon name="plus" className="w-4 h-4" />Add school</button>} />
      <Notice message={notice} onDismiss={() => setNotice(null)} />
      {loading && !data ? (
        <Loading />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : data.length === 0 ? (
        <Card><EmptyState title="No schools yet" message="Add your first school, then add students to it." /></Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((s, i) => {
            const tone = TONES[i % TONES.length];
            return (
              // Phones: coloured stripe, tinted icon, icon rows and a tinted
              // Students button. Wider screens keep the plain card.
              <section key={s.id} className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 pl-5 sm:p-5 shadow-[0_2px_10px_rgba(15,23,42,0.05)] sm:shadow-none">
                <span className={`sm:hidden absolute left-0 inset-y-0 w-1.5 ${tone.bar}`} aria-hidden="true" />
                <svg className={`sm:hidden pointer-events-none absolute -right-6 bottom-0 w-48 h-24 ${tone.text} opacity-[0.07]`} viewBox="0 0 200 100" aria-hidden="true">
                  <path d="M0 100c40-60 90-80 140-50s60 20 60 20v30z" fill="currentColor" />
                </svg>
                <div className="relative flex gap-3">
                  <span className={`sm:hidden w-14 h-14 shrink-0 rounded-2xl grid place-items-center ${tone.tile}`}>
                    <Icon name="schools" className="w-7 h-7" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="font-semibold text-slate-900 text-[17px] sm:text-base leading-snug">{s.name}</h2>
                        <p className="flex items-start gap-1 text-sm sm:text-xs text-slate-500 mt-0.5">
                          <Icon name="mapPin" className="sm:hidden w-4 h-4 mt-0.5 shrink-0 text-slate-400" />
                          <span className="min-w-0">{s.code} · {s.board}{s.city ? ` · ${s.city}` : ""}</span>
                        </p>
                      </div>
                      <div className="flex items-start gap-1 shrink-0">
                        {!s.active && <span className="badge badge-ghost badge-sm mt-1">Inactive</span>}
                        <ActionMenu label={`More actions for ${s.name}`} items={[
                          { label: "Edit", icon: "edit", onClick: () => setDialog({ kind: "edit", school: s }) },
                          { label: "Delete", icon: "trash", danger: true, onClick: () => { setDelError(null); setDialog({ kind: "delete", school: s }); } },
                        ]} />
                      </div>
                    </div>
                    <div className="mt-3 pt-3 border-t border-slate-100 sm:border-0 sm:pt-0 flex items-baseline gap-2 sm:block">
                      <p className="text-3xl font-bold sm:font-semibold tabular-nums text-slate-900">{s.activeStudents}</p>
                      <p className="text-sm sm:text-xs text-slate-600 sm:text-slate-500">Active students</p>
                    </div>
                    <div className="mt-3 pt-3 border-t border-slate-100 sm:border-0 sm:pt-0 sm:mt-2">
                      {s.principalName && <p className="flex items-start gap-2 text-sm text-slate-600"><Icon name="account" className="sm:hidden w-4 h-4 mt-0.5 shrink-0 text-slate-400" /><span className="min-w-0">Principal: {s.principalName}</span></p>}
                      <div className="mt-1 flex items-center justify-between gap-2 sm:block sm:mt-0">
                        {s.phone ? <p className="flex items-center gap-2 text-sm min-w-0"><Icon name="phone" className="sm:hidden w-4 h-4 shrink-0 text-slate-400" /><a className="link link-primary" href={`tel:${s.phone.replace(/\s/g, "")}`}>{s.phone}</a></p> : <span />}
                        <Link href={`/students?school=${s.id}`}>
                          <a className={`btn btn-sm shrink-0 gap-1.5 rounded-full border-0 px-4 ${tone.pill} sm:mt-4 sm:rounded-lg sm:border sm:border-slate-800 sm:bg-transparent sm:px-3 sm:text-slate-800 sm:hover:bg-slate-800 sm:hover:text-white`}>
                            <Icon name="students" className="sm:hidden w-4 h-4" />Students<Icon name="chevronRight" className="w-4 h-4" />
                          </a>
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}
      {dialog?.kind === "edit" && <SchoolDialog school={dialog.school} onClose={() => setDialog(null)} onSaved={done} />}
      {dialog?.kind === "delete" && (
        <ConfirmDialog
          title={`Delete ${dialog.school.name}?`}
          message="Only schools with no students or admissions can be deleted. For a school with records, edit it and turn off “Accepting new students” instead."
          busy={busy}
          error={delError}
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            setBusy(true);
            try { await api.schools.remove(dialog.school.id); done("School deleted"); } catch (err) { setDelError(err); } finally { setBusy(false); }
          }}
        />
      )}
    </Layout>
  );
}
