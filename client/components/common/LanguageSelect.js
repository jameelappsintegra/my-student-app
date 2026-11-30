import Icon from "./Icon";
import { LANGUAGES, useT } from "../../lib/i18n";
import { setPref, usePrefs } from "../../lib/preferences";

// Interface language (this device). `compact` for headers.
export default function LanguageSelect({ compact = false }) {
  const t = useT();
  const { lang } = usePrefs();
  return (
    <label className={`min-w-0 ${compact ? "flex items-center gap-1" : "form-control"}`}>
      {!compact && <span className="label-text font-medium mb-2">{t("Language")}</span>}
      <span className="relative">
        <Icon name="globe" className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
        <select className={`select select-sm pl-9 ${compact ? "select-ghost" : "select-bordered w-full"}`} value={lang} onChange={(e) => setPref("lang", e.target.value)} aria-label={t("Language")}>
          {LANGUAGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </span>
    </label>
  );
}
