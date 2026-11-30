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
          {data.map((s) => (
            <Card key={s.id}>
              <div className="flex justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-semibold text-slate-900">{s.name}</h2>
                  <p className="text-xs text-slate-500">{s.code} · {s.board}{s.city ? ` · ${s.city}` : ""}</p>
                </div>
                <div className="flex items-start gap-1 shrink-0">
                  {!s.active && <span className="badge badge-ghost badge-sm mt-1">Inactive</span>}
                  <ActionMenu label={`More actions for ${s.name}`} items={[
                    { label: "Edit", icon: "edit", onClick: () => setDialog({ kind: "edit", school: s }) },
                    { label: "Delete", icon: "trash", danger: true, onClick: () => { setDelError(null); setDialog({ kind: "delete", school: s }); } },
                  ]} />
                </div>
              </div>
              <p className="text-3xl font-semibold mt-3 tabular-nums">{s.activeStudents}</p>
              <p className="text-xs text-slate-500">active students</p>
              {s.principalName && <p className="text-sm text-slate-600 mt-2">Principal: {s.principalName}</p>}
              {s.phone && <p className="text-sm"><a className="link link-primary" href={`tel:${s.phone.replace(/\s/g, "")}`}>{s.phone}</a></p>}
              <Link href={`/students?school=${s.id}`}><a className="btn btn-sm btn-outline mt-4 gap-1">Students<Icon name="chevronRight" className="w-4 h-4" /></a></Link>
            </Card>
          ))}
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
