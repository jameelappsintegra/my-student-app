import { useState } from "react";
import Link from "next/link";
import Layout from "../../components/layout/layout";
import { Tabs } from "../../components/common/TabBar";
import SchoolSelect from "../../components/forms/SchoolSelect";
import StudentPicker from "../../components/forms/StudentPicker";
import ClassPicker from "../../components/forms/ClassPicker";
import { Card, EmptyState, ErrorState, Loading, NoAccess, Notice, PageHeader } from "../../components/common";
import useApi from "../../hooks/useApi";
import { useAuth } from "../../context/auth";
import { api } from "../../services/api";
import { errText } from "../../lib/errors";
import { classLabel, todayIso } from "../../constants";

const clock = (d) => (d ? new Date(d).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true }) : "");

function Visitors({ school, date }) {
  const { data, meta, loading, error, reload } = useApi(() => (school ? api.frontOffice.visitors({ school, date }) : Promise.resolve({ data: [] })), [school, date]);
  const blank = { name: "", phone: "", purpose: "", meetingWith: "", badgeNumber: "" };
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const today = date === todayIso();
  return (
    <div className="grid gap-3 lg:grid-cols-3">
      <Notice message={notice} onDismiss={() => setNotice(null)} />
      {today && (
        <Card title="Sign a visitor in">
          <form className="space-y-2" onSubmit={async (e) => {
            e.preventDefault(); setBusy(true);
            try { const r = await api.frontOffice.addVisitor({ school, ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, String(v).trim()])) }); setF(blank); setNotice(r.message); reload(); }
            catch (err) { setNotice({ text: errText(err), tone: "error" }); } finally { setBusy(false); }
          }}>
            <label className="form-control"><span className="label-text mb-1">Name</span><input className="input input-bordered input-sm" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
            <label className="form-control"><span className="label-text mb-1">Phone</span><input type="tel" className="input input-bordered input-sm" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
            <label className="form-control"><span className="label-text mb-1">Purpose</span><input className="input input-bordered input-sm" placeholder="Meeting, delivery, interview…" value={f.purpose} onChange={(e) => setF({ ...f, purpose: e.target.value })} /></label>
            <div className="grid grid-cols-3 gap-2">
              <label className="form-control col-span-2"><span className="label-text mb-1">Meeting</span><input className="input input-bordered input-sm" placeholder="Principal" value={f.meetingWith} onChange={(e) => setF({ ...f, meetingWith: e.target.value })} /></label>
              <label className="form-control"><span className="label-text mb-1">Badge no.</span><input inputMode="numeric" className="input input-bordered input-sm" value={f.badgeNumber} onChange={(e) => setF({ ...f, badgeNumber: e.target.value.replace(/\D/g, "") })} /></label>
            </div>
            <button className={`btn btn-primary btn-sm w-full ${busy ? "loading" : ""}`} disabled={busy}>Sign in</button>
          </form>
        </Card>
      )}
      <Card className={today ? "lg:col-span-2" : "lg:col-span-3"}>
        {loading && !data ? <Loading /> : error ? <ErrorState error={error} onRetry={reload} /> : data.length === 0 ? <EmptyState icon="door" title="No visitors" message={today ? "Visitors signed in today show here." : "No visitors that day."} /> : (
          <>
            <p className="text-sm text-slate-600 mb-2">{data.length} visitors · <strong>{meta?.inside || 0} still inside</strong></p>
            <ul className="divide-y divide-slate-100">
              {data.map((v) => (
                <li key={v.id} className="py-2.5 flex flex-wrap items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium">{v.name}{v.badgeNumber ? <span className="badge badge-ghost badge-sm ml-2">Badge {v.badgeNumber}</span> : null}</p>
                    <p className="text-sm text-slate-600">{v.purpose}{v.meetingWith ? ` · meeting ${v.meetingWith}` : ""}{v.phone ? ` · ${v.phone}` : ""}</p>
                    <p className="text-xs text-slate-500">In {clock(v.inAt)}{v.outAt ? ` · out ${clock(v.outAt)}` : ""}</p>
                  </div>
                  {v.outAt ? <span className="badge badge-ghost">Left</span> : (
                    <button className="btn btn-outline btn-sm" onClick={async () => { try { setNotice((await api.frontOffice.signOut(v.id)).message); reload(); } catch (e) { setNotice({ text: errText(e), tone: "error" }); } }}>Sign out</button>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}

function GatePasses({ school, date }) {
  const { data, loading, error, reload } = useApi(() => (school ? api.frontOffice.gatePasses({ school, date }) : Promise.resolve({ data: [] })), [school, date]);
  const blank = { reason: "", collectedBy: "", relation: "", phone: "" };
  const [student, setStudent] = useState(null);
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  return (
    <div className="grid gap-3 lg:grid-cols-3">
      <Notice message={notice} onDismiss={() => setNotice(null)} />
      <Card title="Issue a gate pass">
        <form className="space-y-2" onSubmit={async (e) => {
          e.preventDefault(); setBusy(true);
          try { const r = await api.frontOffice.addGatePass({ student: student.id, ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()])) }); setF(blank); setStudent(null); setNotice(r.message); reload(); }
          catch (err) { setNotice({ text: errText(err), tone: "error" }); } finally { setBusy(false); }
        }}>
          <StudentPicker value={student} onChange={setStudent} school={school} />
          <label className="form-control"><span className="label-text mb-1">Reason</span><input className="input input-bordered input-sm" placeholder="Unwell, family function…" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="form-control"><span className="label-text mb-1">Collected by</span><input className="input input-bordered input-sm" value={f.collectedBy} onChange={(e) => setF({ ...f, collectedBy: e.target.value })} /></label>
            <label className="form-control"><span className="label-text mb-1">Relation</span><input className="input input-bordered input-sm" placeholder="Father" value={f.relation} onChange={(e) => setF({ ...f, relation: e.target.value })} /></label>
          </div>
          <label className="form-control"><span className="label-text mb-1">Their phone (optional)</span><input type="tel" className="input input-bordered input-sm" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
          <p className="text-xs text-slate-500">The child&apos;s parents are told straight away.</p>
          <button className={`btn btn-primary btn-sm w-full ${busy ? "loading" : ""}`} disabled={busy || !student}>Issue gate pass</button>
        </form>
      </Card>
      <Card className="lg:col-span-2">
        {loading && !data ? <Loading /> : error ? <ErrorState error={error} onRetry={reload} /> : data.length === 0 ? <EmptyState icon="door" title="No gate passes" message="Children who leave early are listed here." /> : (
          <ul className="divide-y divide-slate-100">
            {data.map((g) => (
              <li key={g.id} className="py-2.5">
                <p className="font-medium">{g.student.name} <span className="text-xs text-slate-500">{classLabel(g.student.className)} {g.student.section || ""} · {g.student.admissionNumber}</span></p>
                <p className="text-sm text-slate-600">{g.reason}</p>
                <p className="text-xs text-slate-500">Collected by {g.collectedBy} ({g.relation}){g.phone ? ` · ${g.phone}` : ""} · {clock(g.outAt)}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function IdCards() {
  const [cls, setCls] = useState({ school: "", className: "", section: "" });
  const ready = cls.school && cls.className;
  const q = new URLSearchParams({ school: cls.school, className: cls.className, ...(cls.section ? { section: cls.section } : {}) }).toString();
  return (
    <Card>
      <p className="text-sm text-slate-600 mb-3">Print ID cards for a class: photo, admission number, blood group and an emergency phone number.</p>
      <ClassPicker value={cls} onChange={setCls} />
      <Link href={ready ? `/front-office/id-cards?${q}` : "#"}>
        <a className={`btn btn-primary btn-sm mt-3 ${ready ? "" : "btn-disabled"}`} aria-disabled={!ready}>Open printable cards</a>
      </Link>
    </Card>
  );
}

export default function FrontOffice() {
  const { can } = useAuth();
  const [tab, setTab] = useState("visitors");
  const [school, setSchool] = useState("");
  const [date, setDate] = useState(todayIso());
  if (!can("frontoffice.manage")) return <Layout title="Front office"><NoAccess /></Layout>;
  return (
    <Layout title="Front office">
      <PageHeader title="Front office" subtitle="Visitor book, early pick-ups and ID cards." />
      <Tabs label="Front office" className="mb-3" value={tab} onChange={setTab} tabs={[["visitors", "Visitors", "door"], ["passes", "Gate passes", "leave"], ["cards", "ID cards", "idCard"]]} />
      {tab !== "cards" && (
        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-2 mb-3 items-end">
          <SchoolSelect value={school} onChange={setSchool} />
          <label className="form-control"><span className="label-text mb-1">Day</span><input type="date" max={todayIso()} className="input input-bordered input-sm" value={date} onChange={(e) => setDate(e.target.value || todayIso())} /></label>
        </div>
      )}
      {tab === "visitors" && <Visitors school={school} date={date} />}
      {tab === "passes" && <GatePasses school={school} date={date} />}
      {tab === "cards" && <IdCards />}
    </Layout>
  );
}

