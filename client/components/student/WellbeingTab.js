import { useState } from "react";
import Chips from "../common/Chips";
import { Card, Details, Dialog, ErrorState, Loading, Notice, useConfirm } from "../common";
import useApi from "../../hooks/useApi";
import { useAuth } from "../../context/auth";
import { api } from "../../services/api";
import { errText } from "../../lib/errors";
import { formatDate, formatDateTime, todayIso } from "../../constants";

const KINDS = [["achievement", "Achievement"], ["positive", "Good news"], ["concern", "Concern"], ["incident", "Incident"]];
const KIND_TONE = { achievement: "badge-success", positive: "badge-info", concern: "badge-warning", incident: "badge-error" };

function HealthForm({ studentId, health, onClose, onSaved }) {
  const [f, setF] = useState({
    allergies: health?.allergies || "", conditions: health?.conditions || "", medications: health?.medications || "",
    doctorName: health?.doctorName || "", doctorPhone: health?.doctorPhone || "", notes: health?.notes || "",
    vaccinations: health?.vaccinations || [],
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const setVac = (i, k, v) => setF({ ...f, vaccinations: f.vaccinations.map((x, j) => (j === i ? { ...x, [k]: v } : x)) });
  return (
    <Dialog title="Health record" onClose={onClose} footer={<>
      <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
      <button className={`btn btn-primary ${busy ? "loading" : ""}`} disabled={busy} onClick={async () => {
        setBusy(true); setError(null);
        try {
          const body = { ...Object.fromEntries(Object.entries(f).filter(([k]) => k !== "vaccinations").map(([k, v]) => [k, v.trim()])), vaccinations: f.vaccinations.filter((v) => v.name.trim()).map((v) => ({ name: v.name.trim(), ...(v.date ? { date: v.date } : {}) })) };
          onSaved((await api.wellbeing.saveHealth(studentId, body)).message);
        } catch (e) { setError(errText(e)); } finally { setBusy(false); }
      }}>Save</button>
    </>}>
      <div className="space-y-2">
        <label className="form-control"><span className="label-text mb-1">Allergies</span><input className="input input-bordered input-sm" placeholder="Peanuts, dust…" value={f.allergies} onChange={set("allergies")} /></label>
        <label className="form-control"><span className="label-text mb-1">Medical conditions</span><input className="input input-bordered input-sm" placeholder="Asthma…" value={f.conditions} onChange={set("conditions")} /></label>
        <label className="form-control"><span className="label-text mb-1">Regular medicines</span><input className="input input-bordered input-sm" value={f.medications} onChange={set("medications")} /></label>
        <div className="grid grid-cols-2 gap-2">
          <label className="form-control"><span className="label-text mb-1">Family doctor</span><input className="input input-bordered input-sm" value={f.doctorName} onChange={set("doctorName")} /></label>
          <label className="form-control"><span className="label-text mb-1">Doctor&apos;s phone</span><input type="tel" className="input input-bordered input-sm" value={f.doctorPhone} onChange={set("doctorPhone")} /></label>
        </div>
        <div>
          <p className="label-text mb-1">Vaccinations</p>
          {f.vaccinations.map((v, i) => (
            <div key={i} className="flex gap-2 mb-1">
              <input className="input input-bordered input-sm flex-1" aria-label="Vaccine" value={v.name} onChange={(e) => setVac(i, "name", e.target.value)} />
              <input type="date" className="input input-bordered input-sm" aria-label="Date given" value={v.date || ""} onChange={(e) => setVac(i, "date", e.target.value)} />
              <button type="button" className="btn btn-ghost btn-sm btn-square" aria-label="Remove" onClick={() => setF({ ...f, vaccinations: f.vaccinations.filter((_, j) => j !== i) })}>✕</button>
            </div>
          ))}
          <button type="button" className="btn btn-ghost btn-xs" onClick={() => setF({ ...f, vaccinations: [...f.vaccinations, { name: "", date: "" }] })}>+ Add vaccination</button>
        </div>
        <label className="form-control"><span className="label-text mb-1">Other notes</span><textarea className="textarea textarea-bordered" rows={2} value={f.notes} onChange={set("notes")} /></label>
        {error && <div className="alert alert-error py-2" role="alert"><span>{error}</span></div>}
      </div>
    </Dialog>
  );
}

function NoteForm({ studentId, onClose, onSaved }) {
  const [f, setF] = useState({ kind: "achievement", title: "", details: "", date: todayIso(), shareWithParents: true });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  return (
    <Dialog title="Add a note" onClose={onClose} footer={<>
      <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
      <button className={`btn btn-primary ${busy ? "loading" : ""}`} disabled={busy} onClick={async () => {
        setBusy(true); setError(null);
        try { onSaved((await api.wellbeing.addNote(studentId, { ...f, title: f.title.trim(), details: f.details.trim() })).message); } catch (e) { setError(errText(e)); } finally { setBusy(false); }
      }}>Save</button>
    </>}>
      <div className="space-y-2">
        <Chips label="Kind" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} options={KINDS} />
        <label className="form-control"><span className="label-text mb-1">Title</span><input className="input input-bordered input-sm" placeholder="Won the inter-school quiz" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
        <label className="form-control"><span className="label-text mb-1">Date</span><input type="date" max={todayIso()} className="input input-bordered input-sm" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
        <label className="form-control"><span className="label-text mb-1">Details (optional)</span><textarea className="textarea textarea-bordered" rows={2} value={f.details} onChange={(e) => setF({ ...f, details: e.target.value })} /></label>
        <label className="label cursor-pointer justify-start gap-2"><input type="checkbox" className="checkbox checkbox-sm checkbox-primary" checked={f.shareWithParents} onChange={(e) => setF({ ...f, shareWithParents: e.target.checked })} /><span className="label-text">Share with parents (they are told)</span></label>
        {error && <div className="alert alert-error py-2" role="alert"><span>{error}</span></div>}
      </div>
    </Dialog>
  );
}

function VisitForm({ studentId, onClose, onSaved }) {
  const [f, setF] = useState({ complaint: "", action: "", sentHome: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  return (
    <Dialog title="Sick-room visit" onClose={onClose} footer={<>
      <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
      <button className={`btn btn-primary ${busy ? "loading" : ""}`} disabled={busy} onClick={async () => {
        setBusy(true); setError(null);
        try { onSaved((await api.wellbeing.addVisit(studentId, { ...f, complaint: f.complaint.trim(), action: f.action.trim() })).message); } catch (e) { setError(errText(e)); } finally { setBusy(false); }
      }}>Save and tell parents</button>
    </>}>
      <div className="space-y-2">
        <label className="form-control"><span className="label-text mb-1">What was wrong?</span><input className="input input-bordered input-sm" placeholder="Headache, fever 99°F" value={f.complaint} onChange={(e) => setF({ ...f, complaint: e.target.value })} /></label>
        <label className="form-control"><span className="label-text mb-1">What was done (optional)</span><input className="input input-bordered input-sm" placeholder="Rested 30 minutes, back to class" value={f.action} onChange={(e) => setF({ ...f, action: e.target.value })} /></label>
        <label className="label cursor-pointer justify-start gap-2"><input type="checkbox" className="checkbox checkbox-sm checkbox-primary" checked={f.sentHome} onChange={(e) => setF({ ...f, sentHome: e.target.checked })} /><span className="label-text">Sent home</span></label>
        {error && <div className="alert alert-error py-2" role="alert"><span>{error}</span></div>}
      </div>
    </Dialog>
  );
}

// Health record, behaviour notes and achievements, and sick-room visits.
export default function WellbeingTab({ studentId }) {
  const { user, can } = useAuth();
  const { data, loading, error, reload } = useApi(() => api.wellbeing.get(studentId), [studentId]);
  const [form, setForm] = useState(null);
  const [notice, setNotice] = useState(null);
  const [confirm, dialog] = useConfirm();
  if (loading && !data) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const h = data.health;
  const saved = (m) => { setForm(null); setNotice(m); reload(); };
  const family = ["parent", "student"].includes(user?.role);
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {dialog}
      <Notice message={notice} onDismiss={() => setNotice(null)} />
      <Card title="Health">
        {h ? (
          <>
            {(h.allergies || h.conditions) && (
              <div className="alert alert-warning py-2 mb-3 text-sm" role="note">
                <span>{[h.allergies && `Allergies: ${h.allergies}`, h.conditions && `Conditions: ${h.conditions}`].filter(Boolean).join(" · ")}</span>
              </div>
            )}
            <Details items={[
              ["Medicines", h.medications],
              ["Family doctor", h.doctorName ? `${h.doctorName}${h.doctorPhone ? ` · ${h.doctorPhone}` : ""}` : h.doctorPhone],
              ["Vaccinations", (h.vaccinations || []).map((v) => `${v.name}${v.date ? ` (${formatDate(v.date)})` : ""}`).join(", ")],
              ["Notes", h.notes],
            ]} />
            {h.updatedAt && <p className="text-xs text-slate-500 mt-3">Updated {formatDateTime(h.updatedAt)}</p>}
          </>
        ) : <p className="text-sm text-slate-500">No health details yet.{data.canEditHealth ? " Add allergies, conditions and the family doctor so the school can act fast." : ""}</p>}
        {data.canEditHealth && <button className="btn btn-outline btn-sm mt-3" onClick={() => setForm("health")}>{h ? "Edit" : "Add health details"}</button>}
      </Card>
      <Card title={family ? "From school" : "Behaviour and achievements"}>
        {data.canRecord && <button className="btn btn-primary btn-sm mb-3" onClick={() => setForm("note")}>+ Add a note</button>}
        {data.notes.length === 0 ? <p className="text-sm text-slate-500">Nothing recorded yet.</p> : (
          <ul className="divide-y divide-slate-100">
            {data.notes.map((n) => (
              <li key={n.id} className="py-2.5 flex gap-2 items-start">
                <div className="flex-1 min-w-0">
                  <p className="font-medium"><span className={`badge badge-sm mr-2 ${KIND_TONE[n.kind]}`}>{KINDS.find(([k]) => k === n.kind)?.[1]}</span>{n.title}</p>
                  {n.details && <p className="text-sm text-slate-600 mt-0.5">{n.details}</p>}
                  <p className="text-xs text-slate-500 mt-0.5">{formatDate(n.date)}{n.recordedBy ? ` · ${n.recordedBy}` : ""}{!family && !n.shareWithParents ? " · not shared with parents" : ""}</p>
                </div>
                {data.canRecord && (n.recordedById === user?.id || can("health.manage")) && (
                  <button className="btn btn-ghost btn-xs" aria-label={`Delete ${n.title}`} onClick={async () => {
                    if (!(await confirm({ title: "Delete this note?", confirmLabel: "Delete", danger: true }))) return;
                    try { setNotice((await api.wellbeing.removeNote(studentId, n.id)).message); reload(); } catch (e) { setNotice({ text: errText(e), tone: "error" }); }
                  }}>✕</button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Sick-room visits" className="md:col-span-2">
        {data.canRecord && <button className="btn btn-outline btn-sm mb-3" onClick={() => setForm("visit")}>+ Record a visit</button>}
        {data.visits.length === 0 ? <p className="text-sm text-slate-500">No visits recorded.</p> : (
          <ul className="divide-y divide-slate-100">
            {data.visits.map((v) => (
              <li key={v.id} className="py-2">
                <p className="text-sm"><span className="font-medium">{v.complaint}</span>{v.action ? ` · ${v.action}` : ""}{v.sentHome && <span className="badge badge-warning badge-sm ml-2">Sent home</span>}</p>
                <p className="text-xs text-slate-500">{formatDateTime(v.at)}{v.recordedBy ? ` · ${v.recordedBy}` : ""}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {form === "health" && <HealthForm studentId={studentId} health={h} onClose={() => setForm(null)} onSaved={saved} />}
      {form === "note" && <NoteForm studentId={studentId} onClose={() => setForm(null)} onSaved={saved} />}
      {form === "visit" && <VisitForm studentId={studentId} onClose={() => setForm(null)} onSaved={saved} />}
    </div>
  );
}
