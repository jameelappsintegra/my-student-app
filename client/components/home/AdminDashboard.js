import { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Card, EmptyState, ErrorState, Loading } from "../common";
import Icon from "../common/Icon";
import useApi from "../../hooks/useApi";
import { api } from "../../services/api";
import { ADMISSION_STATUS, CLASSES, classLabel, formatDate, money } from "../../constants";
import useSchools from "../../hooks/useSchools";
import { useAuth } from "../../context/auth";
import { useChartTheme } from "../common/Chart";
import { TrophyIllustration } from "./Illustrations";
import WelcomeDashboard from "./WelcomeDashboard";
import { openGuide } from "./GettingStarted";

// ECharts touches `window`, so render it on the client only.
const ReactEcharts = dynamic(() => import("echarts-for-react"), { ssr: false });

const TONES = {
  violet: { icon: "bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300", wave: "#a78bfa" },
  green: { icon: "bg-emerald-100 text-emerald-500 dark:bg-emerald-500/15 dark:text-emerald-300", wave: "#34d399" },
  orange: { icon: "bg-amber-100 text-amber-500 dark:bg-amber-500/15 dark:text-amber-300", wave: "#fbbf24" },
  rose: { icon: "bg-rose-100 text-rose-500 dark:bg-rose-500/15 dark:text-rose-300", wave: "#fb7185" },
};

// A headline number with a coloured icon and one real comparison under it.
function MetricCard({ tone, icon, label, value, valueClass = "", trend, href }) {
  const c = TONES[tone];
  const body = (
    <div className="relative h-full overflow-hidden rounded-2xl bg-white border border-slate-100 pl-3.5 pr-3 pt-3 pb-5 sm:pl-4 sm:pt-4 sm:pb-7 md:pl-5 shadow-[0_2px_10px_rgba(15,23,42,0.06)] transition hover:shadow-md">
      <div className="relative z-10 flex items-start gap-3">
        <span className={`w-11 h-11 sm:w-12 sm:h-12 xl:w-14 xl:h-14 shrink-0 rounded-full grid place-items-center ${c.icon}`}>
          <Icon name={`${icon}Solid`} className="w-6 h-6" strokeWidth={2.2} />
        </span>
        <div className="min-w-0 pt-0.5">
          <p className="text-sm text-slate-600 truncate">{label}</p>
          {/* Long amounts (₹14,89,500) step down a size instead of being cut off. */}
          <p className={`${String(value).length > 8 ? "text-2xl" : "text-[28px]"} leading-tight font-bold tabular-nums mt-0.5 whitespace-nowrap ${valueClass || "text-slate-900"}`}>{value}</p>
          {trend && (
            <p className={`mt-1.5 flex items-center gap-1 text-xs font-semibold whitespace-nowrap ${trend.tone}`}>
              {trend.icon && <Icon name={trend.icon} className={`w-3.5 h-3.5 shrink-0 ${trend.flip ? "rotate-180" : ""}`} />}
              <span className="leading-tight">{trend.text}</span>
            </p>
          )}
        </div>
      </div>
      <svg className="pointer-events-none absolute bottom-0 left-0 w-full h-12" viewBox="0 0 200 48" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 30c30-4 60 14 100 6s70-26 100-16v28H0z" fill={c.wave} fillOpacity="0.16" />
        <path d="M0 38c40 6 70-16 110-12s60 14 90 6v16H0z" fill={c.wave} fillOpacity="0.22" />
      </svg>
    </div>
  );
  return href ? <Link href={href}><a className="block h-full rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{body}</a></Link> : body;
}

// "27 Nov" — the year is clear from context on the dashboard.
const shortDate = (iso) => formatDate(iso).replace(/\s\d{4}$/, "");

const up = (text) => ({ icon: "promote", tone: "text-emerald-600", text });
const down = (text) => ({ icon: "promote", flip: true, tone: "text-rose-600", text });
const quiet = (text) => ({ tone: "text-slate-500", text });

// The four headline numbers with their real comparisons (both looks).
export function headlineCards(data, school) {
  const t = data.trends || {};
  const att = data.attendance;
  return [
    {
      key: "students", tone: "violet", icon: "students", label: "Active students", value: data.totalStudents,
      href: school ? `/students?school=${school}` : "/students",
      trend: t.newStudentsThisMonth ? up(`+${t.newStudentsThisMonth} this month`) : quiet("+0 this month"),
    },
    {
      key: "admissions", tone: "green", icon: "check", label: "Admissions to review", value: data.pendingAdmissions, href: "/admissions",
      trend: t.newApplicationsThisWeek ? up(`+${t.newApplicationsThisWeek} this week`) : data.approvedAwaitingEnrolment ? quiet(`${data.approvedAwaitingEnrolment} approved, not enrolled`) : quiet("None new this week"),
    },
    {
      key: "attendance", tone: "orange", icon: "person", label: "Attendance", href: "/attendance",
      value: att?.percentage != null ? `${att.percentage}%` : "—",
      valueClass: att?.percentage != null && att.percentage < 85 ? "text-amber-600" : "",
      trend: t.attendanceChange != null
        ? (t.attendanceChange >= 0 ? up : down)(`${t.attendanceChange >= 0 ? "+" : ""}${t.attendanceChange}% vs ${shortDate(t.attendancePreviousDate)}`)
        : att ? quiet(`${att.absent} absent ${shortDate(att.date)}`) : quiet("Not marked yet"),
    },
    {
      key: "fees", tone: "rose", icon: "wallet", label: "Fees outstanding", value: money(data.fees.outstanding), href: "/reports",
      valueClass: data.fees.overdue ? "text-rose-600" : "",
      trend: data.fees.overdueInvoices
        ? { icon: "promote", tone: "text-rose-600", text: `${money(data.fees.overdue)} overdue` }
        : { icon: "checkCircle", tone: "text-emerald-600", text: "Nothing overdue" },
    },
  ];
}

