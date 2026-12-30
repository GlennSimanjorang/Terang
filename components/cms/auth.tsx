"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent } from "react";
import { api, CmsError, Feedback, useHydrated, useLanguage } from "./core";
import { arrowRightIcon, Icon } from "./icons";
import { InlinePasswordFields, PasswordInput, passwordIssue, passwordIssueMessage } from "./password-fields";

export type AuthMode = "login" | "forgot-password" | "reset-password";

type Localized = readonly [string, string];
const copy: Record<AuthMode, { title: Localized; description: Localized; action: Localized }> = {
  login: {
    title: ["Selamat datang.", "Welcome back."],
    description: ["Masuk ke workspace TERANG.", "Sign in to the TERANG workspace."],
    action: ["Masuk", "Sign in"],
  },
  "forgot-password": {
    title: ["Lupa kata sandi?", "Forgot your password?"],
    description: ["Masukkan email akun Anda untuk meminta tautan pengaturan ulang kata sandi.", "Enter your account email to request a password reset link."],
    action: ["Kirim tautan reset", "Send reset link"],
  },
  "reset-password": {
    title: ["Atur ulang kata sandi", "Reset your password"],
    description: ["Buat kata sandi baru untuk akun Anda.", "Create a new password for your account."],
    action: ["Simpan kata sandi", "Save password"],
  },
} as const;

type Issue = "missing-email" | "email" | "required-password" | "password" | "confirmation" | "same-email";

