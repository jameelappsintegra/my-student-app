import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Icon from "./Icon";
import { translate } from "../../lib/i18n";
import { getPref } from "../../lib/preferences";

// Page title and actions. On phones the app bar already shows the title, so
// the heading is kept for screen readers only and the subtitle is hidden.
export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 ${actions ? "mb-3 sm:mb-4" : "mb-0"} lg:mb-6`}>
      <div className="min-w-0">
        <h1 className="sr-only lg:not-sr-only text-2xl md:text-[26px] font-semibold text-slate-900">{title}</h1>
        {subtitle && <p className="hidden lg:block text-sm text-slate-500 mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2 justify-end ml-auto">{actions}</div>}
    </div>
  );
}

export function Card({ title, children, className = "", id }) {
  return (
    <section
      id={id}
      className={`card-soft bg-white rounded-2xl border border-slate-200 p-4 md:p-5 ${className}`}
    >
      {title && (
        <h2 className="text-base font-semibold text-slate-800 mb-3 sm:mb-4">{title}</h2>
      )}
      {children}
    </section>
  );
}

// Grey placeholder shapes while data loads (feels faster than a spinner).
// The label is for screen readers.
export function Loading({ label = "Loading…", rows = 3 }) {
  return (
    <div className="py-4 space-y-3" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">{label}</span>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => <div key={i} className={`skeleton h-20 ${i > 1 ? "hidden lg:block" : ""}`} />)}
      </div>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3" aria-hidden="true">
          <div className="skeleton w-10 h-10 rounded-full shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-3" style={{ width: `${70 - i * 12}%` }} />
            <div className="skeleton h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

// A summary number with a label and an optional hint or link.
export function StatTile({ label, value, hint, tone = "", href, icon, as: As = "div" }) {
  const body = (
    <As className={`rounded-2xl bg-white border border-slate-200 p-3 md:p-4 h-full flex gap-3 ${href ? "transition-colors hover:border-primary/50" : ""}`}>
      {icon && <span className="w-9 h-9 shrink-0 rounded-lg bg-primary/10 text-primary grid place-items-center" aria-hidden="true"><Icon name={icon} className="w-5 h-5" /></span>}
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-medium text-slate-500 truncate">{label}</span>
        <span className={`block text-xl md:text-2xl font-semibold mt-0.5 tabular-nums truncate ${tone}`}>{value}</span>
        {hint && <span className="block text-xs text-slate-500 mt-0.5 truncate">{hint}</span>}
      </span>
    </As>
  );
  if (!href) return body;
  return <Link href={href}><a className="block h-full rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{body}</a></Link>;
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="alert alert-error" role="alert">
      <div className="flex-1">
        <span>{error?.message || "Something went wrong."}</span>
      </div>
      {onRetry && (
        <button className="btn btn-sm" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, message, action, icon = "inbox" }) {
  return (
    <div className="text-center py-10 px-4">
      <Icon name={icon} className="w-10 h-10 mx-auto mb-2 text-slate-300" />
      <p className="font-medium text-slate-700">{title}</p>
      {message && (
        <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
          {message}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// Phones: the next page loads when the end of the list scrolls into view
// (or with "Show more"); no page numbers.
export function LoadMore({ pagination, onMore, loading }) {
  const ref = useRef(null);
  const hasMore = Boolean(pagination && pagination.page < pagination.totalPages);
  useEffect(() => {
    const el = ref.current;
    if (!hasMore || loading || !el || typeof IntersectionObserver === "undefined") return undefined;
    const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) onMore(); }, { rootMargin: "400px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, loading, pagination?.page]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!pagination || !pagination.total) return null;
  return (
    <div ref={ref} className="py-4 text-center text-sm text-slate-500" aria-live="polite">
      {loading ? (
        <span className="inline-flex items-center gap-2"><span className="loading loading-spinner loading-sm" />Loading more…</span>
      ) : hasMore ? (
        <button type="button" className="btn btn-ghost btn-sm" onClick={onMore}>Show more</button>
      ) : (
        <span>All {pagination.total} shown</span>
      )}
    </div>
  );
}

export function Pagination({ pagination, onPage }) {
  if (!pagination || pagination.totalPages <= 1) return null;
  const { page, totalPages, total } = pagination;
  return (
    <div className="flex items-center justify-between mt-4 text-sm text-slate-600">
      <span>
        Page {page} of {totalPages} · {total} total
      </span>
      <div className="btn-group">
        <button
          className="btn btn-sm"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          Previous
        </button>
        <button
          className="btn btn-sm"
          disabled={page >= totalPages}
          onClick={() => onPage(page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}

const AVATAR_TONES = ["bg-indigo-100 text-indigo-700", "bg-sky-100 text-sky-700", "bg-teal-100 text-teal-700", "bg-amber-100 text-amber-700", "bg-rose-100 text-rose-700", "bg-violet-100 text-violet-700"];

// Student photo, or initials on a tone picked from the name when there is none.
export function Avatar({ student, person, size = "w-10 h-10", text = "text-sm" }) {
  // `person` is a user ({ name, photoUrl }); `student` has first/last names.
  const who = student || person || {};
  const parts = who.name ? who.name.trim().split(/\s+/) : [who.firstName, who.lastName];
  const initials = `${parts[0]?.[0] || ""}${parts.length > 1 ? parts[parts.length - 1]?.[0] || "" : ""}`.toUpperCase();
  const label = who.name || `${who.firstName} ${who.lastName}`;
  if (who.photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={who.photoUrl}
        alt={`Photo of ${label}`}
        className={`${size} rounded-full object-cover bg-slate-100 shrink-0`}
        loading="lazy"
      />
    );
  }
  const tone = AVATAR_TONES[(initials.charCodeAt(0) + (initials.charCodeAt(1) || 0)) % AVATAR_TONES.length];
  return (
    <span
      className={`${size} ${text} ${tone} rounded-full font-semibold inline-flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