const DOTS = ["bg-emerald-500", "bg-blue-500", "bg-violet-500", "bg-amber-500", "bg-rose-500", "bg-cyan-500"];
const AVATARS = ["bg-rose-100 text-rose-600", "bg-violet-100 text-violet-600", "bg-amber-100 text-amber-600", "bg-sky-100 text-sky-700", "bg-indigo-100 text-indigo-600"];
// Large rounded status pills for the applications list.
const STATUS_PILL = {
  rejected: "bg-rose-100 text-rose-600",
  approved: "bg-green-100 text-green-700",
  documents_required: "bg-orange-100 text-orange-700",
  under_review: "bg-sky-100 text-blue-700",
  submitted: "bg-blue-100 text-blue-700",
  enrolled: "bg-indigo-100 text-indigo-700",
  draft: "bg-slate-100 text-slate-600",
};
const CARD = "rounded-2xl border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.05)] md:px-6 md:py-5";
const initials = (a) => `${a.firstName?.[0] || ""}${a.lastName?.[0] || ""}`.toUpperCase();

function CardHead({ icon, title, href, linkLabel = "View all", children }) {
  return (
    <div className="flex items-center gap-2.5 mb-3">
      <Icon name={icon} className="w-5 h-5 text-primary" />
      <h2 className="text-lg font-semibold text-slate-900 flex-1">{title}</h2>
      {children}
      {href && <Link href={href}><a className="text-sm font-medium text-primary inline-flex items-center gap-1.5 hover:underline">{linkLabel}<Icon name="arrowRight" className="w-4 h-4" /></a></Link>}
    </div>
  );
}

