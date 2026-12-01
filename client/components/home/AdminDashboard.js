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

// ECharts touches `window`, so render it on the client only.
const ReactEcharts = dynamic(() => import("echarts-for-react"), { ssr: false });

const TONES = {
  violet: { icon: "bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300", wave: "#8b5cf6" },
  green: { icon: "bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300", wave: "#10b981" },
  orange: { icon: "bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300", wave: "#f59e0b" },
  rose: { icon: "bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300", wave: "#f43f5e" },
};

// A headline number with a coloured icon and one real comparison under it.
function MetricCard({ tone, icon, label, value, valueClass = "", trend, href }) {
  const c = TONES[tone];
  const body = (
    <div className="relative h-full overflow-hidden rounded-2xl bg-white border border-slate-200 p-4 md:p-5 shadow-sm transition hover:shadow-md">
      <div className="flex items-start gap-3 md:gap-4">
        <span className={`w-11 h-11 md:w-12 md:h-12 shrink-0 rounded-full grid place-items-center ${c.icon}`}>
          <Icon name={icon} className="w-6 h-6" />
        </span>
        <div className="min-w-0">
          <p className="text-sm text-slate-500 truncate">{label}</p>
          {/* Long amounts (₹14,89,500) step down a size instead of being cut off. */}
          <p className={`${String(value).length > 8 ? "text-xl md:text-2xl" : "text-2xl md:text-3xl"} font-bold tabular-nums mt-0.5 whitespace-nowrap ${valueClass || "text-slate-900"}`}>{value}</p>
          {trend && (
            <p className={`mt-1 flex items-center gap-1 text-xs font-medium ${trend.tone}`}>
              {trend.icon && <Icon name={trend.icon} className="w-3.5 h-3.5 shrink-0" />}
              <span className="truncate">{trend.text}</span>
            </p>
          )}
        </div>
      </div>
      <svg className="pointer-events-none absolute bottom-0 left-0 w-full h-10" viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 28c40-18 70 10 110-2s60-20 90-6v20H0z" fill={c.wave} fillOpacity="0.12" />
      </svg>
    </div>
  );
  return href ? <Link href={href}><a className="block h-full rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{body}</a></Link> : body;
}

const up = (text) => ({ icon: "trendUp", tone: "text-emerald-600", text });
const down = (text) => ({ icon: "trendUp", tone: "text-rose-600 [&>svg]:-scale-y-100", text });
const quiet = (text) => ({ tone: "text-slate-500", text });

// The four headline numbers with their real comparisons (both looks).
export function headlineCards(data, school) {
  const t = data.trends || {};
  const att = data.attendance;
  return [
    {
      key: "students", tone: "violet", icon: "students", label: "Active students", value: data.totalStudents,
      href: school ? `/students?school=${school}` : "/students",
      trend: t.newStudentsThisMonth ? up(`+${t.newStudentsThisMonth} this month`) : quiet("None new this month"),
    },
    {
      key: "admissions", tone: "green", icon: "admissions", label: "Admissions to review", value: data.pendingAdmissions, href: "/admissions",
      trend: t.newApplicationsThisWeek ? up(`+${t.newApplicationsThisWeek} this week`) : data.approvedAwaitingEnrolment ? quiet(`${data.approvedAwaitingEnrolment} approved, not enrolled`) : quiet("None new this week"),
    },
    {
      key: "attendance", tone: "orange", icon: "userCheck", label: "Attendance", href: "/attendance",
      value: att?.percentage != null ? `${att.percentage}%` : "—",
      valueClass: att?.percentage != null && att.percentage < 85 ? "text-amber-600" : "",
      trend: t.attendanceChange != null
        ? (t.attendanceChange >= 0 ? up : down)(`${t.attendanceChange >= 0 ? "+" : ""}${t.attendanceChange}% vs ${formatDate(t.attendancePreviousDate)}`)
        : att ? quiet(`${formatDate(att.date)} · ${att.absent} absent`) : quiet("Not marked yet"),
    },
    {
      key: "fees", tone: "rose", icon: "wallet", label: "Fees outstanding", value: money(data.fees.outstanding), href: "/reports",
      valueClass: data.fees.overdue ? "text-rose-600" : "",
      trend: data.fees.overdueInvoices
        ? { icon: "alert", tone: "text-rose-600", text: `${money(data.fees.overdue)} overdue` }
        : { icon: "checkCircle", tone: "text-emerald-600", text: "Nothing overdue" },
    },
  ];
}

const DOTS = ["bg-emerald-500", "bg-blue-500", "bg-violet-500", "bg-amber-500", "bg-rose-500", "bg-cyan-500"];
const AVATARS = ["bg-rose-100 text-rose-700", "bg-violet-100 text-violet-700", "bg-amber-100 text-amber-700", "bg-sky-100 text-sky-700", "bg-emerald-100 text-emerald-700"];
const initials = (a) => `${a.firstName?.[0] || ""}${a.lastName?.[0] || ""}`.toUpperCase();