// Accessible modal; on phones it slides up from the bottom like a sheet.
export function Dialog({ title, children, onClose, footer }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="modal modal-open modal-bottom sm:modal-middle" role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal-box max-h-[90vh]">
        <div className="flex items-start justify-between gap-3 mb-3">
          <h3 className="font-semibold text-lg">{title}</h3>
          <button className="btn btn-ghost btn-sm btn-circle" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {children}
        {footer && <div className="modal-action flex-wrap">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, message, confirmLabel = "Delete", onConfirm, onClose, busy, error }) {
  return (
    <Dialog
      title={title}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
          <button className={`btn btn-error ${busy ? "loading" : ""}`} onClick={onConfirm} disabled={busy}>{confirmLabel}</button>
        </>
      }
    >
      <p className="text-sm text-slate-600">{message}</p>
      {error && <div className="alert alert-error mt-3 py-2"><span>{error.message}</span></div>}
    </Dialog>
  );
}

// A short message after an action, shown as a toast near the bottom of
// the screen (above the phone's tab bar) so it's seen wherever you've
// scrolled. Pass a string, or { text, tone: "error" } for a problem.
// Success messages fade after 6 seconds; problems stay until dismissed.
export function Notice({ message, tone = "success", onDismiss }) {
  const text = typeof message === "object" && message ? message.text : message;
  const kind = (typeof message === "object" && message?.tone) || tone;
  // Pages pass a new onDismiss each render; keep the latest without
  // restarting the timer.
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;
  const canDismiss = Boolean(onDismiss);
  useEffect(() => {
    if (!text || !canDismiss || kind === "error") return undefined;
    const t = setTimeout(() => dismiss.current?.(), 6000);
    return () => clearTimeout(t);
  }, [text, kind, canDismiss]);
  if (!text) return null;
  return (
    <div className="toast-host" role={kind === "error" ? "alert" : "status"} aria-live={kind === "error" ? "assertive" : "polite"}>
      <div className={`alert alert-${kind} toast-in shadow-lg py-2.5`}>
        <span>{text}</span>
        {onDismiss && <button className="btn btn-ghost btn-sm" onClick={onDismiss}>{translate(getPref("lang"), "Dismiss")}</button>}
      </div>
    </div>
  );
}

// const [confirm, dialog] = useConfirm();
// if (await confirm({ title, message, confirmLabel })) { ... }  and render {dialog}
export function useConfirm() {
  const [state, setState] = useState(null);
  const confirm = useCallback((opts) => new Promise((resolve) => setState({ ...opts, resolve })), []);
  const close = (ok) => { state?.resolve(ok); setState(null); };
  const dialog = state ? (
    <Dialog
      title={state.title}
      onClose={() => close(false)}
      footer={<><button className="btn btn-ghost" onClick={() => close(false)}>{state.cancelLabel || "Cancel"}</button><button className={`btn ${state.danger ? "btn-error" : "btn-primary"}`} onClick={() => close(true)}>{state.confirmLabel || "Confirm"}</button></>}
    >
      {state.message && <p className="text-sm text-slate-600">{state.message}</p>}
    </Dialog>
  ) : null;
  return [confirm, dialog];
}

// Filters on phones: the main search stays visible and the rest open from
// a "Filters" button; on wider screens everything shows inline.
export function FilterPanel({ active = 0, children }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn btn-sm md:hidden w-full col-span-full justify-between bg-white border-slate-200 text-slate-700 font-medium hover:bg-slate-50 hover:border-slate-300" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span>Filters{active ? ` (${active})` : ""}</span><span aria-hidden="true">{open ? "▴" : "▾"}</span>
      </button>
      <div className={`${open ? "contents" : "hidden"} md:contents`}>{children}</div>
    </>
  );
}

// Label/value list used across the student profile.
export function Details({ items }) {
  const shown = items.filter(([, v]) => v !== undefined && v !== null && v !== "");
  if (!shown.length) return <p className="text-sm text-slate-500">Nothing recorded.</p>;
  return (
    // Phones: one row per item, the label on the left in grey and the value
    // on the right in bold, with a line between rows. Wider: two columns.
    <dl className="grid grid-cols-1 divide-y divide-slate-100 sm:divide-y-0 sm:grid-cols-2 sm:gap-x-6 sm:gap-y-3">
      {shown.map(([label, value]) => (
        <div key={label} className="min-w-0 flex items-baseline justify-between gap-4 py-2.5 first:pt-0 last:pb-0 sm:block sm:py-0">
          <dt className="shrink-0 text-sm text-slate-500 sm:text-xs sm:uppercase sm:tracking-wide">{label}</dt>
          <dd className="min-w-0 text-right text-[15px] font-semibold text-slate-900 break-words sm:text-left sm:text-sm sm:font-medium sm:text-slate-800">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

// Shown when someone opens a page their role can't use.
export function NoAccess() {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5">
      <EmptyState title="You don't have access to this page" message="Ask your school's administrator if you think you should." />
    </div>
  );
}

// Save / submit buttons for long forms: a full-width bar that stays at the
// bottom of the screen (above the phone tab bar) while the form scrolls
// under it, and settles at the end of the form.
export function StickyActions({ children }) {
  return (
    <div data-sticky-actions className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] lg:bottom-0 z-20 -mx-4 md:-mx-8 lg:ml-[-2rem] lg:mr-[-1.5rem] mt-3 sm:mt-4 px-4 md:px-8 lg:pr-6 py-2.5 sm:py-3 bg-white/95 backdrop-blur border-t border-slate-200 flex flex-wrap justify-end items-center gap-2">
      {children}
    </div>
  );
}
