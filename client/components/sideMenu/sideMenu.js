import { ROLE_LABEL } from "../../constants";
import Link from "next/link";
import { useRouter } from "next/router";
import { sidebarItems } from "../../data/data";
import { Avatar } from "../common";
import { useAuth } from "../../context/auth";
import Icon from "../common/Icon";
import { useT } from "../../lib/i18n";
import { setPref, usePrefs } from "../../lib/preferences";

export const isActive = (pathname, link) =>
  link === "/" ? pathname === "/" : pathname === link || pathname.startsWith(`${link}/`);

// The side menu. On desktop it can be collapsed to an icon rail (the
// choice is remembered on this device); in the phone drawer it is always
// shown in full.
const Sidemenu = () => {
  const router = useRouter();
  const { user, signOut, can } = useAuth();
  const t = useT();
  const { sidebar } = usePrefs();
  const collapsed = sidebar === "collapsed";
  // Only on desktop: classes that apply when collapsed.
  const rail = (cls) => (collapsed ? cls : "");
  const toggle = () => setPref("sidebar", collapsed ? "open" : "collapsed");

  return (
    <nav
      id="edupro-sidebar"
      aria-label="Main"
      className={`side-nav relative w-64 ${rail("lg:w-20")} h-screen sticky top-0 flex flex-col overflow-hidden text-slate-200 transition-[width] duration-200`}
    >
      <div className={`flex items-center gap-3 px-5 pt-5 pb-4 ${rail("lg:flex-col lg:px-2 lg:gap-2")}`}>
        <Link href="/">
          <a className="flex items-center gap-3 min-w-0" aria-label="EduPro home">
            <span className="w-10 h-10 shrink-0 rounded-xl bg-primary text-primary-content grid place-items-center shadow-lg shadow-black/20">
              <Icon name="logo" className="w-6 h-6" />
            </span>
            <span className={`min-w-0 ${rail("lg:hidden")}`}>
              <span className="block text-xl font-bold text-white leading-tight">EduPro</span>
              <span className="block text-[11px] text-slate-300/80 whitespace-nowrap">Student Management</span>
            </span>
          </a>
        </Link>
        <button
          type="button"
          onClick={toggle}
          aria-controls="edupro-sidebar"
          aria-expanded={!collapsed}
          aria-label={collapsed ? t("Show menu") : t("Hide menu")}
          title={collapsed ? t("Show menu") : t("Hide menu")}
          className={`hidden lg:grid ml-auto w-8 h-8 place-items-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 ${rail("lg:ml-0")}`}
        >
          <Icon name={collapsed ? "chevronRight" : "back"} className="w-4 h-4" />
        </button>
      </div>

      <ul className={`space-y-0.5 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-4 side-scroll ${rail("lg:px-2")}`}>
        {sidebarItems(can, user?.role).map((item, i, all) => {
          const active = isActive(router.pathname, item.link);
          const heading = item.group && item.group !== all[i - 1]?.group ? item.group : null;
          const label = t(`nav.${item.name}`);
          return (
            <li key={item.link}>
              {heading && (
                <>
                  <p className={`text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-3 mt-5 mb-1.5 ${rail("lg:hidden")}`}>{heading}</p>
                  {collapsed && <hr className="hidden lg:block border-white/10 mx-2 my-3" />}
                </>
              )}
              <Link href={item.link}>
                <a
                  aria-current={active ? "page" : undefined}
                  title={collapsed ? label : undefined}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] transition-colors ${rail("lg:justify-center lg:px-0")} ${
                    active ? "bg-primary text-primary-content font-medium shadow-lg shadow-black/20" : "text-slate-300 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <Icon name={item.icon} className="w-5 h-5 shrink-0" />
                  <span className={`truncate ${rail("lg:sr-only")}`}>{label}</span>
                </a>
              </Link>
            </li>
          );
        })}
      </ul>

      {user && (
        <div className={`relative z-10 p-3 ${rail("lg:px-2")}`}>
          <Link href="/account">
            <a
              title={collapsed ? user.name || user.username : undefined}
              className={`flex items-center gap-3 rounded-xl bg-white/5 border border-white/10 px-3 py-2.5 hover:bg-white/10 ${rail("lg:justify-center lg:px-0")}`}
            >
              <Avatar person={{ name: user.name || user.username, photoUrl: user.photoUrl }} size="w-9 h-9" text="text-xs" />
              <span className={`min-w-0 ${rail("lg:sr-only")}`}>
                <span className="block text-sm font-medium text-white truncate">{user.name || user.username}</span>
                <span className="block text-xs text-slate-400">{ROLE_LABEL[user.role] || user.role}</span>
              </span>
            </a>
          </Link>
          <button
            className={`w-full flex items-center gap-2 rounded-lg px-3 py-2 mt-2 text-sm text-slate-300 hover:text-white hover:bg-white/10 ${rail("lg:justify-center lg:px-0")}`}
            onClick={signOut}
            title={collapsed ? t("Sign out") : undefined}
          >
            <Icon name="logout" className="w-4 h-4 shrink-0" />
            <span className={rail("lg:sr-only")}>{t("Sign out")}</span>
          </button>
        </div>
      )}

      {/* Soft waves along the bottom edge. */}
      <svg className="pointer-events-none absolute bottom-0 left-0 w-full h-40 text-white" viewBox="0 0 256 160" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 70c60-30 120 40 256-10v100H0z" fill="currentColor" fillOpacity="0.04" />
        <path d="M0 110c80-40 150 30 256-20v70H0z" fill="currentColor" fillOpacity="0.05" />
      </svg>
    </nav>
  );
};

export default Sidemenu;
