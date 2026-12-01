// Small decorative drawings for the home screen (drawn for EduPro).

export function BooksIllustration({ className = "w-36 h-28" }) {
  return (
    <svg viewBox="0 0 160 120" className={className} aria-hidden="true">
      <ellipse cx="80" cy="110" rx="62" ry="7" fill="#1e3a8a" opacity="0.12" />
      {/* books */}
      <rect x="22" y="80" width="104" height="22" rx="5" fill="#2563eb" />
      <rect x="22" y="80" width="104" height="6" rx="3" fill="#1d4ed8" />
      <rect x="30" y="62" width="96" height="20" rx="5" fill="#f59e0b" />
      <rect x="30" y="62" width="96" height="5" rx="2.5" fill="#d97706" />
      <rect x="26" y="44" width="92" height="20" rx="5" fill="#ef4444" />
      <rect x="26" y="44" width="92" height="5" rx="2.5" fill="#dc2626" />
      <rect x="112" y="84" width="10" height="14" rx="2" fill="#fff" opacity="0.6" />
      <rect x="114" y="66" width="8" height="12" rx="2" fill="#fff" opacity="0.6" />
      {/* cap */}
      <path d="M40 30 78 16l38 14-38 14z" fill="#1e1b4b" />
      <path d="M54 35v10c0 5 11 9 24 9s24-4 24-9V35l-24 9z" fill="#312e81" />
      <path d="M112 31v16" stroke="#f59e0b" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="112" cy="49" r="3.5" fill="#f59e0b" />
      {/* plant */}
      <rect x="132" y="88" width="16" height="14" rx="3" fill="#0f766e" />
      <path d="M140 88c-2-10-10-14-14-14 2 6 6 12 14 14zM140 88c2-12 10-18 16-18-2 8-8 16-16 18zM140 88c0-10 2-18 0-24-4 6-4 16 0 24z" fill="#22c55e" />
    </svg>
  );
}

export function TrophyIllustration({ className = "w-32 h-32" }) {
  return (
    <svg viewBox="0 0 140 140" className={className} aria-hidden="true">
      <ellipse cx="70" cy="128" rx="44" ry="6" fill="#0f766e" opacity="0.15" />
      {/* confetti */}
      <rect x="18" y="20" width="7" height="7" rx="1.5" fill="#3b82f6" transform="rotate(20 21 23)" />
      <rect x="116" y="14" width="6" height="6" rx="1.5" fill="#ef4444" transform="rotate(-15 119 17)" />
      <circle cx="124" cy="48" r="3" fill="#f59e0b" />
      <circle cx="14" cy="56" r="2.5" fill="#22c55e" />
      <rect x="104" y="72" width="5" height="9" rx="1.5" fill="#a855f7" transform="rotate(30 106 76)" />
      {/* cup */}
      <path d="M44 22h52v26c0 16-12 28-26 28S44 64 44 48z" fill="#f59e0b" />
      <path d="M44 22h52v8H44z" fill="#fbbf24" />
      <path d="M44 30H32a4 4 0 0 0-4 4c0 12 8 20 18 22M96 30h12a4 4 0 0 1 4 4c0 12-8 20-18 22" fill="none" stroke="#f59e0b" strokeWidth="6" strokeLinecap="round" />
      <path d="M62 34c-4 6-4 18 2 26" stroke="#fde68a" strokeWidth="4" strokeLinecap="round" fill="none" />
      <rect x="64" y="76" width="12" height="16" fill="#d97706" />
      <rect x="50" y="92" width="40" height="10" rx="3" fill="#b45309" />
      <rect x="44" y="102" width="52" height="18" rx="4" fill="#1e293b" />
      <rect x="56" y="108" width="28" height="6" rx="2" fill="#f59e0b" />
      {/* plant */}
      <path d="M118 120c-2-12 2-24 8-30 2 10-2 22-8 30zM118 120c-6-8-14-10-20-10 4 8 12 10 20 10z" fill="#22c55e" />
    </svg>
  );
}

