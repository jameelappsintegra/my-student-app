import { useRef, useState } from "react";
import Layout from "../../components/layout/layout";
import Icon from "../../components/common/Icon";
import LanguageSelect from "../../components/common/LanguageSelect";
import LookSettings from "../../components/common/LookSettings";
import MenuSettings from "../../components/common/MenuSettings";
import { Avatar, Card, Notice, PageHeader } from "../../components/common";
import { useAuth } from "../../context/auth";
import { api, ApiError } from "../../services/api";
import { useT } from "../../lib/i18n";
import { ROLE_LABEL } from "../../constants";
import { setPref, usePrefs } from "../../lib/preferences";
import PhotoCropper from "../../components/common/PhotoCropper";

// Appearance and language for this device.
function DisplaySettings() {
  const t = useT();
  const prefs = usePrefs();
  return (
    <Card title={t("Display")}>
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2">
        <div className="min-w-0">
          <p className="label-text font-medium mb-2" id="appearance-label">{t("Appearance")}</p>
          <div className="tabs tabs-boxed bg-slate-100 p-1 grid grid-cols-3 w-full" role="radiogroup" aria-labelledby="appearance-label">
            {[["system", t("Auto"), "settings"], ["light", t("Light"), "sun"], ["dark", t("Dark"), "moon"]].map(([k, l, icon]) => (
              <button key={k} type="button" role="radio" aria-checked={prefs.mode === k} className={`tab tab-sm h-9 gap-1.5 rounded-md min-w-0 px-1 ${prefs.mode === k ? "tab-active" : ""}`} onClick={() => setPref("mode", k)}>
                <Icon name={icon} className="w-4 h-4" />{l}
              </button>
            ))}
          </div>
        </div>
        <LanguageSelect />
      </div>
    </Card>
  );
}


export default function Account() {
  const { user, setUser, signOut } = useAuth();
  const t = useT();
  const fileRef = useRef(null);
  const [notice, setNotice] = useState(null);
  const [photoError, setPhotoError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [pwErrors, setPwErrors] = useState({});
  const [pwBusy, setPwBusy] = useState(false);
  const [cropping, setCropping] = useState(null);

  if (!user) return null;
  const choose = (file) => {
    if (!file) return;
    setPhotoError(null);
    if (fileRef.current) fileRef.current.value = "";
    if (file.size > 5 * 1024 * 1024) return setPhotoError("Photos must be 5 MB or smaller.");
    setCropping(file);
    return undefined;
  };
  const upload = async (file) => {
    setCropping(null);
    setBusy(true);
    try {
      const res = await api.me.uploadPhoto(file);
      setUser({ ...user, photoUrl: res.data.photoUrl });
      setNotice(res.message);
    } catch (err) {
      setPhotoError(err.message);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
    return undefined;
  };

  const changePassword = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!pw.current) errs.current = "Enter your current password";
    if (pw.next.length < 12) errs.next = "Use at least 12 characters";
    if (pw.next !== pw.confirm) errs.confirm = "The new passwords don't match";
    setPwErrors(errs);
    if (Object.keys(errs).length) return;
    setPwBusy(true);
    try {
      const res = await api.me.changePassword(pw.current, pw.next);
      setNotice(res.message);
      setPw({ current: "", next: "", confirm: "" });
    } catch (err) {
      setPwErrors(err instanceof ApiError && err.errors.length ? { current: err.fieldErrors().currentPassword, next: err.fieldErrors().newPassword } : { current: err.message });
    } finally {
      setPwBusy(false);
    }
  };

  return (
    <Layout title="My account">
      <PageHeader title={t("My account")} />
      <Notice message={notice} onDismiss={() => setNotice(null)} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Profile">
          <div className="flex items-center gap-4">
            <Avatar person={{ name: user.name || user.username, photoUrl: user.photoUrl }} size="w-24 h-24" text="text-2xl" />
            <div>
              <p className="text-lg font-semibold">{user.name || user.username}</p>
              <p className="text-sm text-slate-500">@{user.username}</p>
              <span className="badge badge-primary mt-1">{ROLE_LABEL[user.role]}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 mt-4">
            <button className={`btn btn-primary btn-sm ${busy ? "loading" : ""}`} onClick={() => fileRef.current?.click()} disabled={busy}>
              {user.photoUrl ? "Change photo" : "Add a photo"}
            </button>
            {user.photoUrl && (
              <button className="btn btn-ghost btn-sm" onClick={async () => { const r = await api.me.removePhoto(); setUser({ ...user, photoUrl: null }); setNotice(r.message); }}>Remove photo</button>
            )}
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/heic" className="hidden" data-testid="my-photo-input" aria-label="Choose your photo" onChange={(e) => choose(e.target.files?.[0])} />
          </div>
          {photoError && <div className="alert alert-error mt-3 py-2" role="alert"><span>{photoError}</span></div>}
          {cropping && <PhotoCropper file={cropping} title="Your photo" onCancel={() => setCropping(null)} onDone={upload} />}
        </Card>
        <DisplaySettings />
        <LookSettings />
        <MenuSettings />
        <Card title="Change password">
          <form onSubmit={changePassword} noValidate className="space-y-2">
            {[["current", "Current password", "current-password"], ["next", "New password (12+ characters)", "new-password"], ["confirm", "New password again", "new-password"]].map(([k, label, ac]) => (
              <label key={k} className="form-control">
                <span className="label-text mb-1">{label}</span>
                <input type="password" autoComplete={ac} className={`input input-bordered ${pwErrors[k] ? "input-error" : ""}`} value={pw[k]} onChange={(e) => setPw({ ...pw, [k]: e.target.value })} />
                {pwErrors[k] && <span className="text-error text-xs mt-1">{pwErrors[k]}</span>}
              </label>
            ))}
            <button className={`btn btn-primary btn-sm mt-2 ${pwBusy ? "loading" : ""}`} type="submit" disabled={pwBusy}>Change password</button>
            <p className="text-xs text-slate-500">Your other devices will be signed out.</p>
          </form>
        </Card>
      </div>
      <div className="lg:hidden mt-4">
        <button className="btn btn-outline w-full" onClick={signOut}>Sign out</button>
      </div>
    </Layout>
  );
}
