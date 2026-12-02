// A tab bar that stays on one line. When the tabs don't fit, it scrolls
// sideways: swipe it, or use the arrow at either edge (hovering it with a
// mouse keeps scrolling; a tap moves about a page). The open tab is always
// scrolled into view.
import { useCallback, useEffect, useRef, useState } from "react";
import Icon from "./Icon";

export default function TabBar({ label, className = "", tone, children }) {
  const ref = useRef(null);
  const frame = useRef(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const left = el.scrollLeft > 2;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setEdges((e) => (e.left === left && e.right === right ? e : { left, right }));
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    update();
    el.addEventListener("scroll", update, { passive: true });
    let ro;
    try {
      ro = new ResizeObserver(update);
      ro.observe(el);
    } catch {
      window.addEventListener("resize", update);
    }
    return () => {
      el.removeEventListener("scroll", update);
      if (ro) ro.disconnect(); else window.removeEventListener("resize", update);
      cancelAnimationFrame(frame.current);
    };
  }, [update]);

  // Bring the open tab into view, only when a different tab opens (so it
  // never fights someone scrolling the bar).
  const lastActive = useRef(null);
  useEffect(() => {
    const el = ref.current;
    update();
    const active = el?.querySelector('[aria-selected="true"], .tab-active');
    if (!el || !active || active === lastActive.current) return;
    lastActive.current = active;
    const a = active.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    if (a.left < b.left + 32 || a.right > b.right - 32) {
      el.scrollTo?.({ left: el.scrollLeft + (a.left - b.left) - (b.width - a.width) / 2, behavior: "smooth" });
    }
  });

  // Hover an edge: glide in that direction until the pointer leaves.
  const glide = (dir) => {
    cancelAnimationFrame(frame.current);
    const step = () => {
      const el = ref.current;
      if (!el) return;
      el.scrollLeft += dir * 6;
      frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  };
  const stop = () => cancelAnimationFrame(frame.current);
  const page = (dir) => {
    const el = ref.current;
    el?.scrollBy?.({ left: dir * el.clientWidth * 0.7, behavior: "smooth" });
  };

  const edge = (side, dir) => (
    <button
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      className={`tab-edge tab-edge-${side}`}
      onClick={() => page(dir)}
      onPointerEnter={(e) => { if (e.pointerType === "mouse") glide(dir); }}
      onPointerLeave={stop}
    >
      <Icon name={dir < 0 ? "chevronLeft" : "chevronRight"} className="w-4 h-4" />
    </button>
  );

  return (
    <div className={`tab-bar relative min-w-0 ${className}`}>
      <div ref={ref} role="tablist" aria-label={label} className={`tabs tabs-boxed tabs-scroll ${tone === "primary" ? "tabs-primary" : ""}`}>
        {children}
      </div>
      {edges.left && edge("left", -1)}
      {edges.right && edge("right", 1)}
    </div>
  );
}

// Tabs from a list: <Tabs value={tab} onChange={setTab} tabs={[["a", "A", "icon", count], ...]} />
// The icon and count are optional.
export function Tabs({ value, onChange, tabs, label, className = "" }) {
  return (
    <TabBar label={label} className={className}>
      {tabs.map(([k, l, icon, count]) => (
        <button key={k} type="button" role="tab" aria-selected={value === k} className={`tab gap-2 ${value === k ? "tab-active" : ""}`} onClick={() => onChange(k)}>
          {icon && <Icon name={icon} className="w-[18px] h-[18px] shrink-0" />}
          {l}
          {count != null && <span className="tab-count" aria-label={`${count}`}>{count}</span>}
        </button>
      ))}
    </TabBar>
  );
}
