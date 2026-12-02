import { useState } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import { api } from "../services/api";
import { safeNext } from "../context/auth";
import { useT } from "../lib/i18n";
import Icon from "../components/common/Icon";
import LanguageSelect from "../components/common/LanguageSelect";
import { DeskIllustration } from "../components/home/Illustrations";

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

  const field = "login-field w-full h-12 rounded-full border border-transparent bg-[#eef3fe] pl-12 text-[15px] text-slate-900 placeholder:text-slate-500 outline-none transition focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/15";

  return (
    <>
      <Head>
        <title>Sign in · EduPro</title>
      </Head>
      <main className="login-page min-h-screen min-h-[100dvh] md:flex md:items-center md:justify-center md:p-8">
        {/* Decorative circles on large screens */}
        <span className="hidden md:block absolute left-[8%] top-[10%] w-24 h-24 rounded-full bg-primary/80" aria-hidden="true" />
        <span className="hidden md:block absolute right-[9%] bottom-[9%] w-24 h-24 rounded-full bg-white shadow-lg" aria-hidden="true" />

        <div className="relative w-full min-h-screen min-h-[100dvh] flex flex-col md:min-h-0 md:max-w-4xl md:grid md:grid-cols-2 md:rounded-3xl md:overflow-hidden md:bg-white md:shadow-[0_30px_80px_-20px_rgba(16,43,92,0.35)]">
          {/* One language picker, on the blue area (header on phones, brand panel on large screens). */}
          <div className="login-lang absolute z-10 right-4 top-[calc(env(safe-area-inset-top)+1rem)] md:top-5 md:right-5 rounded-full bg-white/15">
            <LanguageSelect compact />
          </div>
          {/* Phones: blue welcome header with a wave */}
          <header className="login-hero md:hidden relative text-white px-6 pt-[calc(env(safe-area-inset-top)+1.25rem)] pb-20">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-bold text-lg"><LogoMark />EduPro</span>
            </div>
            <p className="mt-10 text-[28px] font-bold leading-tight">{t("Welcome back")}</p>
            <p className="mt-1 text-white/80 text-[15px]">{t("Sign in to continue to your school")}</p>
            <svg className="absolute -bottom-px left-0 w-full h-16" viewBox="0 0 390 64" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0 40c70-34 140-34 210-8s120 22 180-6v38H0z" className="login-surface-fill" fillOpacity="0.25" />
              <path d="M0 52c80-30 150-20 220 0s110 12 170-14v26H0z" className="login-surface-fill" />
            </svg>
          </header>

          {/* The form */}
          <form onSubmit={submit} noValidate className="login-surface relative flex-1 px-6 pt-2 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] md:px-12 md:py-14 flex flex-col md:justify-center">
            <div className="hidden md:flex items-center mb-10">
              <span className="flex items-center gap-2 font-bold text-xl text-slate-900"><LogoMark />EduPro</span>
            </div>
            <h1 className="text-2xl md:text-[28px] font-bold text-slate-900 md:text-center">{t("Sign in")}</h1>
            <p className="hidden md:block text-sm text-slate-500 text-center mt-1">{t("Sign in to continue to your school")}</p>

            {error && (
              <div className="alert alert-error py-2 mt-5 rounded-2xl" role="alert">
                <span>{error}</span>
              </div>
            )}

            <div className="mt-6 space-y-4">
              <div className="relative">
                <label htmlFor="username" className="sr-only">{t("Username")}</label>
                <Icon name="account" className="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
                <input
                  id="username"
                  className={field}
                  placeholder={t("Username")}
                  autoComplete="username"
                  autoCapitalize="none"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </div>
              <div className="relative">
                <label htmlFor="password" className="sr-only">{t("Password")}</label>
                <Icon name="lock" className="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
                <input
                  id="password"
                  type={showPw ? "text" : "password"}
                  className={`${field} pr-12`}
                  placeholder={t("Password")}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button type="button" className="btn btn-ghost btn-sm btn-circle absolute right-2 top-1/2 -translate-y-1/2 text-slate-500" aria-label={showPw ? "Hide password" : "Show password"} aria-pressed={showPw} onClick={() => setShowPw((v) => !v)}>
                  <Icon name={showPw ? "eyeOff" : "eye"} className="w-5 h-5" />
                </button>
              </div>
            </div>

            <button
              type="submit"
              className={`login-button btn border-0 w-full h-12 mt-6 rounded-full text-white text-base font-semibold normal-case ${busy ? "loading" : ""}`}
              disabled={busy}
            >
              {busy ? t("Signing in…") : t("Sign in")}
            </button>
            <p className="mt-5 text-center text-sm text-slate-500">{t("Forgot your password? Ask your school office to reset it.")}</p>
            <p className="md:hidden mt-auto pt-10 text-center text-xs text-slate-400">EduPro · {t("Student Management")}</p>
          </form>

          {/* Large screens: brand panel */}
          <aside className="login-hero hidden md:flex relative items-center justify-center p-10 overflow-hidden" aria-hidden="true">
            <svg className="absolute inset-0 w-full h-full text-white/10" viewBox="0 0 400 500" preserveAspectRatio="none">
              <path d="M-20 120c90-60 180 40 260-10s110-90 180-60" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M-20 380c80-50 170 30 250-20s120-70 190-40" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M300 -20c-40 120 60 200 20 320s-80 160-30 220" fill="none" stroke="currentColor" strokeWidth="2" />
            </svg>
            <div className="relative w-full max-w-xs rounded-[2rem] border border-white/30 bg-white/10 backdrop-blur-sm p-6 text-white">
              <DeskIllustration className="w-full h-48" />
              <p className="mt-4 text-xl font-bold">{t("Your whole school in one place")}</p>
              <p className="mt-1 text-sm text-white/80">{t("Attendance, homework, results and fees for every role.")}</p>
              <span className="absolute -left-6 top-10 w-12 h-12 rounded-full bg-white shadow-lg grid place-items-center text-primary">
                <Icon name="award" className="w-6 h-6" />
              </span>
            </div>
          </aside>
        </div>
      </main>
    </>
  );
}

// EduPro mark: three stacked layers.
function LogoMark() {
  return (
    <svg viewBox="0 0 48 48" className="w-8 h-8" aria-hidden="true">
      <path d="M24 3 3 13.5 24 24l21-10.5z" fill="#6aa0ff" />
      <path d="M3 21.5 24 32l21-10.5v5.2L24 37.2 3 26.7z" fill="#3a80f7" />
      <path d="M3 30.5 24 41l21-10.5v5.2L24 46.2 3 35.7z" fill="#155EEF" />
    </svg>
  );
}
