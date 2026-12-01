import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { isDark, usePrefs } from "../../lib/preferences";

// ECharts touches `window`, so render it on the client only. `label` is read
// by screen readers; pages also list the same numbers as text. In dark mode
// the chart uses ECharts' dark theme on a transparent background.
const ReactEcharts = dynamic(() => import("echarts-for-react"), { ssr: false });

export function useChartTheme() {
  const { mode } = usePrefs();
  return isDark(mode) ? "dark" : undefined;
}

// Charts can use the colour names "primary" and "primary-soft"; they follow
// the signed-in role's theme colour (and dark mode).
function usePrimary(theme) {
  const [p, setP] = useState(null);
  useEffect(() => {
    const el = document.querySelector("[data-theme]") || document.documentElement;
    const v = getComputedStyle(el).getPropertyValue("--p").trim();
    setP(v || null);
  }, [theme]);
  return p;
}

function paint(value, p) {
  // ECharts reads the comma form of hsl(), so "262 80% 50%" becomes "262, 80%, 50%".
  const c = p && p.split(/\s+/).join(", ");
  if (value === "primary") return c ? `hsl(${c})` : "#1769f5";
  if (value === "primary-soft") return c ? `hsla(${c}, 0.3)` : "#c7d2fe";
  if (Array.isArray(value)) return value.map((v) => paint(v, p));
  if (value && typeof value === "object" && !(value instanceof Function)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, paint(v, p)]));
  return value;
}

export default function Chart({ option, height = 240, label }) {
  const theme = useChartTheme();
  const p = usePrimary(theme);
  return (
    <div role="img" aria-label={label}>
      <ReactEcharts key={`${theme || "light"}-${p}`} option={{ backgroundColor: "transparent", ...paint(option, p) }} theme={theme} style={{ height }} opts={{ renderer: "svg" }} />
    </div>
  );
}
