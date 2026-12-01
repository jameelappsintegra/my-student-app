// The "Welcome" look of the admin / school office / principal dashboard:
// tinted number cards, quick-access tiles, attendance over recent months,
// recent applications and a friendly card.
import Link from "next/link";
import dynamic from "next/dynamic";
import { Card, EmptyState } from "../common";
import Icon from "../common/Icon";
import { useAuth } from "../../context/auth";
import { ADMISSION_STATUS, classLabel, formatDate } from "../../constants";
import { AVATARS, CardHead, headlineCards, initials, paintPrimary } from "./AdminDashboard";
import { StudentIllustration } from "./Illustrations";

const ReactEcharts = dynamic(() => import("echarts-for-react"), { ssr: false });

const TINTS = {
  violet: { card: "bg-indigo-50 border-indigo-100", icon: "bg-indigo-500 text-white" },
  green: { card: "bg-emerald-50 border-emerald-100", icon: "bg-emerald-500 text-white" },
  orange: { card: "bg-violet-50 border-violet-100", icon: "bg-violet-500 text-white" },
  rose: { card: "bg-orange-50 border-orange-100", icon: "bg-amber-500 text-white" },
};

// Shortcuts per role (only pages the role can open).
const QUICK = {
  admin: [["/schools", "Add school", "schools"], ["/users", "Create logins", "userPlus"], ["/reports", "Download reports", "download"], ["/calendar", "View calendar", "calendar"]],
  schooladmin: [["/newadmission", "New admission", "userPlus"], ["/admissions", "Review applications", "admissions"], ["/students/import", "Import students", "upload"], ["/reports", "Reports", "report"]],
  principal: [["/results", "Publish results", "award"], ["/insights", "Class insights", "trendUp"], ["/certificates", "Certificates", "certificate"], ["/calendar", "View calendar", "calendar"]],
};

// Line icons for the solid badges here (the classic cards use filled ones).
const LINE_ICON = { check: "admissions", person: "userCheck" };

const MONTH = (m) => new Date(`${m}-01T00:00:00Z`).toLocaleString("en-IN", { month: "short", timeZone: "UTC" });

export default function WelcomeDashboard({ data, chartTheme, school }) {
  const { user } = useAuth();
  const quick = QUICK[user?.role] || QUICK.admin;
  const months = data.attendanceByMonth || [];
  const chartOption = {
    grid: { left: 36, right: 16, top: 16, bottom: 28 },
    tooltip: { trigger: "axis", valueFormatter: (v) => (v == null ? "—" : `${v}%`) },
    xAxis: { type: "category", data: months.map((m) => MONTH(m.month)), boundaryGap: false, axisTick: { show: false } },
    yAxis: { type: "value", min: (v) => Math.max(0, Math.floor(v.min / 10) * 10 - 10), max: 100, axisLabel: { formatter: "{value}%" }, splitLine: { lineStyle: { type: "dashed", opacity: 0.5 } } },
    series: [{
      type: "line", smooth: true, name: "Attendance", symbolSize: 9,
      data: months.map((m) => m.percentage),
      itemStyle: { color: "primary" }, lineStyle: { width: 3 },
      areaStyle: { opacity: 0.12 },
    }],
  };

  return (
    <div className="space-y-6">
      <div id="dashboard-stats" className="grid gap-3 md:gap-4 grid-cols-2 xl:grid-cols-4">
        {headlineCards(data, school).map(({ key, tone, icon, label, value, valueClass, trend, href }) => (
          <Link key={key} href={href}>
            <a className={`block rounded-2xl border p-4 md:p-5 transition hover:shadow-md ${TINTS[tone].card} dark:bg-white`}>
              <span className={`w-10 h-10 rounded-full grid place-items-center shadow-sm ${TINTS[tone].icon}`}><Icon name={LINE_ICON[icon] || icon} className="w-5 h-5" /></span>
              <p className={`mt-3 ${String(value).length > 8 ? "text-xl md:text-2xl" : "text-2xl md:text-3xl"} font-bold tabular-nums whitespace-nowrap ${valueClass || "text-slate-900"}`}>{value}</p>
              <p className="text-sm text-slate-600 mt-0.5">{label}</p>
              {trend && (
                <p className={`mt-1 flex items-center gap-1 text-xs font-medium ${trend.tone}`}>
                  {trend.icon && <Icon name={trend.icon} className="w-3.5 h-3.5 shrink-0" />}
                  <span className="truncate">{trend.text}</span>
                </p>
              )}
            </a>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3 min-w-0">
          <Card>
            <CardHead icon="pin" title="Quick access" />
            <ul className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {quick.map(([href, label, icon]) => (
                <li key={href}>
                  <Link href={href}>
                    <a className="flex flex-col items-center gap-2 rounded-xl p-3 text-center text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-primary">
                      <span className="w-14 h-14 rounded-2xl bg-primary/10 text-primary grid place-items-center"><Icon name={icon} className="w-7 h-7" /></span>
                      {label}
                    </a>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <div className="flex items-center gap-2 mb-2">
              <Icon name="trendUp" className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-semibold text-slate-900 flex-1">Attendance by month</h2>
              <span className="badge badge-ghost border border-slate-200 bg-white">Last 6 months</span>
            </div>
            {months.length === 0 ? (
              <EmptyState title="No attendance marked yet" />
            ) : (
              <ReactEcharts key={chartTheme || "light"} option={{ backgroundColor: "transparent", ...paintPrimary(chartOption) }} theme={chartTheme} style={{ height: 260 }} />
            )}
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-2 min-w-0">
          <Card>
            <CardHead icon="clock" title="Recent applications" href="/admissions" />
            {data.recentAdmissions.length === 0 ? (
              <EmptyState title="No applications yet" />
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.recentAdmissions.map((a, i) => (
                  <li key={a.id} className="py-2.5 flex items-center gap-3">
                    <span className={`w-10 h-10 shrink-0 rounded-full grid place-items-center text-sm font-semibold ${AVATARS[i % AVATARS.length]}`} aria-hidden="true">{initials(a)}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 truncate">{a.firstName} {a.lastName}</p>
                      <p className="text-xs text-slate-500 truncate">{classLabel(a.classApplied)} · {formatDate(a.createdAt)}</p>
                    </div>
                    <span className={`badge badge-sm whitespace-nowrap ${ADMISSION_STATUS[a.status]?.badge || ""}`}>{ADMISSION_STATUS[a.status]?.label || a.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <section className="relative overflow-hidden rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50 via-sky-50 to-violet-100 p-5 min-h-[9.5rem]">
            <div className="relative z-10 max-w-[62%]">
              <h2 className="text-xl font-bold text-indigo-900 leading-snug">Better learning, brighter future</h2>
              <p className="text-sm text-slate-600 mt-1">Together for a smarter and brighter tomorrow.</p>
            </div>
            <StudentIllustration className="absolute right-3 bottom-0 w-28 h-32" />
          </section>
        </div>
      </div>
    </div>
  );
}
