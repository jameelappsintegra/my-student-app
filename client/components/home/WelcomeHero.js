// The "Welcome" look's banner at the top of every role's home screen.
import Link from "next/link";
import Icon from "../common/Icon";
import { useAuth } from "../../context/auth";
import { DeskIllustration } from "./Illustrations";

// The one most useful next step for each role.
const ACTION = {
  admin: ["#dashboard-stats", "Go to dashboard"],
  schooladmin: ["/admissions", "Review applications"],
  principal: ["#dashboard-stats", "Go to dashboard"],
  teacher: ["/attendance", "Take attendance"],
  parent: ["/progress", "See progress"],
  student: ["/homework", "My homework"],
  librarian: ["/library", "Lend a book"],
};

export default function WelcomeHero() {
  const { user } = useAuth();
  if (!user) return null;
  const name = user.name || user.username;
  const [href, label] = ACTION[user.role] || ACTION.admin;
  const cls = "btn bg-white text-slate-900 border-0 hover:bg-slate-100 rounded-xl gap-1 mt-5 shadow";
  const inner = <>{label}<Icon name="arrowRight" className="w-4 h-4" /></>;
  return (
    <section className="welcome-hero relative overflow-hidden rounded-2xl mb-6 text-white p-6 md:p-8 min-h-[11rem]">
      <div className="relative z-10 max-w-xl">
        <h2 className="text-2xl md:text-3xl font-bold">Welcome back, {name}!</h2>
        <p className="mt-1 text-white/85">Let&apos;s make this academic year a success together.</p>
        {href.startsWith("#") ? <a href={href} className={cls}>{inner}</a> : <Link href={href}><a className={cls}>{inner}</a></Link>}
      </div>
      <DeskIllustration className="hidden md:block absolute right-6 bottom-0 w-72 h-48" />
    </section>
  );
}
