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

export default function Chart({ option, height = 240, label }) {
  const theme = useChartTheme();
  return (
    <div role="img" aria-label={label}>
      <ReactEcharts key={theme || "light"} option={{ backgroundColor: "transparent", ...option }} theme={theme} style={{ height }} opts={{ renderer: "svg" }} />
    </div>
  );
}
