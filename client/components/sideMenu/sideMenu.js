import { ROLE_LABEL } from "../../constants";
import Link from "next/link";
import { useRouter } from "next/router";
import { sidebarItems } from "../../data/data";
import { Avatar } from "../common";
import { useAuth } from "../../context/auth";
import Icon from "../common/Icon";
import { useT } from "../../lib/i18n";

export const isActive = (pathname, link) =>
  link === "/" ? pathname === "/" : pathname === link || pathname.startsWith(`${link}/`);

const Sidemenu = () => {
  const router = useRouter();
  const { user, signOut, can } = useAuth();
  const t = useT();

  return (
    <nav className="w-64 h-screen sticky top-0 bg-white border-r border-slate-200 flex flex-col" aria-label="Main">
      <Link href="/">
        <a className="block px-7 pt-5 pb-3 text-2xl font-bold text-primary">EduPro</a>
      </Link>
      <ul className="space-y-0.5 flex-1 overflow-y-auto px-4 pb-4">
        {sidebarItems(can, user?.role).map((item, i, all) => {
          const active = isActive(router.pathname, item.link);
          const heading = item.group && item.group !== all[i - 1]?.group ? item.group : null;
          return (
            <li key={item.link}>
              {heading && <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 px-3 mt-4 mb-1">{heading}</p>}
              <Link href={item.link}>
                <a
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${
                    active ? "bg-primary/10 text-primary font-medium" : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <Icon name={item.icon} />
                  {t(`nav.${item.name}`)}
                </a>
              </Link>
            </li>
          );
        })}
      </ul>
      {user && (
        <div className="border-t border-slate-100 p-4 bg-white">
          <Link href="/account">
            <a className="flex items-center gap-3 px-3 py-1 rounded-lg hover:bg-slate-100">
              <Avatar person={{ name: user.name || user.username, photoUrl: user.photoUrl }} size="w-9 h-9" text="text-xs" />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-slate-700 truncate">{user.name || user.username}</span>
                <span className="block text-xs text-slate-500">{ROLE_LABEL[user.role] || user.role}</span>
              </span>
            </a>
          </Link>
          <button className="btn btn-ghost btn-sm w-full justify-start gap-2 mt-2 font-normal" onClick={signOut}>
            <Icon name="logout" className="w-4 h-4" />
            {t("Sign out")}
          </button>
        </div>
      )}
    </nav>
  );
};

export default Sidemenu;
