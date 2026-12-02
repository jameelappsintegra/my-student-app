import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Layout from "../../../components/layout/layout";
import { ErrorState, Loading, Notice } from "../../../components/common";
import ProfileHeader from "../../../components/student/ProfileHeader";
import OverviewTab from "../../../components/student/OverviewTab";
import ParentsTab from "../../../components/student/ParentsTab";
import AcademicsTab from "../../../components/student/AcademicsTab";
import AttendanceTab from "../../../components/student/AttendanceTab";
import FeesTab from "../../../components/student/FeesTab";
import ServicesTab from "../../../components/student/ServicesTab";
import WellbeingTab from "../../../components/student/WellbeingTab";
import useApi from "../../../hooks/useApi";
import { api } from "../../../services/api";
import { formatDate, fullName } from "../../../constants";
import { useAuth } from "../../../context/auth";
import TabBar from "../../../components/common/TabBar";
import Icon from "../../../components/common/Icon";
import { setDirection, swipeHandlers, takeDirection, useStudentNeighbours } from "../../../lib/studentNav";

const TABS = [
  ["overview", "Overview", "account"],
  ["academics", "Academics", "cap"],
  ["attendance", "Attendance", "calendar"],
  ["parents", "Parents", "users"],
  ["wellbeing", "Wellbeing", "heart"],
  ["fees", "Fees", "wallet"],
  ["services", "Bus & library", "bus"],
];

// The student and its record summaries (fees only for roles that see them).
// Fees are never shared with another school.
const TAB_SCOPE = { academics: "academic", attendance: "attendance", parents: "personal" };

// A record type the viewer can't see (403, e.g. a limited share) is null.
const orNull = (p) => p.catch((err) => (err.status === 403 ? { data: null } : Promise.reject(err)));

async function loadAll(id, withFees) {
  const student = await api.students.get(id);
  const scopes = student.data.sharedAccess?.scopes;
  const allow = (s) => !scopes || scopes.includes(s);
  const [attendance, results, fees] = await Promise.all([
    allow("attendance") ? orNull(api.students.attendance(id)) : { data: null },
    allow("academic") ? orNull(api.students.results(id)) : { data: null },
    !scopes && withFees ? orNull(api.students.fees(id)) : { data: null },
  ]);
  return { data: { student: student.data, attendance: attendance.data, results: results.data, fees: fees.data } };
}

