import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Avatar } from "./index";
import Icon from "./Icon";
import { useAuth } from "../../context/auth";
import { ROLE_LABEL } from "../../constants";
import { useT } from "../../lib/i18n";

// Top-bar account button: photo and name, opening My account / Sign out.
export default function UserMenu() {
  const { user, signOut } = useAuth();
  const t = useT();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  if (!user) return null;
  const name = user.name || user.username;
  return (
    <div className="relative" ref={ref}>
      <button type="button" className="flex items-center gap-2 rounded-full pl-1 pr-2 py-1 hover:bg-white" aria-haspopup="menu" aria-expanded={open} aria-label={`${name}, account menu`} onClick={() => setOpen((o) => !o)}>
        <Avatar person={{ name, photoUrl: user.photoUrl }} size="w-9 h-9" text="text-xs" />
        <span className="text-sm font-medium text-slate-800 max-w-[10rem] truncate">{name}</span>
        <Icon name="chevronDown" className="w-4 h-4 text-slate-500" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-40 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
          <p className="px-3 py-2 text-xs text-slate-500">{ROLE_LABEL[user.role]} · @{user.username}</p>
          <Link href="/account"><a role="menuitem" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-100"><Icon name="account" className="w-4 h-4" />{t("nav.My account")}</a></Link>
          <button type="button" role="menuitem" className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-100" onClick={signOut}><Icon name="logout" className="w-4 h-4" />{t("Sign out")}</button>
        </div>
      )}
    </div>
  );
}