export function AuthForm({ mode, token, passwordReset = false }: { mode: AuthMode; token?: string; passwordReset?: boolean }) {
  const { t } = useLanguage();
  const router = useRouter();
  const hydrated = useHydrated();
  const id = useId();
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [issue, setIssue] = useState<Issue>();
  const [requested, setRequested] = useState(false);
  const login = mode === "login";
  const reset = mode === "reset-password";
  const invalidLink = reset && (!token || (error instanceof CmsError && error.code === "INVALID_TOKEN"));
  const messages = {
    "missing-email": t("Isi email Anda.", "Enter your email."),
    email: t("Masukkan alamat email yang valid.", "Enter a valid email address."),
    "required-password": t("Masukkan kata sandi.", "Enter your password."),
    password: passwordIssueMessage("password", t),
    confirmation: passwordIssueMessage("confirmation", t),
    "same-email": t("Kata sandi tidak boleh sama dengan email.", "The password must differ from the email address."),
  };
  const loginPasswordError = issue === "required-password" ? messages[issue] : undefined;
  const resetErrors = {
    ...(issue === "password" || issue === "same-email" ? { password: messages[issue] } : {}),
    ...(issue === "confirmation" ? { confirmation: messages[issue] } : {}),
  };
  const working = t("Memproses…", "Working…");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || !hydrated) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const email = form.elements.namedItem("email");
    const password = String(fields.get(reset ? "newPassword" : "password") ?? "");
    setError(undefined);
    setIssue(undefined);

    if (!reset && email instanceof HTMLInputElement && !email.validity.valid) {
      setIssue(email.validity.valueMissing ? "missing-email" : "email");
      email.focus();
      return;
    }
    if (login && !password) {
      setIssue("required-password");
      (form.elements.namedItem("password") as HTMLInputElement | null)?.focus();
      return;
    }
    if (reset) {
      const validation = passwordIssue(password, String(fields.get("confirmation") ?? ""), t);
      if (validation) {
        setIssue(validation.field);
        (form.elements.namedItem(validation.field === "password" ? "newPassword" : "confirmation") as HTMLInputElement | null)?.focus();
        return;
      }
    }

    lock.current = true;
    setBusy(true);
    let navigating = false;
    try {
      const payload = reset ? { token, newPassword: password } : login ? { email: fields.get("email"), password } : { email: fields.get("email") };
      await api("auth/" + mode, "POST", payload);
      form.reset();
      if (login) {
        window.location.replace("/cms");
        navigating = true;
      } else if (reset) {
        router.replace("/cms/login?reset=success");
        navigating = true;
      } else setRequested(true);
    } catch (reason) {
      if (reset && reason instanceof CmsError && reason.code === "VALIDATION_ERROR" && reason.details.some(detail => detail.path === "newPassword")) {
        setIssue("same-email");
      } else setError(reason);
    } finally {
      if (!navigating) {
        setBusy(false);
        lock.current = false;
      }
    }
  }

  return <section key={mode} className="cms-auth-content" aria-labelledby={id + "-title"}>
    <header className="cms-auth-copy">
      <h1 id={id + "-title"}>{t(...copy[mode].title)}</h1>
      <p>{t(...copy[mode].description)}</p>
    </header>
    {passwordReset && <p className="cms-auth-notice" data-state="success" role="status">
      {t("Kata sandi diperbarui. Masuk dengan kata sandi baru Anda.", "Password updated. Sign in with your new password.")}
    </p>}
    {invalidLink ? <>
      <p className="cms-auth-notice" data-state="error" role="alert">
        {t("Tautan ini tidak berlaku, sudah kedaluwarsa, atau sudah digunakan.", "This link is invalid, expired, or has already been used.")}
      </p>
      <Link className="cms-button cms-primary cms-auth-submit" href="/cms/forgot-password">
        {t("Minta tautan baru", "Request a new link")}<Icon path={arrowRightIcon} size={16} />
      </Link>
    </> : requested ? <p className="cms-auth-notice" data-state="success" role="status">
      {t("Jika alamat email ini terkait dengan akun yang memenuhi syarat, petunjuk akan dikirim melalui email.", "If this email address belongs to an eligible account, reset instructions will be sent by email.")}
    </p> : <>
      {login && error ? <p role="alert" className="cms-auth-notice" data-state="error">
        {error instanceof CmsError && error.status === 429
          ? t("Terlalu banyak percobaan. Coba lagi nanti.", "Too many attempts. Try again later.")
          : error instanceof CmsError && error.status === 401
          ? t("Email atau kata sandi salah.", "Invalid email or password.")
          : error instanceof CmsError && error.status > 0
          ? t("Server gagal memproses permintaan. Coba lagi nanti.", "Server error. Try again later.")
          : t("Periksa koneksi internet Anda.", "Check your network connection.")}
      </p> : <Feedback error={error} />}
      <form method="post" noValidate aria-busy={busy} onSubmit={event => void submit(event)} onInput={() => { setIssue(undefined); setError(undefined); }}>
        {!reset && <div className="cms-auth-field">
          <label htmlFor={id + "-email"}>{t("Email", "Email")}</label>
          <input id={id + "-email"} name="email" type="email" required disabled={busy}
            autoComplete={login ? "username" : "email"} autoCapitalize="none" spellCheck={false}
            aria-invalid={(issue === "email" || issue === "missing-email") || undefined} aria-describedby={(issue === "email" || issue === "missing-email") ? id + "-email-error" : undefined} />
          {(issue === "email" || issue === "missing-email") && <small id={id + "-email-error"} className="cms-auth-field-error" role="alert">{messages[issue]}</small>}
        </div>}
        {login && <>
          <PasswordInput appearance="auth" name="password" label={t("Kata sandi", "Password")} autoComplete="current-password"
            disabled={busy} error={loginPasswordError} />
          <Link className="cms-auth-forgot" href="/cms/forgot-password">{t("Lupa kata sandi?", "Forgot password?")}</Link>
        </>}
        {reset && <InlinePasswordFields appearance="auth" initial={false} disabled={busy} errors={resetErrors} />}
        <button type="submit" className="cms-primary cms-auth-submit" disabled={busy || !hydrated}>
          {busy ? working : t(...copy[mode].action)}<Icon path={arrowRightIcon} size={16} />
        </button>
      </form>
      <span className="cms-auth-announcement" role="status">{busy ? working : ""}</span>
    </>}
    {!login && <Link className="cms-auth-back" href="/cms/login">{t("Kembali ke halaman masuk", "Back to sign in")}</Link>}
  </section>;
}
