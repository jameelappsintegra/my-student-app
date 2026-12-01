// Top-bar theme switch: light / dark / automatic for this device and, for
// people the super admin allows, the dashboard look (Classic or Welcome).
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Icon from "./Icon";
import { setPref, usePrefs } from "../../lib/preferences";
import useAppearance, { setAppearance } from "../../hooks/useAppearance";
import { api } from "../../services/api";
import { useT } from "../../lib/i18n";

const MODES = [["light", "Light", "sun"], ["dark", "Dark", "moon"], ["system", "Auto", "monitor"]];
const LOOKS = [["classic", "Classic"], ["welcome", "Welcome"]];

function Option({ checked, onClick, icon, children }) {
  return (
    <button type="button" role="menuitemradio" aria-checked={checked} onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm ${checked ? "bg-primary/10 text-primary font-medium" : "text-slate-700 hover:bg-slate-100"}`}>
      {icon && <Icon name={icon} className="w-4 h-4" />}
      <span className="flex-1 text-left">{children}</span>
      {checked && <Icon name="check" className="w-4 h-4" />}
    </button>
  );
}

export default function ThemeMenu() {
  const t = useT();
  const prefs = usePrefs();
  const look = useAppearance();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(null);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  const chooseLook = async (theme) => {
    setError(null);
    try { setAppearance((await api.appearance.setMine(theme)).data); } catch (err) { setError(err.message); }
  };

  return (
    <div className="relative" ref={ref}>
      <button type="button" className="btn btn-ghost btn-sm btn-circle" aria-haspopup="menu" aria-expanded={open} aria-label={t("Theme")} title={t("Theme")} onClick={() => setOpen((o) => !o)}>
        <Icon name="palette" />
      </button>
      {open && (
        <div role="menu" aria-label={t("Theme")} className="absolute right-0 z-40 mt-2 w-60 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
          <p className="px-3 pt-1.5 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{t("Appearance")}</p>
          {MODES.map(([k, l, icon]) => <Option key={k} icon={icon} checked={prefs.mode === k} onClick={() => setPref("mode", k)}>{t(l)}</Option>)}
          {look?.canSwitch && (
            <>
              <div className="my-1.5 border-t border-slate-100" />
              <p className="px-3 pt-1 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{t("Dashboard look")}</p>
              {LOOKS.map(([k, l]) => <Option key={k} icon="look" checked={look.theme === k} onClick={() => chooseLook(k)}>{t(l)}</Option>)}
            </>
          )}
          {look?.menu?.manage && (
            <>
              <div className="my-1.5 border-t border-slate-100" />
              <Link href="/account#menu-settings"><a role="menuitem" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-100" onClick={() => setOpen(false)}><Icon name="menuList" className="w-4 h-4" />{t("Menu settings")}</a></Link>
            </>
          )}
          {error && <p className="px-3 py-2 text-xs text-error" role="alert">{error}</p>}
        </div>
      )}
    </div>
  );
}
