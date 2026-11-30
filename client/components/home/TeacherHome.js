import Link from "next/link";
import Icon from "../common/Icon";
import { Card, EmptyState, ErrorState, Loading, PageHeader } from "../common";
import useApi from "../../hooks/useApi";
import { api } from "../../services/api";
import { useAuth } from "../../context/auth";
import { classLabel, todayIso } from "../../constants";

// A teacher's day: their classes and whether today's register is done.
export default function TeacherHome() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useApi(() => api.me.classes(), []);
  const first = (user?.name || "").split(" ")[0];

  return (
    <>
      <PageHeader title={`Good day${first ? `, ${first}` : ""}`} />
      {loading ? (
        <Loading />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : data.length === 0 ? (
        <Card><EmptyState title="No classes assigned yet" message="Ask the school administrator to assign your classes." /></Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((c) => {
            const done = c.students > 0 && c.markedToday >= c.students;
            const q = new URLSearchParams({ school: c.school.id, className: c.className, ...(c.section ? { section: c.section } : {}) });
            return (
              <Card key={`${c.school.id}-${c.className}-${c.section}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold text-slate-900">
                      {classLabel(c.className)}
                      {c.section ? ` – ${c.section}` : " (all sections)"}
                    </h2>
                    <p className="text-xs text-slate-500 truncate">{c.school.name} · {c.students} students</p>
                  </div>
                  <span className={`badge shrink-0 gap-1 ${done ? "badge-success" : "badge-warning"}`} title="Attendance marked today">
                    <Icon name={done ? "check" : "clock"} className="w-3 h-3" />{c.markedToday}/{c.students}
                  </span>
                </div>
                <div className="flex items-center gap-1 mt-4">
                  <Link href={`/attendance?${q}&date=${todayIso()}`}>
                    <a className={`btn btn-sm gap-1 flex-1 sm:flex-none ${done ? "btn-outline" : "btn-primary"}`}>
                      <Icon name="userCheck" className="w-4 h-4" />{done ? "Review register" : "Take attendance"}
                    </a>
                  </Link>
                  <Link href={`/students?${q}`}><a className="btn btn-sm btn-ghost btn-square" aria-label="Students" title="Students"><Icon name="students" className="w-5 h-5" /></a></Link>
                  <Link href={`/insights?${q}`}><a className="btn btn-sm btn-ghost btn-square" aria-label="Insights" title="Insights"><Icon name="trendUp" className="w-5 h-5" /></a></Link>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
