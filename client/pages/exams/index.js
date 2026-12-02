import { useEffect, useState } from "react";
import Link from "next/link";
import Layout from "../../components/layout/layout";
import Chips from "../../components/common/Chips";
import { Tabs } from "../../components/common/TabBar";
import ClassPicker from "../../components/forms/ClassPicker";
import { Card, Dialog, EmptyState, ErrorState, Loading, Notice, PageHeader, useConfirm } from "../../components/common";
import useApi from "../../hooks/useApi";
import { useAuth } from "../../context/auth";
import { api } from "../../services/api";
import { errText } from "../../lib/errors";
import { academicYearOptions, classLabel, formatDate } from "../../constants";

const blankPaper = () => ({ subject: "", date: "", startTime: "09:30", endTime: "12:30", room: "", maxMarks: 100 });

// Exam timetable: one paper per subject with date, time and room.
function ExamForm({ exam, onClose, onSaved }) {
  const [f, setF] = useState(() => exam
    ? { school: exam.school.id, className: exam.className, name: exam.name, academicYear: exam.academicYear, instructions: exam.instructions || "", papers: exam.papers.map((p) => ({ ...p, room: p.room || "" })) }
    : { school: "", className: "", name: "", academicYear: academicYearOptions()[0], instructions: "", papers: [blankPaper()] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const setPaper = (i, k, v) => setF((x) => ({ ...x, papers: x.papers.map((p, j) => (j === i ? { ...p, [k]: v } : p)) }));

  // Start from the class's subjects when it has some.
  useEffect(() => {
    if (exam || !f.school || !f.className) return;
    api.exams.subjects(f.school, f.className).then((r) => {
      if (r.data.length && f.papers.every((p) => !p.subject)) setF((x) => ({ ...x, papers: r.data.map((s) => ({ ...blankPaper(), subject: s.name, maxMarks: s.maxMarks })) }));
    }).catch(() => {});
  }, [f.school, f.className]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    setBusy(true); setError(null);
    try {
      const body = { ...f, instructions: f.instructions.trim(), papers: f.papers.map((p) => ({ ...p, room: p.room.trim(), maxMarks: Number(p.maxMarks) || 100 })) };
      const r = exam ? await api.exams.update(exam.id, body) : await api.exams.create(body);
      onSaved(r.message);
    } catch (err) { setError(errText(err)); } finally { setBusy(false); }
  };
  return (
    <Dialog title={exam ? `Edit ${exam.name}` : "New exam timetable"} onClose={onClose} footer={<>
      <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
      <button className={`btn btn-primary ${busy ? "loading" : ""}`} disabled={busy} onClick={save}>Save draft</button>
    </>}>
      <div className="space-y-3">
        {!exam && <ClassPicker value={{ school: f.school, className: f.className, section: "" }} onChange={(v) => setF({ ...f, school: v.school, className: v.className })} />}
        <div className="grid grid-cols-2 gap-2">
          <label className="form-control"><span className="label-text mb-1">Exam name</span><input className="input input-bordered input-sm" placeholder="Term 1" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <Chips label="Year" className="form-control" value={f.academicYear} onChange={(e) => setF({ ...f, academicYear: e.target.value })} options={academicYearOptions().map((y) => [y, y])} />
        </div>
        <div>
          <p className="label-text mb-1">Papers</p>
          <ul className="space-y-2">
            {f.papers.map((p, i) => (
              <li key={i} className="rounded-xl border border-slate-200 p-2 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
                <label className="form-control col-span-2"><span className="label-text text-xs">Subject</span><input className="input input-bordered input-sm" value={p.subject} onChange={(e) => setPaper(i, "subject", e.target.value)} /></label>
                <label className="form-control col-span-2 sm:col-span-1"><span className="label-text text-xs">Date</span><input type="date" className="input input-bordered input-sm" value={p.date} onChange={(e) => setPaper(i, "date", e.target.value)} /></label>
                <label className="form-control"><span className="label-text text-xs">Start</span><input type="time" className="input input-bordered input-sm" value={p.startTime} onChange={(e) => setPaper(i, "startTime", e.target.value)} /></label>
                <label className="form-control"><span className="label-text text-xs">End</span><input type="time" className="input input-bordered input-sm" value={p.endTime} onChange={(e) => setPaper(i, "endTime", e.target.value)} /></label>
                <div className="flex gap-1 items-end">
                  <label className="form-control flex-1"><span className="label-text text-xs">Room</span><input className="input input-bordered input-sm w-full" value={p.room} onChange={(e) => setPaper(i, "room", e.target.value)} /></label>
                  <button type="button" className="btn btn-ghost btn-sm btn-square" aria-label={`Remove ${p.subject || "paper"}`} disabled={f.papers.length === 1} onClick={() => setF({ ...f, papers: f.papers.filter((_, j) => j !== i) })}>✕</button>
                </div>
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => setF({ ...f, papers: [...f.papers, blankPaper()] })}>+ Add paper</button>
        </div>
        <label className="form-control"><span className="label-text mb-1">Instructions for students (optional)</span><textarea className="textarea textarea-bordered" rows={2} value={f.instructions} onChange={(e) => setF({ ...f, instructions: e.target.value })} placeholder="Reach 20 minutes early. Bring your hall ticket." /></label>
        {error && <div className="alert alert-error py-2" role="alert"><span>{error}</span></div>}
      </div>
    </Dialog>
  );
}

// Subjects of a class, with maximum marks and teacher.
function Subjects() {
  const [cls, setCls] = useState({ school: "", className: "", section: "" });
  const [rows, setRows] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setRows(null);
    if (cls.school && cls.className) api.exams.subjects(cls.school, cls.className).then((r) => setRows(r.data.map((s) => ({ name: s.name, maxMarks: s.maxMarks })))).catch((e) => setNotice({ text: errText(e), tone: "error" }));
  }, [cls.school, cls.className]);
  const save = async () => {
    setBusy(true);
    try {
      const r = await api.exams.saveSubjects({ school: cls.school, className: cls.className, subjects: rows.filter((s) => s.name.trim()).map((s) => ({ name: s.name.trim(), maxMarks: Number(s.maxMarks) || 100 })) });
      setNotice(r.message);
    } catch (e) { setNotice({ text: errText(e), tone: "error" }); } finally { setBusy(false); }
  };
  return (
    <Card>
      <Notice message={notice} onDismiss={() => setNotice(null)} />
      <ClassPicker value={cls} onChange={setCls} />
      {!cls.school || !cls.className ? <p className="text-sm text-slate-500 mt-3">Choose a class to list its subjects.</p> : !rows ? <Loading rows={2} /> : (
        <div className="mt-3 space-y-2">
          {rows.length === 0 && <p className="text-sm text-slate-500">No subjects yet.</p>}
          {rows.map((s, i) => (
            <div key={i} className="flex gap-2 items-center">
              <input className="input input-bordered input-sm flex-1" aria-label="Subject" value={s.name} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
              <input type="number" min="1" className="input input-bordered input-sm w-24" aria-label="Maximum marks" value={s.maxMarks} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, maxMarks: e.target.value } : x)))} />
              <button className="btn btn-ghost btn-sm btn-square" aria-label={`Remove ${s.name}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>✕</button>
            </div>
          ))}
          <div className="flex gap-2">
            <button className="btn btn-ghost btn-sm" onClick={() => setRows([...rows, { name: "", maxMarks: 100 }])}>+ Add subject</button>
            <button className={`btn btn-primary btn-sm ml-auto ${busy ? "loading" : ""}`} disabled={busy} onClick={save}>Save subjects</button>
          </div>
        </div>
      )}
    </Card>
  );
}

const time = (t) => {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};

function ExamCard({ exam, manage, onEdit, onChanged }) {
  const [confirm, dialog] = useConfirm();
  return (
    <Card>
      {dialog}
      <div className="flex flex-wrap items-start gap-2 mb-3">
        <div className="flex-1 min-w-0">
          <h2 className="font-semibold text-slate-900">{exam.name} · {classLabel(exam.className)}</h2>
          <p className="text-xs text-slate-500">{exam.school.name} · {exam.academicYear}</p>
        </div>
        <span className={`badge ${exam.status === "published" ? "badge-success" : "badge-warning"}`}>{exam.status === "published" ? "Published" : "Draft"}</span>
      </div>
      <ul className="divide-y divide-slate-100 text-sm">
        {exam.papers.map((p) => (
          <li key={p.subject} className="py-2 flex flex-wrap gap-x-3 justify-between">
            <span className="font-medium">{p.subject}</span>
            <span className="text-slate-600 tabular-nums">{formatDate(p.date)} · {time(p.startTime)}–{time(p.endTime)}{p.room ? ` · Room ${p.room}` : ""}</span>
          </li>
        ))}
      </ul>
      {exam.instructions && <p className="text-xs text-slate-500 mt-2 whitespace-pre-line">{exam.instructions}</p>}
      <div className="flex flex-wrap gap-2 mt-3">
        {(exam.status === "published" || manage) && <Link href={`/exams/${exam.id}/hall-tickets`}><a className="btn btn-sm btn-outline">Hall tickets</a></Link>}
        {manage && <button className="btn btn-sm btn-ghost" onClick={onEdit}>Edit</button>}
        {manage && exam.status !== "published" && (
          <button className="btn btn-sm btn-primary" onClick={async () => {
            if (!(await confirm({ title: `Publish ${exam.name}?`, message: "Parents and students of this class will see the timetable and be told.", confirmLabel: "Publish" }))) return;
            try { onChanged((await api.exams.publish(exam.id)).message); } catch (e) { onChanged({ text: errText(e), tone: "error" }); }
          }}>Publish</button>
        )}
        {manage && (
          <button className="btn btn-sm btn-ghost text-error ml-auto" onClick={async () => {
            if (!(await confirm({ title: `Delete ${exam.name}?`, message: "The timetable and its papers are removed.", confirmLabel: "Delete", danger: true }))) return;
            try { onChanged((await api.exams.remove(exam.id)).message); } catch (e) { onChanged({ text: errText(e), tone: "error" }); }
          }}>Delete</button>
        )}
      </div>
    </Card>
  );
}

export default function Exams() {
  const { can } = useAuth();
  const manage = can("exams.manage");
  const [tab, setTab] = useState("exams");
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState(null);
  const { data, loading, error, reload } = useApi(() => api.exams.list(), []);
  const done = (m) => { setNotice(m); setEditing(null); reload(); };
  return (
    <Layout title="Exams">
      <PageHeader title="Exams" subtitle={manage ? "Plan exam timetables, publish them to families and print hall tickets." : "Exam timetables and hall tickets."}
        actions={manage && tab === "exams" && <button className="btn btn-primary btn-sm" onClick={() => setEditing("new")}>+ New exam</button>} />
      <Notice message={notice} onDismiss={() => setNotice(null)} />
      {can("subjects.manage") && <Tabs label="Exam pages" className="mb-3" value={tab} onChange={setTab} tabs={[["exams", "Timetables", "calendar"], ["subjects", "Subjects", "book"]]} />}
      {tab === "subjects" ? <Subjects /> : loading && !data ? <Loading /> : error ? <ErrorState error={error} onRetry={reload} /> : data.length === 0 ? (
        <Card><EmptyState icon="exam" title="No exams yet" message={manage ? "Add an exam timetable, then publish it so families can see it." : "When the school publishes an exam timetable, it shows here."} /></Card>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {data.map((e) => <ExamCard key={e.id} exam={e} manage={manage} onEdit={() => setEditing(e)} onChanged={done} />)}
        </div>
      )}
      {editing && <ExamForm exam={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={done} />}
    </Layout>
  );
}
