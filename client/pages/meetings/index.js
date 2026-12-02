import { useState } from "react";
import Layout from "../../components/layout/layout";
import Chips from "../../components/common/Chips";
import SchoolSelect from "../../components/forms/SchoolSelect";
import { Card, Dialog, EmptyState, ErrorState, Loading, NoAccess, Notice, PageHeader, useConfirm } from "../../components/common";
import useApi from "../../hooks/useApi";
import { useAuth } from "../../context/auth";
import { api } from "../../services/api";
import { errText } from "../../lib/errors";
import { todayIso } from "../../constants";

const day = (d) => new Date(d).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const clock = (d) => new Date(d).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });

// Slots grouped by day, then by teacher (for parents).
const byDay = (slots) => slots.reduce((m, s) => { const k = day(s.startsAt); (m[k] = m[k] || []).push(s); return m; }, {});

function OfferSlots({ onClose, onDone }) {
  const [f, setF] = useState({ school: "", date: todayIso(), start: "16:00", minutes: 10, count: 6, place: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const end = (() => {
    const [h, m] = f.start.split(":").map(Number);
    const t = h * 60 + m + Number(f.minutes) * Number(f.count);
    return `${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
  })();
  return (
    <Dialog title="Offer meeting slots" onClose={onClose} footer={<>
      <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
      <button className={`btn btn-primary ${busy ? "loading" : ""}`} disabled={busy || !f.school} onClick={async () => {
        setBusy(true); setError(null);
        try { onDone((await api.meetings.offer({ ...f, minutes: Number(f.minutes), count: Number(f.count), place: f.place.trim() })).message); } catch (e) { setError(errText(e)); } finally { setBusy(false); }
      }}>Offer {f.count} slots</button>
    </>}>
      <div className="space-y-3">
        <SchoolSelect value={f.school} onChange={(school) => setF((x) => ({ ...x, school }))} />
        <div className="grid grid-cols-2 gap-2">
          <label className="form-control"><span className="label-text mb-1">Date</span><input type="date" min={todayIso()} className="input input-bordered input-sm" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
          <label className="form-control"><span className="label-text mb-1">First slot at</span><input type="time" className="input input-bordered input-sm" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></label>
        </div>
        <Chips label="Each meeting" value={String(f.minutes)} onChange={(e) => setF({ ...f, minutes: e.target.value })} options={[[5, "5 min"], [10, "10 min"], [15, "15 min"], [20, "20 min"], [30, "30 min"]]} />
        <label className="form-control"><span className="label-text mb-1">Number of slots</span><input type="number" min="1" max="24" className="input input-bordered input-sm" value={f.count} onChange={(e) => setF({ ...f, count: e.target.value })} /></label>
        <label className="form-control"><span className="label-text mb-1">Where (optional)</span><input className="input input-bordered input-sm" placeholder="Class 5A room" value={f.place} onChange={(e) => setF({ ...f, place: e.target.value })} /></label>
        <p className="text-xs text-slate-500">Slots run from {f.start} to {end}. Parents of your classes can book one each.</p>
        {error && <div className="alert alert-error py-2" role="alert"><span>{error}</span></div>}
      </div>
    </Dialog>
  );
}

function Book({ slot, onClose, onDone }) {
  const { data: kids } = useApi(() => api.me.children(), []);
  const [student, setStudent] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const child = student || kids?.[0]?.id || "";
  return (
    <Dialog title={`Meet ${slot.teacher.name}`} onClose={onClose} footer={<>
      <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
      <button className={`btn btn-primary ${busy ? "loading" : ""}`} disabled={busy || !child} onClick={async () => {
        setBusy(true); setError(null);
        try { onDone((await api.meetings.book(slot.id, { student: child, note: note.trim() })).message); } catch (e) { setError(errText(e)); } finally { setBusy(false); }
      }}>Book</button>
    </>}>
      <p className="text-sm mb-3">{day(slot.startsAt)}, {clock(slot.startsAt)} · {slot.minutes} min{slot.place ? ` · ${slot.place}` : ""}</p>
      <div className="space-y-3">
        <Chips label="About" className="form-control" value={child} onChange={(e) => setStudent(e.target.value)} options={(kids || []).map((k) => [k.id, `${k.firstName} ${k.lastName}`])} />
        <label className="form-control"><span className="label-text mb-1">What would you like to discuss? (optional)</span><textarea className="textarea textarea-bordered" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        {error && <div className="alert alert-error py-2" role="alert"><span>{error}</span></div>}
      </div>
    </Dialog>
  );
}

export default function Meetings() {
  const { user, can } = useAuth();
  const isParent = user?.role === "parent";
  const host = can("meetings.host");
  const { data, loading, error, reload } = useApi(() => (isParent || host ? api.meetings.list() : Promise.resolve({ data: [] })), [isParent, host]);
  const [offering, setOffering] = useState(false);
  const [booking, setBooking] = useState(null);
  const [notice, setNotice] = useState(null);
  const [confirm, dialog] = useConfirm();
  if (user && !isParent && !host) return <Layout title="Parent meetings"><NoAccess /></Layout>;
  const done = (m) => { setNotice(m); setOffering(false); setBooking(null); reload(); };
  const cancel = async (s) => {
    const mine = isParent;
    if (!(await confirm({ title: mine ? "Cancel this booking?" : s.booked ? "Cancel this meeting?" : "Remove this slot?", message: s.booked && !mine ? `${s.parent} will be told.` : "", confirmLabel: "Yes, cancel", danger: true }))) return;
    try { done((await api.meetings.cancel(s.id)).message); } catch (e) { setNotice({ text: errText(e), tone: "error" }); }
  };
  const mineBooked = isParent ? (data || []).filter((s) => s.mine) : [];
  const list = isParent ? (data || []).filter((s) => !s.booked) : data || [];
  const groups = byDay(list);
  return (
    <Layout title="Parent meetings">
      {dialog}
      <PageHeader title="Parent meetings" subtitle={isParent ? "Book a time to meet your child's teacher." : "Offer times parents can book to meet you."}
        actions={host && <button className="btn btn-primary btn-sm" onClick={() => setOffering(true)}>+ Offer slots</button>} />
      <Notice message={notice} onDismiss={() => setNotice(null)} />
      {loading && !data ? <Loading /> : error ? <ErrorState error={error} onRetry={reload} /> : (
        <div className="space-y-3">
          {isParent && mineBooked.length > 0 && (
            <Card title="Your bookings">
              <ul className="divide-y divide-slate-100">
                {mineBooked.map((s) => (
                  <li key={s.id} className="py-2.5 flex flex-wrap items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium">{s.teacher.name}</p>
                      <p className="text-sm text-slate-600">{day(s.startsAt)}, {clock(s.startsAt)} · {s.minutes} min{s.place ? ` · ${s.place}` : ""}{s.student ? ` · about ${s.student.name}` : ""}</p>
                    </div>
                    <button className="btn btn-ghost btn-sm" onClick={() => cancel(s)}>Cancel</button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {list.length === 0 ? (
            <Card><EmptyState icon="meeting" title={isParent ? "No open slots" : "No upcoming slots"} message={isParent ? "When your child's teacher offers meeting times, they show here." : "Offer a run of slots, e.g. 4 pm, 10 minutes each."} /></Card>
          ) : Object.entries(groups).map(([d, slots]) => (
            <Card key={d} title={d}>
              <ul className={isParent ? "flex flex-wrap gap-2" : "divide-y divide-slate-100"}>
                {slots.map((s) => (isParent ? (
                  <li key={s.id}>
                    <button className="btn btn-outline btn-sm" onClick={() => setBooking(s)} aria-label={`Book ${clock(s.startsAt)} with ${s.teacher.name}`}>
                      {clock(s.startsAt)} <span className="font-normal text-xs opacity-70">{s.teacher.name}</span>
                    </button>
                  </li>
                ) : (
                  <li key={s.id} className="py-2.5 flex flex-wrap items-center gap-2">
                    <span className="w-20 font-medium tabular-nums">{clock(s.startsAt)}</span>
                    <span className="flex-1 min-w-0 text-sm">
                      {s.booked ? <><span className="font-medium">{s.parent}</span>{s.student ? ` · ${s.student.name}` : ""}{s.note ? <span className="block text-xs text-slate-500">“{s.note}”</span> : null}</> : <span className="text-slate-500">Open</span>}
                    </span>
                    <span className={`badge badge-sm ${s.booked ? "badge-success" : "badge-ghost"}`}>{s.booked ? "Booked" : "Free"}</span>
                    <button className="btn btn-ghost btn-xs" onClick={() => cancel(s)}>{s.booked ? "Cancel" : "Remove"}</button>
                  </li>
                )))}
              </ul>
            </Card>
          ))}
        </div>
      )}
      {offering && <OfferSlots onClose={() => setOffering(false)} onDone={done} />}
      {booking && <Book slot={booking} onClose={() => setBooking(null)} onDone={done} />}
    </Layout>
  );
}
