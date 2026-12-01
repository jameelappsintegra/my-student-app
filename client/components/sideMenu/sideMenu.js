import { ROLE_LABEL } from "../../constants";
import Link from "next/link";
import { useRouter } from "next/router";
import { sidebarItems } from "../../data/data";
import { Avatar } from "../common";
import { useAuth } from "../../context/auth";
import Icon from "../common/Icon";
import { useT } from "../../lib/i18n";
import { setPref, usePrefs } from "../../lib/preferences";
import { useHiddenMenu } from "../../hooks/useAppearance";

// EduPro mark: three stacked blue layers.
function LogoMark({ className }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="edupro-logo" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6aa0ff" />
          <stop offset="1" stopColor="#1769f5" />
        </linearGradient>
      </defs>
      <path d="M24 3 3 13.5 24 24l21-10.5z" fill="url(#edupro-logo)" />
      <path d="M3 21.5 24 32l21-10.5v5.2L24 37.2 3 26.7z" fill="#3a80f7" />
      <path d="M3 30.5 24 41l21-10.5v5.2L24 46.2 3 35.7z" fill="#1769f5" />
      <path d="M8 16l16 8 16-8" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="1.2" />
    </svg>
  );
}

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
  const hidden = useHiddenMenu();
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
      <div className={`flex items-center gap-3 px-5 pt-5 pb-5 ${rail("lg:flex-col lg:px-2 lg:gap-2")}`}>
        <Link href="/">
          <a className="flex items-center gap-3 min-w-0" aria-label="EduPro home">
            <LogoMark className="w-11 h-11 shrink-0" />
            <span className={`min-w-0 ${rail("lg:hidden")}`}>
              <span className="block text-[22px] font-bold text-white leading-tight tracking-tight">EduPro</span>
              <span className="block text-xs text-slate-300 whitespace-nowrap">Student Management</span>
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

      <ul className={`relative z-10 space-y-0.5 flex-1 overflow-y-auto overflow-x-hidden px-4 pb-4 side-scroll ${rail("lg:px-2")}`}>
        {sidebarItems(can, user?.role, hidden).map((item, i, all) => {
          const active = isActive(router.pathname, item.link);
          const heading = item.group && item.group !== all[i - 1]?.group ? item.group : null;
          const label = t(`nav.${item.name}`);
          return (
            <li key={item.link}>
              {heading && (
                <>
                  <p className={`text-xs font-semibold uppercase tracking-wide text-slate-300/90 px-3 mt-5 mb-1.5 ${rail("lg:hidden")}`}>{heading}</p>
                  {collapsed && <hr className="hidden lg:block border-white/10 mx-2 my-3" />}
                </>
              )}
              <Link href={item.link}>
                <a
                  aria-current={active ? "page" : undefined}
                  title={collapsed ? label : undefined}
                  className={`flex items-center gap-4 rounded-xl px-3 text-sm transition-colors ${rail("lg:justify-center lg:px-0")} ${
                    active ? "py-2.5 bg-primary text-primary-content font-semibold shadow-lg shadow-primary/30" : "py-[7px] text-slate-200 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <Icon name={active && item.icon === "home" ? "homeSolid" : item.icon} className="w-5 h-5 shrink-0" />
                  <span className={`truncate ${rail("lg:sr-only")}`}>{label}</span>
                </a>
              </Link>
            </li>
          );
        })}
      </ul>

      {user && (
        <div className={`relative z-10 px-4 pt-3 pb-4 ${rail("lg:px-2")}`}>
          <Link href="/account">
            <a
              title={collapsed ? user.name || user.username : undefined}
              className={`flex items-center gap-3 rounded-2xl bg-white/[0.06] border border-white/10 px-4 py-3.5 shadow-lg shadow-black/10 hover:bg-white/10 ${rail("lg:justify-center lg:px-0")}`}
            >
              <Avatar person={{ name: user.name || user.username, photoUrl: user.photoUrl }} size="w-10 h-10" text="text-sm" />
              <span className={`min-w-0 ${rail("lg:sr-only")}`}>
                <span className="block text-sm font-semibold text-white truncate">{user.name || user.username}</span>
                <span className="block text-xs text-slate-300">{ROLE_LABEL[user.role] || user.role}</span>
              </span>
            </a>
          </Link>
          <button
            className={`w-full flex items-center gap-3 rounded-lg px-3 py-2 mt-3 text-sm text-slate-200 hover:text-white hover:bg-white/10 ${rail("lg:justify-center lg:px-0")}`}
            onClick={signOut}
            title={collapsed ? t("Sign out") : undefined}
          >
            <Icon name="logout" className="w-5 h-5 shrink-0" />
            <span className={rail("lg:sr-only")}>{t("Sign out")}</span>
          </button>
        </div>
      )}

      {/* Blue waves along the bottom edge. */}
      <svg className="pointer-events-none absolute z-0 bottom-0 left-0 w-full h-64" viewBox="0 0 256 256" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 120c70-10 120-60 256-80v216H0z" fill="#2a4a9e" fillOpacity="0.28" />
        <path d="M0 190c90-10 150-70 256-60v126H0z" fill="#2f57b8" fillOpacity="0.35" />
        <path d="M0 236c90 0 160-40 256-40v60H0z" fill="#3563cc" fillOpacity="0.35" />
      </svg>
    </nav>
  );
};

export default Sidemenu;
