import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "../../context/auth";
import { useT } from "../../lib/i18n";
import Icon from "../common/Icon";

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
  // Open on wide screens; a one-line bar on phones.
  const [wide, setWide] = useState(false);
  useEffect(() => {
    try { setWide(window.matchMedia("(min-width: 1024px)").matches); } catch { setWide(false); }
  }, []);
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
    <details className="group rounded-xl border border-primary/30 bg-primary/5 mb-4" open={wide} aria-labelledby="getting-started">
      <summary className="flex items-center gap-3 px-4 py-3 cursor-pointer list-none">
        <Icon name="info" className="w-5 h-5 text-primary shrink-0" />
        <span id="getting-started" className="font-semibold text-slate-900 flex-1">{t("Getting started")} <span className="font-normal text-slate-500">· {tips.length}</span></span>
        <Icon name="chevronDown" className="w-4 h-4 text-slate-500 transition-transform group-open:rotate-180" />
        <button type="button" className="btn btn-ghost btn-sm btn-circle" aria-label={t("Got it")} onClick={(e) => { e.preventDefault(); done(); }}><Icon name="x" className="w-4 h-4" /></button>
      </summary>
      <ol className="px-4 pb-3 grid grid-cols-1 gap-1 sm:grid-cols-2">
        {tips.map(([href, text], i) => (
          <li key={i}>
            <Link href={href}><a className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm text-slate-700 hover:bg-white/60"><span className="w-6 h-6 shrink-0 rounded-full bg-primary text-primary-content text-xs font-semibold grid place-items-center">{i + 1}</span>{t(text)}</a></Link>
          </li>
        ))}
      </ol>
    </details>
  );
}
