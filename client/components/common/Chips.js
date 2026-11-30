import { Children, isValidElement, useEffect, useId, useRef } from "react";

// One control for "pick one of these", following common practice:
// - a few short choices (up to `max`, default 6): chips, one tap each;
// - more choices, or long labels (over 16 characters): a dropdown;
// - variant="segmented": 2-4 exclusive views as a segmented control;
// - a single choice: picked automatically and not shown.
// A drop-in for <select>: same `value`, `onChange` (called with an
// event-like { target: { name, value } }) and <option> children, or
// `options={[[value, label], ...]}`. Chips behave as a radio group (arrow
// keys move the choice).
const PLACEHOLDER = /^(select|choose)\b/i;

function readOptions(children, options) {
  if (options) return options.map(([value, label]) => ({ value: String(value), label }));
  const out = [];
  Children.forEach(children, (c) => {
    if (!isValidElement(c)) return;
    // Like <option>, the text is the value when no value is given.
    if (c.type === "option") out.push({ value: String(c.props.value ?? c.props.children ?? ""), label: c.props.children, disabled: c.props.disabled });
    else if (c.props?.children) out.push(...readOptions(c.props.children));
  });
  return out;
}

// Layout classes from the old <select> (grid spans, widths, visibility)
// carry over to the chip group; select styling doesn't.
const keepLayout = (cls = "") => cls.split(/\s+/).filter((c) => c && !/^(select|input)(-|$)/.test(c) && c !== "w-full").join(" ");

const LONG = 16;
const text = (l) => (typeof l === "string" ? l : Array.isArray(l) ? l.join("") : String(l ?? ""));

export default function Chips({ value, onChange, children, options, label, name, id, max = 6, size = "sm", className = "", disabled, variant, ...rest }) {
  const groupId = useId();
  const refs = useRef([]);
  const all = readOptions(children, options);
  const opts = all.filter((o) => !(o.value === "" && typeof o.label === "string" && PLACEHOLDER.test(o.label)));
  const current = value == null ? "" : String(value);
  const fire = (v) => onChange?.({ target: { name, value: v }, currentTarget: { name, value: v } });
  // Only one real choice: pick it and don't make anyone tap it.
  const only = opts.length === 1 && !opts[0].disabled ? opts[0].value : null;
  useEffect(() => {
    if (only !== null && current !== only) fire(only);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [only, current]);
  const ariaLabel = rest["aria-label"];
  const labelId = label ? `${groupId}-label` : rest["aria-labelledby"];

  if (only !== null) return null;

  const segmented = variant === "segmented";
  if (!segmented && (opts.length > max || opts.some((o) => text(o.label).length > LONG))) {
    return (
      <div className={`form-control ${keepLayout(className)}`}>
        {label && <span id={labelId} className="label-text mb-1">{label}</span>}
        <select id={id} name={name} className={`select select-bordered select-${size} w-full ${rest["aria-invalid"] ? "select-error" : ""}`} value={current} onChange={(e) => fire(e.target.value)} disabled={disabled} aria-label={ariaLabel} aria-labelledby={labelId} aria-invalid={rest["aria-invalid"]}>
          {all.map((o) => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
        </select>
      </div>
    );
  }

  const selectedIndex = Math.max(0, opts.findIndex((o) => o.value === current));
  const move = (e, i) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    let j = i;
    for (let k = 0; k < opts.length; k++) {
      j = (j + step + opts.length) % opts.length;
      if (!opts[j].disabled) break;
    }
    fire(opts[j].value);
    refs.current[j]?.focus();
  };

  return (
    <div className={`form-control ${keepLayout(className)}`}>
      {label && <span id={labelId} className="label-text mb-1">{label}</span>}
      <div
        id={id}
        role="radiogroup"
        aria-label={ariaLabel}
        aria-labelledby={ariaLabel ? undefined : labelId}
        aria-invalid={rest["aria-invalid"]}
        aria-describedby={rest["aria-describedby"]}
        className={segmented
          ? `tabs tabs-boxed bg-slate-100 p-1 grid w-full ${{ 2: "grid-cols-2", 3: "grid-cols-3", 4: "grid-cols-4" }[opts.length] || "grid-flow-col auto-cols-fr"}`
          : `flex flex-wrap gap-1.5 ${rest["aria-invalid"] ? "rounded-lg ring-2 ring-error ring-offset-1 p-0.5" : ""}`}
      >
        {opts.map((o, i) => {
          const on = o.value === current;
          return (
            <button
              key={o.value}
              ref={(el) => { refs.current[i] = el; }}
              type="button"
              role="radio"
              aria-checked={on}
              data-value={o.value}
              tabIndex={on || (!opts.some((x) => x.value === current) && i === selectedIndex) ? 0 : -1}
              disabled={disabled || o.disabled}
              onClick={() => fire(o.value)}
              onKeyDown={(e) => move(e, i)}
              className={segmented
                ? `tab tab-sm h-8 rounded-md px-2 whitespace-nowrap ${on ? "tab-active" : ""}`
                : `btn btn-${size} rounded-full px-3 font-medium normal-case ${on ? "btn-primary" : "btn-ghost bg-slate-100 border border-slate-200 text-slate-700"}`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