export default function StudentProfile() {
  const router = useRouter();
  const { can, user } = useAuth();
  const { id, tab: tabParam, added, saved } = router.query;
  const { data, loading, error, reload } = useApi(() => (id ? loadAll(id, can("fees.view")) : new Promise(() => {})), [id]);
  // Under a cross-school share, only the approved kinds of record show.
  const shared = data?.student?.sharedAccess;
  const tabs = TABS.filter(([k]) => {
    if (shared) return k === "overview" || (TAB_SCOPE[k] && shared.scopes.includes(TAB_SCOPE[k]));
    return k !== "fees" || can("fees.view");
  });
  const tab = tabs.some(([k]) => k === tabParam) ? tabParam : "overview";
  const [student, setStudent] = useState(null);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    if (data) setStudent(data.student);
  }, [data]);
  useEffect(() => {
    if (added) setNotice("Student added.");
    else if (saved) setNotice("Changes saved.");
  }, [added, saved]);

  const changed = (msg) => {
    setNotice(msg);
    reload();
  };
  const selectTab = (k) =>
    router.replace({ pathname: router.pathname, query: { id, ...(k === "overview" ? {} : { tab: k }) } }, undefined, { shallow: true, scroll: false });

  const s = student || data?.student;
  const nav = useStudentNeighbours(s, !shared);
  // Same tab on the next student; replace (not push) so Back still returns to the list.
  const go = (target, dir) => {
    if (!target) return;
    setDirection(dir);
    router.replace({ pathname: router.pathname, query: { id: target.id, ...(tab === "overview" ? {} : { tab }) } });
  };
  const swipe = swipeHandlers((dir) => go(dir === "next" ? nav?.next : nav?.prev, dir));
  const [enter, setEnter] = useState(null);
  useEffect(() => { if (s?.id) setEnter(takeDirection()); }, [s?.id]);

  return (
    <Layout title={s ? fullName(s) : "Student"} back>
      {loading && !data ? (
        <Loading label="Loading student…" />
      ) : error ? (
        <ErrorState error={error.status === 404 ? { message: "This student doesn't exist or has been deleted." } : error} onRetry={reload} />
      ) : (
        <div key={s.id} className={`space-y-4 ${enter ? `student-enter-${enter}` : ""}`} {...swipe}>
          <Notice message={notice} onDismiss={() => setNotice(null)} />
          {nav && (
            <nav aria-label="Other students" className="flex items-center gap-2 -mb-1">
              <button type="button" className="btn btn-ghost btn-sm gap-1 px-2 normal-case min-w-0" disabled={!nav.prev} onClick={() => go(nav.prev, "prev")} aria-label={nav.prev ? `Previous student: ${nav.prev.name}` : "No previous student"}>
                <Icon name="back" className="w-4 h-4 shrink-0" /><span className="hidden sm:inline truncate max-w-[12rem]">{nav.prev?.name || "Previous"}</span>
              </button>
              <p className="flex-1 text-center text-xs text-slate-500">
                {nav.position} of {nav.total}<span className="sm:hidden"> · swipe to move</span>
              </p>
              <button type="button" className="btn btn-ghost btn-sm gap-1 px-2 normal-case min-w-0" disabled={!nav.next} onClick={() => go(nav.next, "next")} aria-label={nav.next ? `Next student: ${nav.next.name}` : "No next student"}>
                <span className="hidden sm:inline truncate max-w-[12rem]">{nav.next?.name || "Next"}</span><Icon name="chevronRight" className="w-4 h-4 shrink-0" />
              </button>
            </nav>
          )}
          {shared && (
            <div className="alert alert-info py-2" role="status">
              <span>Shared with you by {s.school?.name}, read-only, until {formatDate(shared.expiresAt)}. Includes: {shared.scopes.join(", ")}.</span>
            </div>
          )}
          <ProfileHeader
            key={s.id}
            student={s}
            attendance={data.attendance}
            results={data.results}
            fees={data.fees}
            onChange={(updated, msg) => {
              setStudent(updated);
              setNotice(msg);
            }}
            onDeleted={() => router.replace("/students")}
          />
          <div>
            <TabBar label="Student details" tone="primary">
              {tabs.map(([k, label, icon]) => (
                <button
                  key={k}
                  role="tab"
                  aria-selected={tab === k}
                  className={`tab whitespace-nowrap gap-2 ${tab === k ? "tab-active" : ""}`}
                  onClick={() => selectTab(k)}
                >
                  <Icon name={icon} className="sm:hidden w-4 h-4" />{label}
                </button>
              ))}
            </TabBar>
          </div>
          <div role="tabpanel" aria-label={tabs.find(([k]) => k === tab)[1]}>
            {tab === "overview" && (
              <OverviewTab
                s={s}
                canEditAddress={!shared && (can("students.manage") || user?.role === "parent")}
                onChange={(updated, msg) => { setStudent(updated); setNotice(msg); }}
              />
            )}
            {tab === "academics" && data.results && <AcademicsTab studentId={s.id} results={data.results} onChanged={changed} canEdit={!shared && can("results.manage")} />}
            {tab === "attendance" && data.attendance && <AttendanceTab studentId={s.id} yearSummary={data.attendance} onChanged={changed} canEdit={!shared && can("attendance.mark")} />}
            {tab === "parents" && <ParentsTab s={s} />}
            {tab === "services" && <ServicesTab studentId={s.id} />}
            {tab === "wellbeing" && <WellbeingTab studentId={s.id} />}
            {tab === "fees" && data.fees && <FeesTab studentId={s.id} fees={data.fees} onChanged={changed} canEdit={!shared && can("fees.manage")} />}
          </div>
          {nav?.next && (
            <button type="button" onClick={() => go(nav.next, "next")} className="w-full flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-primary/50 transition">
              <span className="min-w-0 flex-1">
                <span className="block text-xs text-slate-500">Next student · {nav.position + 1} of {nav.total}</span>
                <span className="block font-semibold text-slate-900 truncate">{nav.next.name}</span>
              </span>
              <span className="w-10 h-10 shrink-0 rounded-full bg-primary/10 text-primary grid place-items-center"><Icon name="arrowRight" className="w-5 h-5" /></span>
            </button>
          )}
        </div>
      )}
    </Layout>
  );
}
