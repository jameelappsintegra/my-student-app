import { useState } from "react";
import Layout from "../../components/layout/layout";
import Chips from "../../components/common/Chips";
import SchoolSelect from "../../components/forms/SchoolSelect";
import { Card, Dialog, EmptyState, ErrorState, Loading, NoAccess, Notice, PageHeader } from "../../components/common";
import useApi from "../../hooks/useApi";
import { useAuth } from "../../context/auth";
import { api } from "../../services/api";
import { errText } from "../../lib/errors";
import { CLASSES, classLabel, formatDate, formatDateTime, humanize, todayIso } from "../../constants";

const STATUSES = ["new", "contacted", "visited", "applied", "closed"];
const TONE = { new: "badge-info", contacted: "badge-primary", visited: "badge-secondary", applied: "badge-success", closed: "badge-ghost" };

function NewEnquiry({ school, onClose, onDone }) {
  const [f, setF] = useState({ school, childName: "", parentName: "", phone: "", email: "", classWanted: "", source: "", followUpOn: todayIso(), note: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <Dialog title="New enquiry" onClose={onClose} footer={<>
      <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
      <button className={`btn btn-primary ${busy ? "loading" : ""}`} disabled={busy} onClick={async () => {
        setBusy(true); setError(null);
        try { onDone((await api.enquiries.create(Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()])))).message); } catch (e) { setError(errText(e)); } finally { setBusy(false); }
      }}>Save</button>
    </>}>
      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <label className="form-control"><span className="label-text mb-1">Child&apos;s name</span><input className="input input-bordered input-sm" value={f.childName} onChange={set("childName")} /></label>
          <Chips label="Class wanted" value={f.classWanted} onChange={set("classWanted")}><option value="">Select…</option>{CLASSES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}</Chips>
          <label className="form-control"><span className="label-text mb-1">Parent&apos;s name</span><input className="input input-bordered input-sm" value={f.parentName} onChange={set("parentName")} /></label>
          <label className="form-control"><span className="label-text mb-1">Phone</span><input type="tel" className="input input-bordered input-sm" value={f.phone} onChange={set("phone")} /></label>
          <label className="form-control"><span className="label-text mb-1">Email (optional)</span><input type="email" className="input input-bordered input-sm" value={f.email} onChange={set("email")} /></label>
          <label className="form-control"><span className="label-text mb-1">Heard about us</span><input className="input input-bordered input-sm" placeholder="Walk-in, friend, website…" value={f.source} onChange={set("source")} /></label>
        </div>
        <label className="form-control"><span className="label-text mb-1">Follow up on</span><input type="date" className="input input-bordered input-sm" value={f.followUpOn} onChange={set("followUpOn")} /></label>
        <label className="form-control"><span className="label-text mb-1">Note (optional)</span><textarea className="textarea textarea-bordered" rows={2} value={f.note} onChange={set("note")} /></label>
        {error && <div className="alert alert-error py-2" role="alert"><span>{error}</span></div>}
      </div>
    </Dialog>
  );
}

