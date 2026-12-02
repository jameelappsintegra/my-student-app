import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import { useForceLight } from "../../../lib/preferences";
import { ErrorState, Loading } from "../../../components/common";
import { useAuth } from "../../../context/auth";
import { api } from "../../../services/api";
import { classLabel, formatDate } from "../../../constants";

const time = (t) => {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};

// Printable hall tickets: one per student, two to an A4 page.
export default function HallTickets() {
  useForceLight();
  const router = useRouter();
  const { can } = useAuth();
  const { id } = router.query;
  const [section, setSection] = useState("");
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    if (!id) return;
    setState({ loading: true });
    api.exams.hallTickets(id, section ? { section } : undefined).then((r) => setState({ data: r.data })).catch((error) => setState({ error }));
  }, [id, section]);
  if (state.loading) return <Loading />;
  if (state.error) return <div className="p-4"><ErrorState error={state.error} /></div>;
  const { exam, students } = state.data;
  return (
    <div className="min-h-screen bg-slate-100 print:bg-white py-6 px-4">
      <Head><title>{`Hall tickets · ${exam.name}`}</title></Head>
      <style>{"@media print { @page { margin: 10mm } .ticket { break-inside: avoid } }"}</style>
      <div className="max-w-3xl mx-auto flex flex-wrap items-center gap-2 mb-4 print:hidden">
        <button className="btn btn-sm" onClick={() => router.back()}>‹ Back</button>
        <button className="btn btn-sm btn-primary" onClick={() => window.print()} disabled={!students.length}>Print or save as PDF</button>
        {can("exams.manage") && (
          <label className="flex items-center gap-2 text-sm ml-auto">Section
            <input className="input input-bordered input-sm w-20" value={section} onChange={(e) => setSection(e.target.value.replace(/[^A-Za-z]/g, "").toUpperCase())} placeholder="All" />
          </label>
        )}
      </div>
      {exam.status !== "published" && <p className="max-w-3xl mx-auto mb-3 text-sm text-warning print:hidden">Draft: families can&apos;t see this exam until it is published.</p>}
      {students.length === 0 ? <p className="max-w-3xl mx-auto text-sm text-slate-500">No students in this class{section ? ` section ${section}` : ""}.</p> : (
        <div className="max-w-3xl mx-auto space-y-4 print:space-y-6">
          {students.map((s) => (
            <article key={s.id} className="ticket bg-white border-2 border-slate-800 rounded-lg p-5">
              <header className="text-center border-b border-slate-300 pb-2 mb-3">
                <h1 className="text-lg font-bold uppercase tracking-wide">{exam.school.name}</h1>
                {exam.school.address && <p className="text-xs text-slate-600">{exam.school.address}</p>}
                <p className="text-sm font-semibold mt-1">Hall ticket · {exam.name} · {exam.academicYear}</p>
              </header>
              <div className="flex gap-4">
                <dl className="flex-1 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                  <dt className="text-slate-500">Name</dt><dd className="font-semibold">{s.name}</dd>
                  <dt className="text-slate-500">Admission no.</dt><dd className="font-mono">{s.admissionNumber}</dd>
                  <dt className="text-slate-500">Class</dt><dd>{classLabel(s.className)}{s.section ? ` ${s.section}` : ""}</dd>
                  {s.rollNumber && <><dt className="text-slate-500">Roll no.</dt><dd>{s.rollNumber}</dd></>}
                  {s.dateOfBirth && <><dt className="text-slate-500">Date of birth</dt><dd>{formatDate(s.dateOfBirth)}</dd></>}
                </dl>
                <div className="w-24 h-28 border border-slate-400 shrink-0 grid place-items-center overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {s.photoUrl ? <img src={s.photoUrl} alt={`Photo of ${s.name}`} className="w-full h-full object-cover" /> : <span className="text-[10px] text-slate-400 text-center px-1">Paste photo</span>}
                </div>
              </div>
              <table className="w-full text-sm mt-3 border border-slate-300">
                <thead className="bg-slate-50"><tr><th className="text-left p-1.5">Subject</th><th className="text-left p-1.5">Date</th><th className="text-left p-1.5">Time</th><th className="text-left p-1.5">Room</th><th className="p-1.5">Invigilator</th></tr></thead>
                <tbody>
                  {exam.papers.map((p) => (
                    <tr key={p.subject} className="border-t border-slate-200">
                      <td className="p-1.5">{p.subject}</td><td className="p-1.5 tabular-nums">{formatDate(p.date)}</td><td className="p-1.5 tabular-nums">{time(p.startTime)}–{time(p.endTime)}</td><td className="p-1.5">{p.room || "—"}</td><td className="p-1.5 w-24" />
                    </tr>
                  ))}
                </tbody>
              </table>
              {exam.instructions && <p className="text-xs text-slate-600 mt-2 whitespace-pre-line">{exam.instructions}</p>}
              <footer className="mt-8 flex justify-between text-xs text-slate-500">
                <span className="border-t border-slate-400 pt-1 px-3">Student&apos;s signature</span>
                <span className="border-t border-slate-400 pt-1 px-3">Principal</span>
              </footer>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