export default function AdminDashboard({ variant = "classic" }) {
  const { can } = useAuth();
  const { schools } = useSchools();
  const [school, setSchool] = useState("");
  const { data, loading, error, reload } = useApi(() => api.dashboard(school || undefined), [school]);
  const chartTheme = useChartTheme();
  const schoolName = school ? schools.find((s) => s.id === school)?.name : null;

  const chartOption = data && {
    grid: { left: 34, right: 8, top: 18, bottom: 30 },
    tooltip: { trigger: "axis" },
    xAxis: {
      type: "category", data: CLASSES.map((c) => c.code), axisTick: { show: false },
      axisLabel: { interval: 0, fontSize: 13, color: chartTheme ? undefined : "#334155" },
      axisLine: { lineStyle: { color: chartTheme ? undefined : "#94a3b8" } },
    },
    yAxis: {
      type: "value", minInterval: 1,
      axisLabel: { fontSize: 13, color: chartTheme ? undefined : "#334155" },
      splitLine: { lineStyle: { color: chartTheme ? "rgba(148,163,184,0.2)" : "#e9eef5" } },
    },
    series: [{
      type: "bar",
      name: "Students",
      barMaxWidth: 22,
      itemStyle: { color: "primary", borderRadius: [3, 3, 0, 0] },
      data: CLASSES.map((c) => data.studentsByClass.find((r) => r.className === c.code)?.count || 0),
    }],
  };


  return (
    <>
      <div className={`flex flex-col sm:flex-row sm:items-start gap-3 ${variant === "welcome" ? "sm:justify-end" : ""} ${variant === "welcome" && schools.length < 2 ? "" : "mb-4"}`}>
        <div className={`min-w-0 flex-1 ${variant === "welcome" ? "sr-only" : ""}`}>
          <h1 className="text-2xl md:text-[28px] leading-tight font-bold text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500 mt-1">{schoolName || "All schools at a glance"}</p>
        </div>
        {schools.length > 1 && (
          <label className="relative w-full sm:w-auto">
            <span className="sr-only">Show school</span>
            <Icon name="building" className="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 text-slate-600 pointer-events-none" />
            <select className="select select-bordered border-slate-200 bg-white pl-12 rounded-xl shadow-sm w-full sm:w-52 font-medium text-slate-800" value={school} onChange={(e) => setSchool(e.target.value)} aria-label="Show school">
              <option value="">All schools</option>
              {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        )}
      </div>

      {loading && !data ? (
        <Loading />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : variant === "welcome" ? (
        <WelcomeDashboard data={data} school={school} chartTheme={chartTheme} />
      ) : (
        <div className="space-y-5">
          <div id="dashboard-stats" className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
            {headlineCards(data, school).map(({ key, ...c }) => <MetricCard key={key} {...c} />)}
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
            <div className="space-y-5 lg:col-span-3 min-w-0">
              {!school && data.studentsBySchool.length > 0 && (
                <Card className={CARD}>
                  <CardHead icon="barsSolid" title="Schools" href={can("schools.manage") ? "/schools" : null} />
                  <ul className="divide-y divide-slate-100 border-t border-slate-100">
                    {data.studentsBySchool.map((s, i) => (
                      <li key={s.id}>
                        <button className="w-full flex items-center gap-3 py-3 text-left hover:text-primary" onClick={() => setSchool(s.id)}>
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${DOTS[i % DOTS.length]}`} aria-hidden="true" />
                          <span className="flex-1 min-w-0 truncate text-sm font-medium text-slate-900">{s.name} <span className="text-primary/75">({s.code})</span></span>
                          <span className="text-sm tabular-nums text-slate-700 whitespace-nowrap">{s.count} students</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}

              <Card className={CARD}>
                <CardHead icon="barsSolid" title="Students by class">
                  <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm">Current Year</span>
                </CardHead>
                {data.totalStudents === 0 ? (
                  <EmptyState title="No students enrolled yet" message="Enrol approved admissions to see the class breakdown." />
                ) : (
                  <ReactEcharts key={chartTheme || "light"} option={{ backgroundColor: "transparent", ...paintPrimary(chartOption) }} theme={chartTheme} style={{ height: 270 }} />
                )}
              </Card>
            </div>

            <div className="space-y-5 lg:col-span-2 min-w-0">
              <Card className={CARD}>
                <CardHead icon="clock" title="Recent Applications" href="/admissions" />
                {data.recentAdmissions.length === 0 ? (
                  <EmptyState
                    title="No applications yet"
                    action={<Link href="/newadmission"><a className="btn btn-primary btn-sm">New admission</a></Link>}
                  />
                ) : (
                  <ul className="divide-y divide-slate-100 border-t border-slate-100">
                    {data.recentAdmissions.map((a, i) => (
                      <li key={a.id} className="py-2 flex items-center gap-3">
                        <span className={`w-10 h-10 shrink-0 rounded-full grid place-items-center text-sm font-semibold ${AVATARS[i % AVATARS.length]}`} aria-hidden="true">{initials(a)}</span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-900 truncate">{a.firstName} {a.lastName}</p>
                          <p className="text-[13px] text-slate-500 truncate">{classLabel(a.classApplied)} • {formatDate(a.createdAt)}</p>
                        </div>
                        <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap ${STATUS_PILL[a.status] || STATUS_PILL.draft}`}>
                          {ADMISSION_STATUS[a.status]?.label || a.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <section className="promo-card relative overflow-hidden rounded-2xl border border-white shadow-sm p-6 min-h-[12rem]">
                <svg className="pointer-events-none absolute bottom-0 left-0 w-full h-16" viewBox="0 0 400 64" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M0 40c80-30 160 20 240 0s120-30 160-10v34H0z" fill="#5eead4" fillOpacity="0.25" />
                  <path d="M0 52c90-14 170 10 260-4s100-16 140-6v22H0z" fill="#2dd4bf" fillOpacity="0.25" />
                </svg>
                <div className="relative z-10 max-w-[62%]">
                  <h2 className="text-2xl md:text-[26px] font-bold text-[#1b2a5e] leading-tight">Building a Brighter Future</h2>
                  <p className="text-sm text-slate-700 mt-2">Together for better learning and growth.</p>
                  <button type="button" onClick={openGuide} className="btn btn-sm h-10 min-h-0 mt-5 gap-2 rounded-xl border-0 bg-[#1b2a5e] px-5 text-sm font-semibold normal-case text-white hover:bg-[#14204a]">Learn More<Icon name="arrowRight" className="w-4 h-4" /></button>
                </div>
                <TrophyIllustration className="absolute right-3 bottom-2 w-36 h-36" />
              </section>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export { CardHead, AVATARS, initials, paintPrimary };

// Resolves the "primary" colour name for this direct ECharts use (the shared
// Chart component does this for other pages).
function paintPrimary(option) {
  if (typeof window === "undefined") return option;
  const el = document.querySelector("[data-theme]") || document.documentElement;
  const p = getComputedStyle(el).getPropertyValue("--p").trim();
  const color = p ? `hsl(${p.split(/\s+/).join(", ")})` : "#155EEF";
  return { ...option, series: option.series.map((s) => ({ ...s, itemStyle: { ...s.itemStyle, color } })) };
}
