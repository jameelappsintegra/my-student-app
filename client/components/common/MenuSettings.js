// "Menu" on My account: choose which side-menu items a role sees.
// The super admin sets it for everyone with a role (or one school); a
// principal sets it for their school's teachers, parents, students and
// librarians. Hiding only tidies the menu; permissions still decide access.
import { useEffect, useMemo, useState } from "react";
import { Card } from "./index";
import Icon from "./Icon";
import useAppearance, { setAppearance } from "../../hooks/useAppearance";
import { api } from "../../services/api";
import { hideableItems } from "../../data/data";
import { ROLE_LABEL } from "../../constants";
import { useT } from "../../lib/i18n";

export default function MenuSettings() {
  const t = useT();
  const a = useAppearance();
  const manage = a?.menu?.manage;
  const schools = useMemo(() => manage?.school?.schools || [], [manage]);
  const [scope, setScope] = useState(null);
  const [school, setSchool] = useState("");
  const [role, setRole] = useState("");
  const [draft, setDraft] = useState([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    if (!manage || scope) return;
    setScope(manage.global ? "global" : "school");
    setRole(manage.global ? "admin" : manage.school.roles[0]);
    setSchool(schools[0]?.id || "");
  }, [manage]); // eslint-disable-line react-hooks/exhaustive-deps

  const roles = scope === "global" ? manage?.global.roles : manage?.school.roles;
  const saved = useMemo(() => {
    if (!manage || !role) return [];
    if (scope === "global") return manage.global.hidden[role] || [];
    return schools.find((s) => s.id === school)?.hidden[role] || [];
  }, [manage, scope, school, role, schools]);
  useEffect(() => { setDraft(saved); }, [saved]);
  useEffect(() => { setMsg(null); }, [scope, school, role]);

  if (!manage || !scope || !role) return null;
  if (scope === "school" && !schools.length) return null;
  const items = hideableItems(manage.permissions[role] || [], role);
  const toggle = (link) => setDraft((d) => (d.includes(link) ? d.filter((x) => x !== link) : [...d, link]));
  const changed = draft.length !== saved.length || draft.some((l) => !saved.includes(l));

  const save = async () => {
    setBusy(true); setMsg(null);
    try {
      const r = scope === "global" ? await api.appearance.saveMenu(role, draft) : await api.appearance.saveSchoolMenu(school, role, draft);
      setAppearance(r.data);
      setMsg({ ok: r.message });
    } catch (err) { setMsg({ error: err.message }); } finally { setBusy(false); }
  };
  const pickScope = (s) => { setScope(s); setRole(s === "global" ? "admin" : manage.school.roles[0]); };

  return (
    <Card id="menu-settings" title={t("Menu")} className="lg:col-span-2 scroll-mt-24">
      <p className="text-sm text-slate-500 -mt-2 mb-4">
        {t("Choose which menu items each role sees. Home and My account always show; what people may open still follows their role.")}
      </p>
      {manage.global && (
        <div className="tabs tabs-boxed bg-slate-100 p-1 inline-flex mb-4" role="tablist" aria-label={t("Who it applies to")}>
          <button type="button" role="tab" aria-selected={scope === "global"} className={`tab tab-sm h-9 ${scope === "global" ? "tab-active" : ""}`} onClick={() => pickScope("global")}>{t("Everyone in a role")}</button>
          <button type="button" role="tab" aria-selected={scope === "school"} className={`tab tab-sm h-9 ${scope === "school" ? "tab-active" : ""}`} onClick={() => pickScope("school")}>{t("One school")}</button>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2 max-w-xl">
        {scope === "school" && schools.length > 1 && (
          <label className="form-control">
            <span className="label-text font-medium mb-1">{t("School")}</span>
            <select className="select select-bordered select-sm" value={school} onChange={(e) => setSchool(e.target.value)}>
              {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        )}
        <label className="form-control">
          <span className="label-text font-medium mb-1">{t("Role")}</span>
          <select className="select select-bordered select-sm" value={role} onChange={(e) => setRole(e.target.value)}>
            {roles.map((r) => <option key={r} value={r}>{ROLE_LABEL[r] || r}</option>)}
          </select>
        </label>
      </div>
      {scope === "school" && schools.length === 1 && <p className="text-sm text-slate-600 mt-2">{schools[0].name}</p>}

      <fieldset className="mt-4">
        <legend className="sr-only">{t("Menu items shown")}</legend>
        <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((m) => (
            <label key={m.link} className="label justify-start gap-3 p-0 py-1 cursor-pointer">
              <input type="checkbox" className="checkbox checkbox-sm checkbox-primary" checked={!draft.includes(m.link)} onChange={() => toggle(m.link)} />
              <Icon name={m.icon} className="w-4 h-4 text-slate-500" />
              <span className="label-text">{t(`nav.${m.name}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <button type="button" className={`btn btn-primary btn-sm mt-5 gap-1 ${busy ? "loading" : ""}`} disabled={busy || !changed} onClick={save}>
        {!busy && <Icon name="save" className="w-4 h-4" />}{t("Save menu")}
      </button>
      {msg?.ok && <p className="text-sm text-success mt-3" role="status">{msg.ok}</p>}
      {msg?.error && <p className="text-sm text-error mt-3" role="alert">{msg.error}</p>}
    </Card>
  );
}
