import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "../../context/auth";
import { useT } from "../../lib/i18n";
import Icon from "../common/Icon";
import { BooksIllustration } from "./Illustrations";

// A few tips per role, shown on the home screen until dismissed (per
// person, on this device).
const TIPS = {
  admin: [["/schools", "Add a school"], ["/users", "Create logins in Users"], ["/settings", "Set grading and holidays in Settings"], ["/reports", "Download reports as CSV"]],
  schooladmin: [["/newadmission", "Add an admission"], ["/admissions", "Review and enrol applications"], ["/students/import", "Import students from a spreadsheet"], ["/reports", "Fee and class reports"]],
  principal: [["/results", "Publish marks to parents"], ["/insights", "See who needs attention"], ["/certificates", "Issue TC and bonafide"], ["/settings", "Set holidays and grading"]],
  teacher: [["/attendance", "Take today's attendance"], ["/homework", "Post and mark homework"], ["/insights", "See who needs attention"], ["/account", "Change your photo and password"]],
  parent: [["/progress", "Marks, attendance and homework"], ["/fees", "Bills and receipts"], ["/leave", "Ask for leave"], ["/account", "Tamil, Hindi or dark mode"]],
  student: [["/homework", "Hand in homework online"], ["/progress", "Your marks and attendance"], ["/library", "Reserve a library book"], ["/timetable", "Today's timetable"]],
  librarian: [["/library", "Lend a book"], ["/library?tab=loans&status=overdue", "Remind overdue readers"], ["/library?tab=reservations", "Reservations queue"], ["/library?tab=import", "Import books from a spreadsheet"]],
};

export default function GettingStarted() {
  const { user } = useAuth();
  const t = useT();
  const key = user ? `edupro.tour.${user.id}` : null;
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!key) return;
    try {
      setShow(window.localStorage.getItem(key) !== "done");
    } catch {
      setShow(false);
    }
  }, [key]);
  const tips = TIPS[user?.role];
  if (!show || !tips) return null;
  const done = () => {
    try { window.localStorage.setItem(key, "done"); } catch { /* not saved */ }
    setShow(false);
  };
  return (
    <section aria-labelledby="getting-started" className="relative overflow-hidden rounded-2xl mb-6 border border-primary/15 bg-gradient-to-r from-primary/15 via-primary/5 to-sky-100/60 p-4 md:p-6">
      <svg className="pointer-events-none absolute right-24 top-6 hidden md:block text-primary/30" width="60" height="40" aria-hidden="true">
        {[0, 1, 2].map((r) => [0, 1, 2, 3].map((c) => <circle key={`${r}${c}`} cx={6 + c * 14} cy={6 + r * 14} r="2.5" fill="currentColor" />))}
      </svg>
      <button type="button" className="btn btn-ghost btn-sm btn-circle absolute right-2 top-2" aria-label={t("Got it")} title={t("Got it")} onClick={done}>
        <Icon name="x" className="w-4 h-4" />
      </button>
      <div className="flex items-center gap-6">
        <BooksIllustration className="hidden md:block w-40 h-32 shrink-0" />
        <div className="min-w-0 flex-1">
          <h2 id="getting-started" className="text-xl md:text-2xl font-bold text-slate-900">{t("Getting started")}</h2>
          <p className="hidden sm:block text-sm text-slate-600 mt-1">{t("Quick actions to get you going")}</p>
          <ol className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {tips.map(([href, text], i) => (
              <li key={i}>
                <Link href={href}>
                  <a className="flex h-full items-center gap-3 rounded-xl bg-white/90 px-3 py-2.5 text-sm font-medium text-slate-700 shadow-sm hover:shadow-md hover:text-primary transition">
                    <span className="w-7 h-7 shrink-0 rounded-full bg-primary text-primary-content text-xs font-semibold grid place-items-center">{i + 1}</span>
                    <span className="leading-snug">{t(text)}</span>
                  </a>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
