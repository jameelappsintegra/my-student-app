import { useState } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import { api } from "../services/api";
import { safeNext } from "../context/auth";
import { useT } from "../lib/i18n";
import Icon from "../components/common/Icon";
import LanguageSelect from "../components/common/LanguageSelect";

export default function Login() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const t = useT();
  const [showPw, setShowPw] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError("Enter your username and password.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.auth.login(username.trim(), password);
      // Full navigation so the app re-checks the new session.
      window.location.assign(safeNext(router.query.next));
    } catch (err) {
      setError(err.message);
      setPassword("");
      setBusy(false);
    }
  };

  return (
    <>
      <Head>
        <title>Sign in · EduPro</title>
      </Head>
      <main className="min-h-screen flex items-center justify-center bg-slate-50 px-4 relative">
        <div className="absolute top-3 right-3"><LanguageSelect compact /></div>
        <form
          onSubmit={submit}
          noValidate
          className="w-full max-w-sm bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div>
            <p className="text-2xl font-bold text-primary">EduPro</p>
            <h1 className="text-lg font-semibold text-slate-900 mt-2">{t("Sign in")}</h1>
          </div>
          {error && (
            <div className="alert alert-error py-2" role="alert">
              <span>{error}</span>
            </div>
          )}
          <div className="form-control">
            <label className="label" htmlFor="username">
              <span className="label-text font-medium">{t("Username")}</span>
            </label>
            <input
              id="username"
              className="input input-bordered"
              autoComplete="username"
              autoCapitalize="none"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>
          <div className="form-control">
            <label className="label" htmlFor="password">
              <span className="label-text font-medium">{t("Password")}</span>
            </label>
            <div className="relative">
            <input
              id="password"
              type={showPw ? "text" : "password"}
              className="input input-bordered"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{ paddingRight: "3rem" }}
            />
            <button type="button" className="btn btn-ghost btn-sm btn-circle absolute right-1.5 top-1/2 -translate-y-1/2" aria-label={showPw ? "Hide password" : "Show password"} aria-pressed={showPw} onClick={() => setShowPw((v) => !v)}>
              <Icon name={showPw ? "eyeOff" : "eye"} className="w-4 h-4" />
            </button>
            </div>
          </div>
          <button
            type="submit"
            className={`btn btn-primary w-full ${busy ? "loading" : ""}`}
            disabled={busy}
          >
            {busy ? t("Signing in…") : t("Sign in")}
          </button>
        </form>
      </main>
    </>
  );
}
