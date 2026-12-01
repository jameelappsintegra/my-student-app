import { useEffect, useState } from "react";
import { Card } from "./index";
import Icon from "./Icon";
import useAppearance, { setAppearance } from "../../hooks/useAppearance";
import { api } from "../../services/api";
import { ROLE_LABEL } from "../../constants";

const LOOKS = {
  classic: { name: "Classic", text: "Getting started steps, coloured cards and school list" },
  welcome: { name: "Welcome", text: "A welcome banner, quick access tiles and a trend chart" },
};

// A tiny picture of each look, so the choice is easy to see.
function Preview({ look }) {
  return look === "welcome" ? (
    <svg viewBox="0 0 120 70" className="w-full h-auto rounded-lg border border-slate-200" aria-hidden="true">
      <rect width="120" height="70" fill="#f8fafc" />
      <rect x="6" y="6" width="108" height="20" rx="4" fill="#4c6ef5" />
      <rect x="12" y="12" width="40" height="4" rx="2" fill="#fff" />
      {[0, 1, 2, 3].map((i) => <rect key={i} x={6 + i * 27.5} y="30" width="25" height="13" rx="3" fill={["#e0e7ff", "#d1fae5", "#ede9fe", "#ffedd5"][i]} />)}
      <rect x="6" y="47" width="64" height="18" rx="3" fill="#fff" />
      <path d="M10 60l10-5 10 3 10-6 10 4 10-5" stroke="#4c6ef5" strokeWidth="1.5" fill="none" />
      <rect x="74" y="47" width="40" height="18" rx="3" fill="#fff" />
    </svg>
  ) : (
    <svg viewBox="0 0 120 70" className="w-full h-auto rounded-lg border border-slate-200" aria-hidden="true">
      <rect width="120" height="70" fill="#f8fafc" />
      <rect x="6" y="6" width="108" height="16" rx="4" fill="#e0e7ff" />
      {[0, 1, 2, 3].map((i) => <rect key={i} x={10 + i * 26} y="12" width="22" height="6" rx="3" fill="#fff" />)}
      {[0, 1, 2, 3].map((i) => <rect key={i} x={6 + i * 27.5} y="26" width="25" height="13" rx="3" fill="#fff" stroke="#e2e8f0" />)}
      <rect x="6" y="43" width="64" height="22" rx="3" fill="#fff" />
      {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={12 + i * 9} y={62 - (6 + (i % 3) * 4)} width="5" height={6 + (i % 3) * 4} fill="#4c6ef5" />)}
      <rect x="74" y="43" width="40" height="22" rx="3" fill="#fff" />
    </svg>
  );
}

function LookChoice({ value, onChange, name }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label={name}>
      {Object.entries(LOOKS).map(([k, l]) => (
        <button key={k} type="button" role="radio" aria-checked={value === k} onClick={() => onChange(k)}
          className={`text-left rounded-xl border-2 p-3 transition ${value === k ? "border-primary bg-primary/5" : "border-slate-200 hover:border-slate-300"}`}>
          <Preview look={k} />
          <span className="flex items-center gap-2 mt-2 font-medium text-slate-900">
            {value === k && <Icon name="checkCircle" className="w-4 h-4 text-primary" />}{l.name}
          </span>
          <span className="block text-xs text-slate-500">{l.text}</span>
        </button>
      ))}
    </div>
  );
}

// "Dashboard look" on My account: your own choice when you may switch, and
// for the super admin the default look and who may switch.
export default function LookSettings() {
  const a = useAppearance();
  const [rules, setRules] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  useEffect(() => { if (a?.settings && !rules) setRules(a.settings); }, [a, rules]);
  if (!a || !a.canSwitch) return null;

  const choose = async (theme) => {
    setMsg(null);
    try { setAppearance((await api.appearance.setMine(theme)).data); } catch (err) { setMsg({ error: err.message }); }
  };
  const saveRules = async () => {
    setBusy(true); setMsg(null);
    try {
      const r = await api.appearance.save(rules);
      setAppearance(r.data);
      setRules(r.data.settings);
      setMsg({ ok: r.message });
    } catch (err) { setMsg({ error: err.message }); } finally { setBusy(false); }
  };
  const toggleRole = (role) => setRules((r) => ({ ...r, themeSwitchRoles: r.themeSwitchRoles.includes(role) ? r.themeSwitchRoles.filter((x) => x !== role) : [...r.themeSwitchRoles, role] }));

  return (
    <Card title="Dashboard look" className="lg:col-span-2">
      <LookChoice name="Your dashboard look" value={a.theme} onChange={choose} />
      {a.settings && rules && (
        <div className="mt-6 border-t border-slate-100 pt-5">
          <h3 className="font-semibold text-slate-900">Look for everyone</h3>
          <p className="text-sm text-slate-500 mb-3">People who can&apos;t switch see this look.</p>
          <LookChoice name="Default look" value={rules.defaultTheme} onChange={(k) => setRules({ ...rules, defaultTheme: k })} />
          <fieldset className="mt-5">
            <legend className="font-medium text-sm text-slate-800 mb-2">Who can change their own look</legend>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <label className="label justify-start gap-2 p-0 cursor-not-allowed">
                <input type="checkbox" className="checkbox checkbox-sm checkbox-primary" checked disabled />
                <span className="label-text">{ROLE_LABEL.admin} (always)</span>
              </label>
              {a.grantableRoles.map((role) => (
                <label key={role} className="label justify-start gap-2 p-0 cursor-pointer">
                  <input type="checkbox" className="checkbox checkbox-sm checkbox-primary" checked={rules.themeSwitchRoles.includes(role)} onChange={() => toggleRole(role)} />
                  <span className="label-text">{ROLE_LABEL[role]}s</span>
                </label>
              ))}
            </div>
          </fieldset>
          <button type="button" className={`btn btn-primary btn-sm mt-5 gap-1 ${busy ? "loading" : ""}`} disabled={busy} onClick={saveRules}>
            {!busy && <Icon name="save" className="w-4 h-4" />}Save for everyone
          </button>
        </div>
      )}
      {msg?.ok && <p className="text-sm text-success mt-3" role="status">{msg.ok}</p>}
      {msg?.error && <p className="text-sm text-error mt-3" role="alert">{msg.error}</p>}
    </Card>
  );
}
