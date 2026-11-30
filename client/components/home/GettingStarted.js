import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "../../context/auth";
import { useT } from "../../lib/i18n";

// A few tips per role, shown on the home screen until dismissed (per
// person, on this device).
const TIPS = {
  admin: [["/users", "Create logins for staff, parents and students under Users (a whole class of students at once)."], ["/settings", "Set each school's currency, time zone, grading and holidays in School settings."], ["/reports", "Reports download as CSV for Excel."], ["/account", "Switch to dark mode or Tamil/Hindi under My account."]],
  principal: [["/results", "Marks stay drafts until you publish them in Publish results; then parents see them."], ["/insights", "Class insights shows who needs attention in each class."], ["/certificates", "Issue TCs and bonafide certificates; each has a code anyone can verify."], ["/settings", "Holidays and grading for your school are in School settings."]],
  teacher: [["/", "Take attendance from the class cards below; Insights shows how each class is doing."], ["/homework", "Post homework; switch on “Students hand in online” to mark it in the app."], ["/insights", "Class insights flags low attendance, failed exams and missing homework."], ["/account", "Change your photo and password under My account."]],
  parent: [["/progress", "Progress shows marks, attendance and homework for each child."], ["/fees", "Fees & receipts lists every bill; print a receipt for any payment."], ["/leave", "Ask for leave from Leave; the class teacher approves it."], ["/account", "Choose Tamil or Hindi, or dark mode, under My account."]],
  student: [["/homework", "Hand in homework online and see your teacher's marks and feedback."], ["/progress", "My progress shows your marks and attendance through the year."], ["/library", "Reserve a library book that's out; you'll be told when it's ready."], ["/timetable", "Your timetable shows one day at a time on your phone."]],
  librarian: [["/library", "Lend a book from the Catalogue: find the student by name or admission number."], ["/library?tab=loans&status=overdue", "Send overdue reminders to students and parents in one tap."], ["/library?tab=reservations", "Reserved books are kept for the student who's next in the queue."], ["/library?tab=import", "Add your whole catalogue from a spreadsheet with Import."]],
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
    <section className="rounded-xl border border-primary/30 bg-primary/5 p-4 mb-4" aria-labelledby="getting-started">
      <div className="flex justify-between items-start gap-3">
        <h2 id="getting-started" className="font-semibold text-slate-900">{t("Getting started")}</h2>
        <button className="btn btn-ghost btn-sm" onClick={done}>{t("Got it")}</button>
      </div>
      <ol className="mt-2 grid gap-2 sm:grid-cols-2">
        {tips.map(([href, text], i) => (
          <li key={i} className="flex gap-3 text-sm text-slate-700">
            <span className="w-6 h-6 shrink-0 rounded-full bg-primary text-primary-content text-xs font-semibold flex items-center justify-center">{i + 1}</span>
            <Link href={href}><a className="hover:underline">{t(text)}</a></Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
