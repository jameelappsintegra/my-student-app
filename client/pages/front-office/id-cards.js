import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import { useForceLight } from "../../lib/preferences";
import { ErrorState, Loading } from "../../components/common";
import { api } from "../../services/api";
import { classLabel, formatDate } from "../../constants";

// Printable student ID cards (credit-card size, 8 to an A4 page).
export default function IdCards() {
  useForceLight();
  const router = useRouter();
  const { school, className, section } = router.query;
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    if (!school || !className) return;
    api.frontOffice.idCards({ school, className, ...(section ? { section } : {}) }).then((r) => setState({ data: r.data })).catch((error) => setState({ error }));
  }, [school, className, section]);
  if (state.loading) return <Loading />;
  if (state.error) return <div className="p-4"><ErrorState error={state.error} /></div>;
  const { school: sc, students } = state.data;
  return (
    <div className="min-h-screen bg-slate-100 print:bg-white py-6 px-4">
      <Head><title>{`ID cards · ${classLabel(className)}${section ? ` ${section}` : ""}`}</title></Head>
      <style>{"@media print { @page { margin: 8mm } .idc { break-inside: avoid } }"}</style>
      <div className="max-w-3xl mx-auto flex flex-wrap gap-2 mb-4 print:hidden">
        <button className="btn btn-sm" onClick={() => router.back()}>‹ Back</button>
        <button className="btn btn-sm btn-primary" onClick={() => window.print()} disabled={!students.length}>Print or save as PDF</button>
        <span className="text-sm text-slate-500 self-center">{students.length} cards</span>
      </div>
      {students.length === 0 ? <p className="max-w-3xl mx-auto text-sm text-slate-500">No active students in this class.</p> : (
        <div className="max-w-3xl mx-auto grid grid-cols-1 sm:grid-cols-2 gap-4 print:grid-cols-2 print:gap-3">
          {students.map((s) => (
            <article key={s.id} className="idc bg-white rounded-xl border border-slate-300 overflow-hidden" style={{ aspectRatio: "85.6 / 54" }}>
              <header className="bg-[#102B5C] text-white px-3 py-1.5" style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}>
                <p className="text-[13px] font-bold leading-tight truncate">{sc.name}</p>
                <p className="text-[9px] opacity-80 truncate">{[sc.address, sc.phone].filter(Boolean).join(" · ") || "Student identity card"}</p>
              </header>
              <div className="flex gap-3 p-2.5">
                <div className="w-[72px] h-[88px] border border-slate-300 rounded shrink-0 overflow-hidden grid place-items-center bg-slate-50">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {s.photoUrl ? <img src={s.photoUrl} alt={`Photo of ${s.name}`} className="w-full h-full object-cover" /> : <span className="text-[9px] text-slate-400">Photo</span>}
                </div>
                <dl className="text-[10.5px] leading-snug min-w-0 flex-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
                  <dt className="col-span-2 text-[13px] font-bold text-slate-900 truncate mb-0.5">{s.name}</dt>
                  <dt className="text-slate-500">Adm. no.</dt><dd className="font-mono truncate">{s.admissionNumber}</dd>
                  <dt className="text-slate-500">Class</dt><dd className="truncate">{classLabel(s.className)}{s.section ? ` ${s.section}` : ""}{s.rollNumber ? ` · Roll ${s.rollNumber}` : ""}</dd>
                  {s.dateOfBirth && <><dt className="text-slate-500">Born</dt><dd>{formatDate(s.dateOfBirth)}</dd></>}
                  {s.bloodGroup && <><dt className="text-slate-500">Blood</dt><dd className="font-semibold text-red-700">{s.bloodGroup}</dd></>}
                  {s.emergencyPhone && <><dt className="text-slate-500">Emergency</dt><dd className="font-semibold">{s.emergencyPhone}</dd></>}
                  <dt className="text-slate-500">Valid</dt><dd>{s.academicYear}</dd>
                </dl>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