export function DeskIllustration({ className = "w-64 h-44" }) {
  return (
    <svg viewBox="0 0 280 190" className={className} aria-hidden="true">
      {/* soft hill */}
      <path d="M0 190c40-60 120-80 200-60s80 40 80 60z" fill="#fff" fillOpacity="0.18" />
      {/* calendar */}
      <rect x="190" y="18" width="70" height="62" rx="8" fill="#fff" />
      <rect x="190" y="18" width="70" height="16" rx="8" fill="#93c5fd" />
      <rect x="203" y="10" width="5" height="14" rx="2.5" fill="#3b82f6" />
      <rect x="242" y="10" width="5" height="14" rx="2.5" fill="#3b82f6" />
      {[0, 1, 2].map((r) => [0, 1, 2, 3].map((c) => (
        <rect key={`${r}${c}`} x={200 + c * 14} y={42 + r * 12} width="9" height="7" rx="2" fill={r === 1 && c === 2 ? "#3b82f6" : "#dbeafe"} />
      )))}
      {/* person */}
      <circle cx="118" cy="62" r="20" fill="#f5c9a7" />
      <path d="M98 58c0-16 10-24 22-24 14 0 22 10 20 22-6-8-14-10-22-8-8 1-14 4-20 10z" fill="#1f2937" />
      <path d="M86 150c0-34 14-58 32-58s34 22 34 58z" fill="#f8fafc" />
      <path d="M112 92l6 14 6-14" fill="none" stroke="#cbd5e1" strokeWidth="3" />
      <path d="M92 150h74l18 22H78z" fill="#334155" />
      {/* laptop */}
      <path d="M120 112h70l-12 42h-70z" fill="#94a3b8" />
      <path d="M124 116h60l-10 34h-60z" fill="#e2e8f0" />
      <circle cx="146" cy="133" r="4" fill="#94a3b8" />
      <rect x="96" y="152" width="96" height="6" rx="3" fill="#64748b" />
      {/* plant */}
      <rect x="236" y="150" width="18" height="18" rx="4" fill="#1e3a8a" />
      <path d="M245 150c-2-14-12-20-18-20 2 8 8 16 18 20zM245 150c2-16 12-24 20-24-2 10-10 20-20 24zM245 150c0-12 2-22 0-30-4 8-4 20 0 30z" fill="#22c55e" />
    </svg>
  );
}

export function StudentIllustration({ className = "w-32 h-36" }) {
  return (
    <svg viewBox="0 0 120 140" className={className} aria-hidden="true">
      <ellipse cx="60" cy="134" rx="36" ry="5" fill="#1e3a8a" opacity="0.15" />
      {/* bag straps and bag */}
      <rect x="30" y="64" width="60" height="56" rx="14" fill="#1d4ed8" />
      {/* shirt */}
      <path d="M34 132c0-36 10-60 26-60s26 24 26 60z" fill="#e0f2fe" />
      <path d="M52 72l8 16 8-16" fill="#fff" stroke="#bae6fd" strokeWidth="2" />
      <path d="M58 88l2 18 2-18" fill="#1e40af" />
      <path d="M40 80l6 30M80 80l-6 30" stroke="#1e3a8a" strokeWidth="5" strokeLinecap="round" />
      {/* head */}
      <circle cx="60" cy="46" r="20" fill="#e8b48f" />
      <path d="M40 44c0-16 9-24 21-24 13 0 21 9 19 22-5-7-12-9-20-8-8 1-14 4-20 10z" fill="#111827" />
      <circle cx="53" cy="48" r="2" fill="#111827" />
      <circle cx="67" cy="48" r="2" fill="#111827" />
      <path d="M54 56c4 4 8 4 12 0" fill="none" stroke="#7c2d12" strokeWidth="2" strokeLinecap="round" />
      {/* thumbs up */}
      <circle cx="92" cy="96" r="7" fill="#e8b48f" />
      <rect x="90" y="84" width="4" height="9" rx="2" fill="#e8b48f" />
    </svg>
  );
}

// Two children walking to school with bags (admissions banner).
export function SchoolKidsIllustration({ className = "w-32 h-28" }) {
  return (
    <svg viewBox="0 0 160 130" className={className} aria-hidden="true">
      <ellipse cx="80" cy="124" rx="62" ry="5" fill="#1e3a8a" opacity="0.12" />
      {/* school in the back */}
      <rect x="92" y="34" width="56" height="44" rx="4" fill="#dbeafe" />
      <path d="M88 36l32-18 32 18z" fill="#93c5fd" />
      <rect x="114" y="56" width="12" height="22" rx="2" fill="#60a5fa" />
      {[100, 134].map((x) => <rect key={x} x={x} y="46" width="9" height="8" rx="1.5" fill="#fff" />)}
      <path d="M120 18v-10M120 8h9l-3 3 3 3h-9" stroke="#f59e0b" strokeWidth="2" fill="#fbbf24" />
      {/* child 1 */}
      <rect x="28" y="70" width="26" height="30" rx="8" fill="#1d4ed8" />
      <path d="M30 122V96h22v26" fill="#334155" />
      <path d="M26 100c0-18 6-30 15-30s15 12 15 30z" fill="#f8fafc" />
      <circle cx="41" cy="56" r="13" fill="#f2c4a0" />
      <path d="M28 54c0-10 6-15 13-15 8 0 14 6 12 14-4-5-9-6-14-5-5 1-8 3-11 6z" fill="#1f2937" />
      <path d="M37 76l4 8 4-8" fill="none" stroke="#cbd5e1" strokeWidth="2" />
      {/* child 2 */}
      <rect x="64" y="78" width="24" height="26" rx="8" fill="#f59e0b" />
      <path d="M68 122V100h18v22" fill="#334155" />
      <path d="M62 102c0-16 5-26 13-26s13 10 13 26z" fill="#f8fafc" />
      <circle cx="75" cy="64" r="11" fill="#e8b48f" />
      <path d="M63 62c0-9 5-13 12-13 7 0 12 5 11 12-3-4-8-5-12-4-5 1-8 2-11 5z" fill="#3f2a1d" />
      <path d="M64 60c-3 4-3 9-1 12M86 60c3 4 3 9 1 12" stroke="#3f2a1d" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