function Update({ enquiry, onClose, onDone }) {
  const [f, setF] = useState({ status: enquiry.status, followUpOn: enquiry.followUpOn || "", note: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  return (
    <Dialog title={enquiry.childName} onClose={onClose} footer={<>
      <button className="btn btn-ghost" onClick={onClose}>Close</button>
      <button className={`btn btn-primary ${busy ? "loading" : ""}`} disabled={busy} onClick={async () => {
        setBusy(true); setError(null);
        try { onDone((await api.enquiries.update(enquiry.id, { status: f.status, followUpOn: f.followUpOn, ...(f.note.trim() ? { note: f.note.trim() } : {}) })).message); } catch (e) { setError(errText(e)); } finally { setBusy(false); }
      }}>Save</button>
    </>}>
      <p className="text-sm text-slate-600 mb-3">{enquiry.parentName} · <a className="link" href={`tel:${enquiry.phone}`}>{enquiry.phone}</a>{enquiry.email ? ` · ${enquiry.email}` : ""} · {classLabel(enquiry.classWanted)}</p>
      <div className="space-y-3">
        <Chips label="Stage" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} options={STATUSES.map((s) => [s, humanize(s)])} />
        <label className="form-control"><span className="label-text mb-1">Next follow-up</span><input type="date" className="input input-bordered input-sm" value={f.followUpOn} onChange={(e) => setF({ ...f, followUpOn: e.target.value })} /></label>
        <label className="form-control"><span className="label-text mb-1">Add a note</span><textarea className="textarea textarea-bordered" rows={2} placeholder="Called; visiting on Saturday" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
        {(enquiry.notes || []).length > 0 && (
          <ol className="text-sm space-y-1 border-t border-slate-100 pt-2">
            {[...enquiry.notes].reverse().map((n, i) => <li key={i}><span className="text-xs text-slate-500">{formatDateTime(n.at)} · {n.by}:</span> {n.text}</li>)}
          </ol>
        )}
        {error && <div className="alert alert-error py-2" role="alert"><span>{error}</span></div>}
      </div>
    </Dialog>
  );
}

export default function Enquiries() {
  const { can } = useAuth();
  const [school, setSchool] = useState("");
  const [status, setStatus] = useState("");
  const [due, setDue] = useState(false);
  const { data, meta, loading, error, reload } = useApi(() => (school ? api.enquiries.list({ school, ...(status ? { status } : {}), ...(due ? { due: "1" } : {}) }) : Promise.resolve({ data: [] })), [school, status, due]);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState(null);
  const [notice, setNotice] = useState(null);
  if (!can("enquiries.manage")) return <Layout title="Enquiries"><NoAccess /></Layout>;
  const counts = meta?.counts || {};
  const done = (m) => { setNotice(m); setAdding(false); setOpen(null); reload(); };
  const today = todayIso();
  return (
    <Layout title="Enquiries">
      <PageHeader title="Admission enquiries" subtitle="Walk-ins and calls from families, followed up until they apply."
        actions={<button className="btn btn-primary btn-sm" disabled={!school} onClick={() => setAdding(true)}>+ New enquiry</button>} />
      <Notice message={notice} onDismiss={() => setNotice(null)} />
      <div className="mb-3 max-w-md"><SchoolSelect value={school} onChange={setSchool} /></div>
      <div className="flex flex-wrap gap-2 mb-3" role="group" aria-label="Stage">
        <button className={`btn btn-sm rounded-full ${!status && !due ? "btn-primary" : "btn-ghost bg-slate-100"}`} onClick={() => { setStatus(""); setDue(false); }}>All</button>
        <button className={`btn btn-sm rounded-full ${due ? "btn-primary" : "btn-ghost bg-slate-100"}`} onClick={() => { setDue(true); setStatus(""); }}>Follow up due</button>
        {STATUSES.map((s) => (
          <button key={s} className={`btn btn-sm rounded-full ${status === s ? "btn-primary" : "btn-ghost bg-slate-100"}`} onClick={() => { setStatus(s); setDue(false); }}>
            {humanize(s)} <span className="opacity-70 tabular-nums">{counts[s] || 0}</span>
          </button>
        ))}
      </div>
      <Card>
        {loading && !data ? <Loading /> : error ? <ErrorState error={error} onRetry={reload} /> : data.length === 0 ? <EmptyState icon="enquiry" title="No enquiries" message={due ? "No follow-ups due." : "Record walk-ins and calls so nobody is forgotten."} /> : (
          <ul className="divide-y divide-slate-100">
            {data.map((e) => (
              <li key={e.id}>
                <button type="button" className="w-full text-left py-2.5 flex flex-wrap items-center gap-2" onClick={() => setOpen(e)}>
                  <span className="flex-1 min-w-0">
                    <span className="block font-medium">{e.childName} <span className="text-xs text-slate-500">for {classLabel(e.classWanted)}</span></span>
                    <span className="block text-sm text-slate-600 truncate">{e.parentName} · {e.phone}{e.source ? ` · ${e.source}` : ""}</span>
                  </span>
                  {e.followUpOn && !["applied", "closed"].includes(e.status) && (
                    <span className={`text-xs ${e.followUpOn <= today ? "text-error font-medium" : "text-slate-500"}`}>Follow up {formatDate(e.followUpOn)}</span>
                  )}
                  <span className={`badge ${TONE[e.status]}`}>{humanize(e.status)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {adding && <NewEnquiry school={school} onClose={() => setAdding(false)} onDone={done} />}
      {open && <Update enquiry={open} onClose={() => setOpen(null)} onDone={done} />}
    </Layout>
  );
}
