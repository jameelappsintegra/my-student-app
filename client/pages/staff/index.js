import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import Layout from "../../components/layout/layout";
import Chips from "../../components/common/Chips";
import { Tabs } from "../../components/common/TabBar";
import SchoolSelect from "../../components/forms/SchoolSelect";
import { Card, Dialog, EmptyState, ErrorState, Loading, NoAccess, Notice, PageHeader, StatTile } from "../../components/common";
import useApi from "../../hooks/useApi";
import { useAuth } from "../../context/auth";
import { api } from "../../services/api";
import { errText } from "../../lib/errors";
import { formatDate, humanize, money, todayIso } from "../../constants";

const STAFF = ["principal", "schooladmin", "teacher", "librarian"];
const MARKS = [["present", "Present"], ["absent", "Absent"], ["half_day", "Half day"], ["late", "Late"], ["leave", "Leave"]];
const LEAVE_TONE = { pending: "badge-warning", approved: "badge-success", rejected: "badge-error", cancelled: "badge-ghost" };
const thisMonth = () => todayIso().slice(0, 7);
const monthName = (m) => new Date(`${m}-01T00:00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" });

function RequestLeave({ schools, onClose, onDone }) {
  const [f, setF] = useState({ school: schools[0]?.id || "", from: todayIso(), to: todayIso(), kind: "casual", reason: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  return (
    <Dialog title="Ask for leave" onClose={onClose} footer={<>
      <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
      <button className={`btn btn-primary ${busy ? "loading" : ""}`} disabled={busy || !f.school} onClick={async () => {
        setBusy(true); setError(null);
        try { onDone((await api.staff.requestLeave({ ...f, reason: f.reason.trim() })).message); } catch (e) { setError(errText(e)); } finally { setBusy(false); }
      }}>Send request</button>
    </>}>
      <div className="space-y-3">
        {schools.length > 1 && <Chips label="School" value={f.school} onChange={(e) => setF({ ...f, school: e.target.value })} options={schools.map((s) => [s.id, s.name])} />}
        <Chips label="Kind" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} options={[["casual", "Casual"], ["sick", "Sick"], ["earned", "Earned"], ["unpaid", "Unpaid"]]} />
        <div className="grid grid-cols-2 gap-2">
          <label className="form-control"><span className="label-text mb-1">From</span><input type="date" className="input input-bordered input-sm" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value, to: e.target.value > f.to ? e.target.value : f.to })} /></label>
          <label className="form-control"><span className="label-text mb-1">To</span><input type="date" min={f.from} className="input input-bordered input-sm" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></label>
        </div>
        <label className="form-control"><span className="label-text mb-1">Reason</span><textarea className="textarea textarea-bordered" rows={2} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></label>
        {error && <div className="alert alert-error py-2" role="alert"><span>{error}</span></div>}
      </div>
    </Dialog>
  );
}

function Me() {
  const { data, loading, error, reload } = useApi(() => api.staff.me(), []);
  const [asking, setAsking] = useState(false);
  const [notice, setNotice] = useState(null);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const month = thisMonth();
  const mine = data.attendance.filter((a) => a.date.startsWith(month));
  const count = (s) => mine.filter((a) => a.status === s).length;
  return (
    <div className="space-y-3">
      <Notice message={notice} onDismiss={() => setNotice(null)} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile label="Present this month" value={count("present") + count("late")} icon="userCheck" />
        <StatTile label="Absent" value={count("absent")} hint={count("half_day") ? `${count("half_day")} half days` : undefined} icon="circleX" />
        <StatTile label="On leave" value={count("leave")} icon="leave" />
        <StatTile label="Pending requests" value={data.leave.filter((l) => l.status === "pending").length} icon="clock" />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Card title="My leave">
          <button className="btn btn-primary btn-sm mb-3" onClick={() => setAsking(true)} disabled={!data.schools.length}>+ Ask for leave</button>
          {data.leave.length === 0 ? <p className="text-sm text-slate-500">No leave requests.</p> : (
            <ul className="divide-y divide-slate-100">
              {data.leave.map((l) => (
                <li key={l.id} className="py-2 flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium">{formatDate(l.from)}{l.to !== l.from ? ` – ${formatDate(l.to)}` : ""} · {humanize(l.kind)}</p>
                    <p className="text-xs text-slate-500 truncate">{l.reason}{l.note ? ` · “${l.note}”` : ""}</p>
                  </div>
                  <span className={`badge badge-sm ${LEAVE_TONE[l.status]}`}>{humanize(l.status)}</span>
                  {l.status === "pending" && <button className="btn btn-ghost btn-xs" onClick={async () => { try { setNotice((await api.staff.cancelLeave(l.id)).message); reload(); } catch (e) { setNotice({ text: errText(e), tone: "error" }); } }}>Cancel</button>}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="My payslips">
          {data.payslips.length === 0 ? <p className="text-sm text-slate-500">No payslips yet.</p> : (
            <ul className="divide-y divide-slate-100">
              {data.payslips.map((p) => (
                <li key={p.id} className="py-2 flex items-center gap-2">
                  <span className="flex-1 text-sm font-medium">{monthName(p.month)}</span>
                  <span className="text-sm tabular-nums">{money(p.net)}</span>
                  <Link href={`/staff/payslip?id=${p.id}`}><a className="btn btn-ghost btn-xs">View</a></Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      {asking && <RequestLeave schools={data.schools} onClose={() => setAsking(false)} onDone={(m) => { setAsking(false); setNotice(m); reload(); }} />}
    </div>
  );
}

function Attendance({ school }) {
  const [date, setDate] = useState(todayIso());
  const { data, loading, error, reload } = useApi(() => (school ? api.staff.attendance({ school, date }) : Promise.resolve({ data: [] })), [school, date]);
  const [marks, setMarks] = useState({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  useEffect(() => { if (data) setMarks(Object.fromEntries(data.map((s) => [s.id, s.status || "present"]))); }, [data]);
  return (
    <Card>
      <Notice message={notice} onDismiss={() => setNotice(null)} />
      <label className="form-control max-w-xs mb-3"><span className="label-text mb-1">Day</span><input type="date" max={todayIso()} className="input input-bordered input-sm" value={date} onChange={(e) => setDate(e.target.value || todayIso())} /></label>
      {loading && !data ? <Loading /> : error ? <ErrorState error={error} onRetry={reload} /> : data.length === 0 ? <EmptyState icon="users" title="No staff" message="Staff accounts linked to this school show here." /> : (
        <>
          <ul className="divide-y divide-slate-100">
            {data.map((s) => (
              <li key={s.id} className="py-2 flex flex-wrap items-center gap-2">
                <span className="flex-1 min-w-[10rem]"><span className="font-medium">{s.name}</span> <span className="text-xs text-slate-500">{humanize(s.role)}</span>{!s.status && <span className="text-xs text-warning ml-2">not marked</span>}</span>
                <Chips label={<span className="sr-only">{s.name}</span>} value={marks[s.id] || "present"} onChange={(e) => setMarks({ ...marks, [s.id]: e.target.value })} options={MARKS} size="xs" />
              </li>
            ))}
          </ul>
          <button className={`btn btn-primary btn-sm mt-3 ${busy ? "loading" : ""}`} disabled={busy} onClick={async () => {
            setBusy(true);
            try { setNotice((await api.staff.saveAttendance({ school, date, marks: Object.entries(marks).map(([user, status]) => ({ user, status })) })).message); reload(); }
            catch (e) { setNotice({ text: errText(e), tone: "error" }); } finally { setBusy(false); }
          }}>Save attendance</button>
        </>
      )}
    </Card>
  );
}

function Leave({ school }) {
  const [status, setStatus] = useState("pending");
  const { data, loading, error, reload } = useApi(() => (school ? api.staff.leave({ school, ...(status ? { status } : {}) }) : Promise.resolve({ data: [] })), [school, status]);
  const [notice, setNotice] = useState(null);
  const decide = async (l, approve) => {
    try { setNotice((await api.staff.decideLeave(l.id, { approve })).message); reload(); } catch (e) { setNotice({ text: errText(e), tone: "error" }); }
  };
  return (
    <Card>
      <Notice message={notice} onDismiss={() => setNotice(null)} />
      <Chips label="Status" value={status} onChange={(e) => setStatus(e.target.value)} options={[["pending", "Pending"], ["approved", "Approved"], ["rejected", "Rejected"], ["", "All"]]} />
      {loading && !data ? <Loading /> : error ? <ErrorState error={error} onRetry={reload} /> : data.length === 0 ? <EmptyState title="No leave requests" message={status === "pending" ? "Nothing waiting for a decision." : ""} /> : (
        <ul className="divide-y divide-slate-100 mt-2">
          {data.map((l) => (
            <li key={l.id} className="py-2.5 flex flex-wrap items-center gap-2">
              <div className="flex-1 min-w-0">
                <p className="font-medium">{l.staff.name} <span className="text-xs text-slate-500">{humanize(l.staff.role)}</span></p>
                <p className="text-sm text-slate-600">{formatDate(l.from)}{l.to !== l.from ? ` – ${formatDate(l.to)}` : ""} · {humanize(l.kind)} · {l.reason}</p>
                {l.decidedBy && <p className="text-xs text-slate-500">{humanize(l.status)} by {l.decidedBy}</p>}
              </div>
              {l.status === "pending" ? (
                <>
                  <button className="btn btn-ghost btn-sm text-error" onClick={() => decide(l, false)}>Reject</button>
                  <button className="btn btn-success btn-sm" onClick={() => decide(l, true)}>Approve</button>
                </>
              ) : <span className={`badge ${LEAVE_TONE[l.status]}`}>{humanize(l.status)}</span>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Payroll({ school }) {
  const [month, setMonth] = useState(thisMonth());
  const salaries = useApi(() => (school ? api.staff.salaries(school) : Promise.resolve({ data: [] })), [school]);
  const slips = useApi(() => (school ? api.staff.payslips({ school, month }) : Promise.resolve({ data: [] })), [school, month]);
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Notice message={notice} onDismiss={() => setNotice(null)} />
      <Card title="Salaries (per month)">
        {salaries.loading && !salaries.data ? <Loading /> : salaries.error ? <ErrorState error={salaries.error} onRetry={salaries.reload} /> : salaries.data.length === 0 ? <p className="text-sm text-slate-500">No staff linked to this school.</p> : (
          <ul className="divide-y divide-slate-100">
            {salaries.data.map((s) => (
              <li key={s.id} className="py-2 flex items-center gap-2">
                <span className="flex-1 min-w-0"><span className="font-medium">{s.name}</span> <span className="text-xs text-slate-500">{humanize(s.role)}</span></span>
                <span className="text-sm tabular-nums text-slate-600">{s.salary ? money(s.salary.basic + s.salary.allowances) : "Not set"}</span>
                <button className="btn btn-ghost btn-xs" onClick={() => setEditing({ ...s, form: s.salary ? { ...s.salary } : { basic: "", allowances: 0, deductions: 0 } })}>Edit</button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Payslips">
        <div className="flex flex-wrap items-end gap-2 mb-3">
          <label className="form-control"><span className="label-text mb-1">Month</span><input type="month" max={thisMonth()} className="input input-bordered input-sm" value={month} onChange={(e) => setMonth(e.target.value || thisMonth())} /></label>
          <button className={`btn btn-primary btn-sm ${busy ? "loading" : ""}`} disabled={busy} onClick={async () => {
            setBusy(true);
            try { setNotice((await api.staff.makePayslips({ school, month })).message); slips.reload(); } catch (e) { setNotice({ text: errText(e), tone: "error" }); } finally { setBusy(false); }
          }}>{slips.data?.length ? "Remake payslips" : "Make payslips"}</button>
        </div>
        <p className="text-xs text-slate-500 mb-2">Absent days, half days and approved unpaid leave reduce the pay for {monthName(month)}.</p>
        {slips.loading && !slips.data ? <Loading rows={2} /> : slips.error ? <ErrorState error={slips.error} onRetry={slips.reload} /> : slips.data.length === 0 ? <p className="text-sm text-slate-500">No payslips for this month yet.</p> : (
          <ul className="divide-y divide-slate-100">
            {slips.data.map((p) => (
              <li key={p.id} className="py-2 flex items-center gap-2">
                <span className="flex-1 min-w-0 font-medium truncate">{p.staff.name}</span>
                <span className="text-xs text-slate-500">{p.paidDays}/{p.workingDays} days</span>
                <span className="text-sm tabular-nums font-semibold">{money(p.net)}</span>
                <Link href={`/staff/payslip?id=${p.id}`}><a className="btn btn-ghost btn-xs">View</a></Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {editing && (
        <Dialog title={`Salary · ${editing.name}`} onClose={() => setEditing(null)} footer={<>
          <button className="btn btn-ghost" onClick={() => setEditing(null)}>Cancel</button>
          <button className="btn btn-primary" onClick={async () => {
            try {
              const f = editing.form;
              setNotice((await api.staff.saveSalary(editing.id, { school, basic: Number(f.basic) || 0, allowances: Number(f.allowances) || 0, deductions: Number(f.deductions) || 0 })).message);
              setEditing(null); salaries.reload();
            } catch (e) { setNotice({ text: errText(e), tone: "error" }); }
          }}>Save</button>
        </>}>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {[["basic", "Basic"], ["allowances", "Allowances"], ["deductions", "Fixed deductions"]].map(([k, l]) => (
              <label key={k} className="form-control"><span className="label-text mb-1">{l}</span>
                <input type="number" min="0" step="1" className="input input-bordered input-sm" value={editing.form[k]} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, [k]: e.target.value } })} />
              </label>
            ))}
          </div>
          <p className="text-xs text-slate-500 mt-2">Fixed deductions are taken every month (e.g. provident fund).</p>
        </Dialog>
      )}
    </div>
  );
}

export default function Staff() {
  const { user, can } = useAuth();
  const router = useRouter();
  const isStaff = STAFF.includes(user?.role);
  const manage = can("staff.manage");
  const payroll = can("payroll.manage");
  const tabs = [isStaff && ["me", "My record", "account"], manage && ["attendance", "Attendance", "userCheck"], manage && ["leave", "Leave requests", "leave"], payroll && ["payroll", "Payroll", "wallet"]].filter(Boolean);
  const [tab, setTab] = useState(null);
  const current = tab || (tabs.some(([k]) => k === router.query.tab) ? router.query.tab : tabs[0]?.[0]);
  const [school, setSchool] = useState("");
  if (user && !tabs.length) return <Layout title="Staff"><NoAccess /></Layout>;
  return (
    <Layout title="Staff">
      <PageHeader title="Staff" subtitle={manage ? "Staff attendance, leave and payroll." : "Your attendance, leave and payslips."} />
      {tabs.length > 1 && <Tabs label="Staff pages" className="mb-3" value={current} onChange={setTab} tabs={tabs} />}
      {current && current !== "me" && <div className="mb-3 max-w-md"><SchoolSelect value={school} onChange={setSchool} /></div>}
      {current === "me" && <Me />}
      {current === "attendance" && <Attendance school={school} />}
      {current === "leave" && <Leave school={school} />}
      {current === "payroll" && <Payroll school={school} />}
    </Layout>
  );
}
