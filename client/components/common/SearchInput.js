import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";

// Search box with an icon that searches as you type (after a short pause),
// so there's no separate Search button. Enter searches at once.
export default function SearchInput({ value, onSearch, placeholder = "Search", label, className = "", delay = 300 }) {
  const [text, setText] = useState(value || "");
  const first = useRef(true);
  useEffect(() => { setText(value || ""); }, [value]);
  useEffect(() => {
    if (first.current) { first.current = false; return undefined; }
    const t = setTimeout(() => onSearch(text.trim()), delay);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  return (
    <div className={`relative min-w-0 ${className}`}>
      <Icon name="search" className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
      <input
        type="search"
        className="input input-bordered input-sm w-full pl-9"
        placeholder={placeholder}
        aria-label={label || placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onSearch(text.trim()); } }}
      />
    </div>
  );
}