function CardHead({ icon, title, href, linkLabel = "View all" }) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <Icon name={icon} className="w-5 h-5 text-primary" />
      <h2 className="text-lg font-semibold text-slate-900 flex-1">{title}</h2>
      {href && <Link href={href}><a className="text-sm font-medium text-primary inline-flex items-center gap-1 hover:underline">{linkLabel}<Icon name="arrowRight" className="w-4 h-4" /></a></Link>}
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
    grid: { left: 36, right: 12, top: 16, bottom: 32 },
    tooltip: { trigger: "axis" },
    xAxis: { type: "category", data: CLASSES.map((c) => c.code), axisLabel: { interval: 0 }, axisTick: { show: false } },
    yAxis: { type: "value", minInterval: 1, splitLine: { lineStyle: { type: "dashed", opacity: 0.5 } } },
    series: [{
      type: "bar",
      name: "Students",
      barMaxWidth: 26,
      itemStyle: { color: "primary", borderRadius: [6, 6, 0, 0] },
      data: CLASSES.map((c) => data.studentsByClass.find((r) => r.className === c.code)?.count || 0),
    }],
  };


  return (
    <>
      <div className={`flex flex-col sm:flex-row sm:items-end gap-3 ${variant === "welcome" ? "sm:justify-end" : ""} ${variant === "welcome" && schools.length < 2 ? "" : "mb-5"}`}>
        <div className={`min-w-0 flex-1 ${variant === "welcome" ? "sr-only" : ""}`}>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500 mt-0.5">{schoolName || "All schools at a glance"}</p>
        </div>
        {schools.length > 1 && (
          <label className="relative w-full sm:w-auto">
            <span className="sr-only">Show school</span>
            <Icon name="building" className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
            <select className="select select-bordered bg-white pl-10 rounded-xl shadow-sm w-full sm:w-auto sm:min-w-[14rem]" value={school} onChange={(e) => setSchool(e.target.value)} aria-label="Show school">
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
        <div className="space-y-6">
          <div id="dashboard-stats" className="grid gap-3 md:gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
            {headlineCards(data, school).map(({ key, ...c }) => <MetricCard key={key} {...c} />)}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
            <div className="space-y-6 lg:col-span-3 min-w-0">
              {!school && data.studentsBySchool.length > 0 && (
                <Card>
                  <CardHead icon="chart" title="Schools" href={can("schools.manage") ? "/schools" : null} />
                  <ul className="divide-y divide-slate-100">
                    {data.studentsBySchool.map((s, i) => (
                      <li key={s.id}>
                        <button className="w-full flex items-center gap-3 py-3 text-left hover:text-primary" onClick={() => setSchool(s.id)}>
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${DOTS[i % DOTS.length]}`} aria-hidden="true" />
                          <span className="flex-1 min-w-0 truncate font-medium text-slate-800">{s.name} <span className="font-normal text-primary/80">({s.code})</span></span>
                          <span className="text-sm tabular-nums text-slate-600 whitespace-nowrap">{s.count} students</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}

              <Card>
                <div className="flex items-center gap-2 mb-2">
                  <Icon name="chart" className="w-5 h-5 text-primary" />
                  <h2 className="text-lg font-semibold text-slate-900 flex-1">Students by class</h2>
                  <span className="badge badge-ghost border border-slate-200 bg-white">Active now</span>
                </div>
                {data.totalStudents === 0 ? (
                  <EmptyState title="No students enrolled yet" message="Enrol approved admissions to see the class breakdown." />
                ) : (
                  <ReactEcharts key={chartTheme || "light"} option={{ backgroundColor: "transparent", ...paintPrimary(chartOption) }} theme={chartTheme} style={{ height: 300 }} />
                )}
              </Card>
            </div>

            <div className="space-y-6 lg:col-span-2 min-w-0">
              <Card>
                <CardHead icon="clock" title="Recent applications" href="/admissions" />
                {data.recentAdmissions.length === 0 ? (
                  <EmptyState
                    title="No applications yet"
                    action={<Link href="/newadmission"><a className="btn btn-primary btn-sm">New admission</a></Link>}
                  />
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {data.recentAdmissions.map((a, i) => (
                      <li key={a.id} className="py-2.5 flex items-center gap-3">
                        <span className={`w-10 h-10 shrink-0 rounded-full grid place-items-center text-sm font-semibold ${AVATARS[i % AVATARS.length]}`} aria-hidden="true">{initials(a)}</span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-900 truncate">{a.firstName} {a.lastName}</p>
                          <p className="text-xs text-slate-500 truncate">{classLabel(a.classApplied)} · {formatDate(a.createdAt)}</p>
                        </div>
                        <span className={`badge badge-sm whitespace-nowrap ${ADMISSION_STATUS[a.status]?.badge || ""}`}>
                          {ADMISSION_STATUS[a.status]?.label || a.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <section className="relative overflow-hidden rounded-2xl border border-emerald-100 bg-gradient-to-br from-sky-50 via-emerald-50 to-teal-100 p-5">
                <div className="relative z-10 max-w-[60%]">
                  <h2 className="text-xl font-bold text-slate-900 leading-snug">Building a brighter future</h2>
                  <p className="text-sm text-slate-600 mt-1">Together for better learning and growth.</p>
                  <Link href="/reports"><a className="btn btn-sm mt-4 gap-1 border-0 bg-slate-900 text-white hover:bg-slate-800">See reports<Icon name="arrowRight" className="w-4 h-4" /></a></Link>
                </div>
                <TrophyIllustration className="absolute right-2 bottom-1 w-32 h-32" />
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
  const color = p ? `hsl(${p.split(/\s+/).join(", ")})` : "#4f46e5";
  return { ...option, series: option.series.map((s) => ({ ...s, itemStyle: { ...s.itemStyle, color } })) };
}
