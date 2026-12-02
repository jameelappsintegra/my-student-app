import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import Sidemenu, { isActive } from "../sideMenu/sideMenu";
import menuItems, { tabItems } from "../../data/data";
import { useAuth } from "../../context/auth";
import GlobalSearch from "../search/GlobalSearch";
import Icon from "../common/Icon";
import NotificationBell from "../common/NotificationBell";
import UserMenu from "../common/UserMenu";
import ThemeMenu from "../common/ThemeMenu";
import { useHiddenMenu } from "../../hooks/useAppearance";
import { useT } from "../../lib/i18n";

// Desktop: sidebar + top search bar. Phone: app bar, bottom tab bar and a
// full-screen search, like a native app.
const Layout = ({ title, back, children }) => {
  const router = useRouter();
  const { can, user } = useAuth();
  const t = useT();
  const canSearch = can("students.search");
  const hidden = useHiddenMenu();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  // The page's own menu item (longest matching link), for its icon in the app bar.
  const page = menuItems.filter((m) => m.link !== "/" && isActive(router.pathname, m.link)).sort((a, b) => b.link.length - a.link.length)[0];

  useEffect(() => {
    setMenuOpen(false);
    setSearchOpen(false);
  }, [router.asPath]);

  return (
    <>
      <Head>
        <title>{title ? `${title} · EduPro` : "EduPro"}</title>
      </Head>
      <div className="drawer drawer-mobile">
        <input
          id="edupro-drawer"
          type="checkbox"
          className="drawer-toggle"
          checked={menuOpen}
          onChange={(e) => setMenuOpen(e.target.checked)}
        />
        <div className="drawer-content flex flex-col bg-slate-50 app-canvas min-h-screen">
          {/* Phone app bar */}
          <header className="app-bar lg:hidden sticky top-0 z-30 flex items-center gap-1 backdrop-blur px-1.5 pt-[env(safe-area-inset-top)] h-14 box-content">
            {back ? (
              <button className="btn btn-ghost btn-sm btn-circle" aria-label="Back" onClick={() => router.back()}>
                <Icon name="back" />
              </button>
            ) : (
              <label htmlFor="edupro-drawer" className="btn btn-ghost btn-sm btn-circle" aria-label={t("Open menu")}>
                <Icon name="menu" />
              </label>
            )}
            <span className="flex items-center gap-2 min-w-0 flex-1 px-1">
              {page && !back && <Icon name={page.icon} className="w-6 h-6 shrink-0 text-primary" />}
              <span className="text-lg font-bold text-slate-900 truncate">{title ? t(`nav.${title}`) : "EduPro"}</span>
            </span>
            <ThemeMenu />
            <NotificationBell />
            {canSearch && (
              <button className="btn btn-ghost btn-sm btn-circle" aria-label="Search students" onClick={() => setSearchOpen(true)}>
                <Icon name="search" />
              </button>
            )}
          </header>

          {/* Desktop search bar */}
          <div className="hidden lg:flex items-center gap-4 sticky top-0 z-30 bg-slate-50/90 app-canvas-bar backdrop-blur px-8 py-3">
            {canSearch ? <GlobalSearch className="max-w-2xl flex-1 top-search" /> : <div className="flex-1" />}
            <div className="ml-auto flex items-center gap-3">
              <ThemeMenu />
              <NotificationBell />
              <span className="h-8 w-px bg-slate-200" aria-hidden="true" />
              <UserMenu />
            </div>
          </div>

          <main className="flex-1 px-4 pt-2 pb-[5.5rem] sm:p-4 sm:pb-20 md:px-8 md:pt-5 md:pb-8 lg:pl-8 lg:pr-6 lg:pb-8 max-w-[96rem] w-full">{children}</main>

          {/* Phone bottom tabs */}
          <nav className="btm-nav app-tabs lg:hidden z-30 bg-white h-16 pb-[env(safe-area-inset-bottom)] box-content" aria-label="Tabs">
            {tabItems(can, user?.role, hidden).map((item) => {
                const active = isActive(router.pathname, item.link);
                return (
                  <Link key={item.link} href={item.link}>
                    <a className={active ? "active text-primary" : "text-slate-500"} aria-current={active ? "page" : undefined}>
                      <Icon name={item.icon} />
                      <span className="btm-nav-label text-xs">{t(`tab.${item.short}`)}</span>
                    </a>
                  </Link>
                );
              })}
          </nav>
        </div>
        <div className="drawer-side">
          <label htmlFor="edupro-drawer" className="drawer-overlay" />
          <Sidemenu />
        </div>
      </div>

      {searchOpen && (
        <div className="fixed inset-0 z-50 bg-white lg:hidden flex flex-col pt-[env(safe-area-inset-top)]" role="dialog" aria-label="Search students">
          <div className="flex items-start gap-2 p-3 border-b border-slate-200">
            <GlobalSearch autoFocus className="flex-1" onNavigate={() => setSearchOpen(false)} />
            <button className="btn btn-ghost" onClick={() => setSearchOpen(false)}>Cancel</button>
          </div>
          <p className="p-4 text-sm text-slate-500">Name or admission no.</p>
        </div>
      )}
    </>
  );
};

export default Layout;
