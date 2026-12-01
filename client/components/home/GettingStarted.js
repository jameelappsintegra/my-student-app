import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "../../context/auth";
import { useT } from "../../lib/i18n";
import Icon from "../common/Icon";
import { Dialog } from "../common";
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

// Opens the guide from anywhere on the home screen (e.g. "Learn More").
export const openGuide = () => window.dispatchEvent(new Event("edupro:guide"));

export default function GettingStarted() {
  const { user } = useAuth();
  const t = useT();
  const key = user ? `edupro.tour.${user.id}` : null;
  const [show, setShow] = useState(false);
  const [guide, setGuide] = useState(false);
  useEffect(() => {
    if (!key) return;
    try {
      setShow(window.localStorage.getItem(key) !== "done");
    } catch {
      setShow(false);
    }
  }, [key]);
  useEffect(() => {
    const open = () => setGuide(true);
    window.addEventListener("edupro:guide", open);
    return () => window.removeEventListener("edupro:guide", open);
  }, []);
  const tips = TIPS[user?.role];
  if (!tips) return null;
  const hide = () => {
    try { window.localStorage.setItem(key, "done"); } catch { /* not saved */ }
    setShow(false);
    setGuide(false);
  };
  const steps = (cls) => tips.map(([href, text], i) => (
    <li key={i}>
      <Link href={href}>
        <a className={cls}>
          <span className="w-6 h-6 sm:w-7 sm:h-7 shrink-0 rounded-full bg-primary text-primary-content text-sm font-semibold grid place-items-center">{i + 1}</span>
          <span className="leading-snug">{t(text)}</span>
        </a>
      </Link>
    </li>
  ));
  return (
    <>
      {show && (
        <section aria-labelledby="getting-started" className="getting-started relative overflow-hidden rounded-2xl mb-4 sm:mb-5 border border-white shadow-sm p-3 sm:px-4 sm:py-4 md:pl-3 md:pr-6 md:py-4">
          <svg className="pointer-events-none absolute right-48 top-7 hidden lg:block text-primary/25" width="44" height="40" aria-hidden="true">
            {[[22, 4], [8, 12], [22, 20], [36, 12], [8, 28], [22, 36], [36, 28]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="2.6" fill="currentColor" />)}
          </svg>
          <div className="flex items-center gap-5">
            <BooksIllustration className="hidden md:block w-40 h-32 shrink-0 -my-3" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                  <h2 id="getting-started" className="text-xl sm:text-2xl md:text-[28px] font-bold text-slate-900 leading-tight">{t("Getting Started")}</h2>
                  <p className="hidden sm:block text-sm text-slate-700 mt-1">{t("Quick actions to manage your school efficiently")}</p>
                </div>
                <button type="button" onClick={() => setGuide(true)} className="btn btn-sm h-9 sm:h-10 min-h-0 rounded-xl border-primary bg-white/70 text-primary hover:bg-white hover:border-primary gap-2 normal-case text-sm font-semibold px-3 sm:px-4">
                  {t("View Guide")}<Icon name="arrowRight" className="w-4 h-4" />
                </button>
              </div>
              <ol className="mt-2.5 sm:mt-3 grid grid-cols-2 gap-2 sm:gap-3 xl:flex xl:flex-nowrap [&>li]:min-w-0">
                {steps("flex h-full items-center gap-2 sm:gap-3 rounded-xl bg-white/95 px-2.5 sm:px-3.5 py-2 sm:py-2.5 text-[13px] sm:text-sm font-medium text-slate-800 shadow-sm hover:shadow-md hover:text-primary transition")}
              </ol>
            </div>
          </div>
        </section>
      )}
      {guide && (
        <Dialog
          title={t("Getting Started")}
          onClose={() => setGuide(false)}
          footer={(
            <>
              {show && <button type="button" className="btn btn-ghost" onClick={hide}>{t("Hide Getting Started")}</button>}
              {!show && <button type="button" className="btn btn-ghost" onClick={() => { try { window.localStorage.removeItem(key); } catch { /* not saved */ } setShow(true); setGuide(false); }}>{t("Show on home screen")}</button>}
              <button type="button" className="btn btn-primary" onClick={() => setGuide(false)}>{t("Done")}</button>
            </>
          )}
        >
          <p className="text-sm text-slate-600 mb-4">{t("Start with these steps. Each one opens the right page.")}</p>
          <ol className="space-y-2">
            {steps("flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-3 text-sm font-medium text-slate-800 hover:border-primary hover:text-primary")}
          </ol>
        </Dialog>
      )}
    </>
  );
}
