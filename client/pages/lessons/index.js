import { useState } from "react";
import Layout from "../../components/layout/layout";
import Chips from "../../components/common/Chips";
import ClassPicker from "../../components/forms/ClassPicker";
import SchoolSelect from "../../components/forms/SchoolSelect";
import { Card, Dialog, EmptyState, ErrorState, Loading, NoAccess, Notice, PageHeader, useConfirm } from "../../components/common";
import useApi from "../../hooks/useApi";
import { useAuth } from "../../context/auth";
import { api } from "../../services/api";
import { errText } from "../../lib/errors";
import { classLabel, formatDate, todayIso } from "../../constants";

const TONE = { planned: "badge-ghost", done: "badge-success", skipped: "badge-warning" };
const addDays = (iso, n) => new Date(new Date(`${iso}T00:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);
// Monday of the week containing `iso`.
const monday = (iso) => { const d = new Date(`${iso}T00:00:00Z`).getUTCDay(); return addDays(iso, d === 0 ? -6 : 1 - d); };

function PlanLesson({ onClose, onDone }) {
  const [f, setF] = useState({ school: "", className: "", section: "", subject: "", topic: "", plannedOn: todayIso(), notes: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  return (
    <Dialog title="Plan a lesson" onClose={onClose} footer={<>
      <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
      <button className={`btn btn-primary ${busy ? "loading" : ""}`} disabled={busy} onClick={async () => {
        setBusy(true); setError(null);
        try { onDone((await api.lessons.create({ ...f, subject: f.subject.trim(), topic: f.topic.trim(), notes: f.notes.trim() })).message); } catch (e) { setError(errText(e)); } finally { setBusy(false); }
      }}>Save</button>
    </>}>
      <div className="space-y-2">
        <ClassPicker value={f} onChange={(v) => setF({ ...f, ...v })} />
        <div className="grid grid-cols-2 gap-2">
          <label className="form-control"><span className="label-text mb-1">Subject</span><input className="input input-bordered input-sm" value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></label>
          <label className="form-control"><span className="label-text mb-1">Date</span><input type="date" className="input input-bordered input-sm" value={f.plannedOn} onChange={(e) => setF({ ...f, plannedOn: e.target.value })} /></label>
        </div>
        <label className="form-control"><span className="label-text mb-1">Topic</span><input className="input input-bordered input-sm" placeholder="Chapter 4: Fractions" value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })} /></label>
        <label className="form-control"><span className="label-text mb-1">Notes (optional)</span><textarea className="textarea textarea-bordered" rows={2} placeholder="Activities, homework, resources" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></label>
        {error && <div className="alert alert-error py-2" role="alert"><span>{error}</span></div>}
      </div>
    </Dialog>
  );
}

export default function Lessons() {
  const { user, can } = useAuth();
  const [school, setSchool] = useState("");
  const [week, setWeek] = useState(monday(todayIso()));
  const [className, setClassName] = useState("");
  const { data, meta, loading, error, reload } = useApi(
    () => (school ? api.lessons.list({ school, from: week, to: addDays(week, 6), ...(className ? { className } : {}) }) : Promise.resolve({ data: [] })),
    [school, week, className],
  );
  const [planning, setPlanning] = useState(false);
  const [notice, setNotice] = useState(null);
  const [confirm, dialog] = useConfirm();
  if (!can("lessons.plan")) return <Layout title="Lesson plans"><NoAccess /></Layout>;
  const mark = async (l, status) => { try { setNotice((await api.lessons.update(l.id, { status })).message); reload(); } catch (e) { setNotice({ text: errText(e), tone: "error" }); } };
  const days = Array.from({ length: 6 }, (_, i) => addDays(week, i));
  const classes = [...new Set((data || []).map((l) => l.className))];
  return (
    <Layout title="Lesson plans">
      {dialog}
      <PageHeader title="Lesson plans" subtitle={user?.role === "teacher" ? "Plan the week's lessons and mark them done; the syllabus progress adds up." : "Lesson plans and syllabus progress across classes."}
        actions={<button className="btn btn-primary btn-sm" onClick={() => setPlanning(true)}>+ Plan a lesson</button>} />
      <Notice message={notice} onDismiss={() => setNotice(null)} />
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] items-end mb-3">
        <SchoolSelect value={school} onChange={setSchool} />
        <div className="flex items-center gap-1" role="group" aria-label="Week">
          <button className="btn btn-ghost btn-sm" onClick={() => setWeek(addDays(week, -7))} aria-label="Previous week">‹</button>
          <span className="text-sm font-medium tabular-nums px-1">{formatDate(week)} – {formatDate(addDays(week, 5))}</span>
          <button className="btn btn-ghost btn-sm" onClick={() => setWeek(addDays(week, 7))} aria-label="Next week">›</button>
          {week !== monday(todayIso()) && <button className="btn btn-ghost btn-xs" onClick={() => setWeek(monday(todayIso()))}>This week</button>}
        </div>
      </div>
      {classes.length > 1 && (
        <div className="mb-3"><Chips label="Class" value={className} onChange={(e) => setClassName(e.target.value)} options={[["", "All"], ...classes.map((c) => [c, classLabel(c)])]} /></div>
      )}
      {loading && !data ? <Loading /> : error ? <ErrorState error={error} onRetry={reload} /> : (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="space-y-3">
            {data.length === 0 ? <Card><EmptyState icon="lessons" title="Nothing planned this week" message="Plan lessons for your classes and mark them done as you teach them." /></Card> : days.map((d) => {
              const list = data.filter((l) => l.plannedOn === d);
              if (!list.length) return null;
              return (
                <Card key={d} title={new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" })}>
                  <ul className="divide-y divide-slate-100">
                    {list.map((l) => (
                      <li key={l.id} className="py-2 flex flex-wrap items-center gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium">{l.subject}: {l.topic}</p>
                          <p className="text-xs text-slate-500">{classLabel(l.className)}{l.section ? ` ${l.section}` : ""}{user?.role !== "teacher" ? ` · ${l.teacher}` : ""}{l.notes ? ` · ${l.notes}` : ""}</p>
                        </div>
                        <span className={`badge badge-sm ${TONE[l.status]}`}>{l.status === "done" ? "Done" : l.status === "skipped" ? "Skipped" : "Planned"}</span>
                        {l.status !== "done" && <button className="btn btn-success btn-xs" onClick={() => mark(l, "done")}>Done</button>}
                        {l.status === "planned" && <button className="btn btn-ghost btn-xs" onClick={() => mark(l, "skipped")}>Skip</button>}
                        {l.status !== "planned" && <button className="btn btn-ghost btn-xs" onClick={() => mark(l, "planned")}>Undo</button>}
                        {l.teacherId === user?.id && <button className="btn btn-ghost btn-xs text-error" aria-label={`Delete ${l.topic}`} onClick={async () => {
                          if (!(await confirm({ title: "Delete this lesson plan?", confirmLabel: "Delete", danger: true }))) return;
                          try { setNotice((await api.lessons.remove(l.id)).message); reload(); } catch (e) { setNotice({ text: errText(e), tone: "error" }); }
                        }}>✕</button>}
                      </li>
                    ))}
                  </ul>
                </Card>
              );
            })}
          </div>
          <Card title="This week's progress">
            {!(meta?.progress || []).length ? <p className="text-sm text-slate-500">No lessons planned.</p> : (
              <ul className="space-y-3">
                {meta.progress.map((p) => (
                  <li key={`${p.className}-${p.subject}`}>
                    <div className="flex justify-between text-sm"><span className="font-medium">{p.subject} <span className="text-xs text-slate-500">{classLabel(p.className)}</span></span><span className="tabular-nums">{p.done}/{p.total}</span></div>
                    <progress className="progress progress-primary w-full" value={p.done} max={p.total} aria-label={`${p.subject} ${p.done} of ${p.total} done`} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
      {planning && <PlanLesson onClose={() => setPlanning(false)} onDone={(m) => { setPlanning(false); setNotice(m); reload(); }} />}
    </Layout>
  );
}
