import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Icon from "./Icon";

// Secondary actions behind a "more" button, so each card or row shows one
// main action. items: [{ label, icon, onClick | href, danger }]
export default function ActionMenu({ items, label = "More actions" }) {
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
  const shown = items.filter(Boolean);
  if (!shown.length) return null;
  return (
    <div className="relative" ref={ref}>
      <button type="button" className="btn btn-ghost btn-sm btn-square" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon name="dots" className="w-5 h-5" />
      </button>
      {open && (
        <ul role="menu" className="absolute right-0 z-40 mt-1 min-w-[11rem] rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
          {shown.map((it) => {
            const cls = `flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-left hover:bg-slate-100 ${it.danger ? "text-error" : "text-slate-700"}`;
            const body = <>{it.icon && <Icon name={it.icon} className="w-4 h-4" />}{it.label}</>;
            return (
              <li key={it.label} role="none">
                {it.href ? (
                  <Link href={it.href}><a role="menuitem" className={cls}>{body}</a></Link>
                ) : (
                  <button type="button" role="menuitem" className={cls} onClick={() => { setOpen(false); it.onClick(); }}>{body}</button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
