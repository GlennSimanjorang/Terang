"use client";
import Link from "next/link";
import { useState } from "react";
import { api, Feedback, InterfaceLanguage, useHydrated, useLanguage } from "./core";

export type AuthMode = "login" | "forgot-password" | "reset-password" | "accept-invite";
const titles = { login: ["Masuk ke workspace", "Sign in to the workspace"], "forgot-password": ["Lupa kata sandi", "Forgot password"], "reset-password": ["Atur ulang kata sandi", "Reset password"], "accept-invite": ["Terima undangan", "Accept invitation"] } as const;
export function AuthForm({ mode, token }: { mode: AuthMode; token?: string }) {
  const { t } = useLanguage();
  const hydrated = useHydrated();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [success, setSuccess] = useState("");
  const tokenMode = mode === "reset-password" || mode === "accept-invite";
  return <main className="cms-auth"><div className="cms-brand"><Link href="/cms">TERANG <span>/ CMS</span></Link><InterfaceLanguage /></div><section className="cms-panel"><h1>{t(titles[mode][0], titles[mode][1])}</h1>
    <Feedback error={error} success={success} />
    {tokenMode && !token ? <p role="alert">{t("Tautan tidak lengkap. Minta tautan baru.", "This link is incomplete. Request a new link.")}</p> : <form method="post" onSubmit={async event => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      const password = String(fields.get("password") ?? "");
      setError(undefined); setSuccess("");
      if (tokenMode && password !== fields.get("confirmation")) {
        setSuccess(""); setError(new Error("password confirmation"));
        const confirmation = event.currentTarget.elements.namedItem("confirmation");
        if (confirmation instanceof HTMLInputElement) { confirmation.setCustomValidity(t("Kata sandi berbeda.", "Passwords do not match.")); confirmation.reportValidity(); }
        return;
      }
      setBusy(true);
      try {
        await api("auth/" + mode, "POST", tokenMode ? { token, [mode === "reset-password" ? "newPassword" : "password"]: password } : mode === "login" ? { email: fields.get("email"), password } : { email: fields.get("email") });
        if (mode === "forgot-password") setSuccess(t("Jika akun tersedia, petunjuk akan dikirim melalui email.", "If an account exists, reset instructions will be sent by email."));
        else window.location.replace(mode === "reset-password" ? "/cms/login" : "/cms");
      } catch (reason) { setError(reason); } finally { setBusy(false); }
    }}>
      {!tokenMode && <label>Email<input name="email" type="email" required autoComplete="username" /></label>}
      {mode !== "forgot-password" && <label>{t("Kata sandi", "Password")}<input name="password" type="password" required minLength={tokenMode ? 12 : undefined} maxLength={tokenMode ? 128 : undefined} autoComplete={tokenMode ? "new-password" : "current-password"} /></label>}
      {tokenMode && <label>{t("Konfirmasi kata sandi", "Confirm password")}<input name="confirmation" type="password" required autoComplete="new-password" onInput={event => event.currentTarget.setCustomValidity("")} /></label>}
      <button className="cms-primary" disabled={busy || !hydrated}>{busy ? t("Memproses…", "Working…") : mode === "login" ? t("Masuk", "Sign in") : mode === "forgot-password" ? t("Kirim tautan", "Send link") : t("Simpan kata sandi", "Save password")}</button>
    </form>}
    <p><Link href={mode === "login" ? "/cms/forgot-password" : "/cms/login"}>{mode === "login" ? t("Lupa kata sandi?", "Forgot your password?") : t("Kembali ke halaman masuk", "Back to sign in")}</Link></p></section></main>;
}
