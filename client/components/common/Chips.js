import { Children, isValidElement, useId, useRef } from "react";

// Chips instead of a dropdown: every choice is visible and one tap picks it.
// A drop-in for <select>: same `value`, `onChange` (called with an
// event-like { target: { name, value } }) and <option> children, or
// `options={[[value, label], ...]}`. Behaves as a radio group (arrow keys
// move the choice). Very long lists fall back to a dropdown, which is
// easier to use than dozens of chips.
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

export default function Chips({ value, onChange, children, options, label, name, id, max = 12, size = "sm", className = "", disabled, ...rest }) {
  const groupId = useId();
  const refs = useRef([]);
  const all = readOptions(children, options);
  const opts = all.filter((o) => !(o.value === "" && typeof o.label === "string" && PLACEHOLDER.test(o.label)));
  const current = value == null ? "" : String(value);
  const fire = (v) => onChange?.({ target: { name, value: v }, currentTarget: { name, value: v } });
  const ariaLabel = rest["aria-label"];
  const labelId = label ? `${groupId}-label` : rest["aria-labelledby"];

  if (opts.length > max) {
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
        className={`flex flex-wrap gap-1.5 ${rest["aria-invalid"] ? "rounded-lg ring-2 ring-error ring-offset-1 p-0.5" : ""}`}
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
              className={`btn btn-${size} rounded-full px-3 font-medium ${on ? "btn-primary" : "btn-ghost bg-slate-100 border border-slate-200 text-slate-700"}`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
