"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { api, CmsError, endSession, Feedback, PendingButton, useToast, useConfirm, useLanguage, type User, pageDescriptions } from "./core";
import { Icon, moduleIcons } from "./icons";
import { InlinePasswordFields, PasswordInput, passwordIssue, passwordIssueMessage } from "./password-fields";
import { initials, roleLabel } from "./user-identity";

const icons = {
  lock: "M6 10h12v10H6zm2 0V7a4 4 0 0 1 8 0v3m-4 4v2",
  device: "M3 5h18v12H3zm9 12v3m-4 0h8",
  shield: "M12 3l7 3v5c0 4-2 7-7 10-5-3-7-6-7-10V6z",
  info: "M12 7h.01M12 11v5m0-13a9 9 0 1 1 0 18 9 9 0 0 1 0-18",
  logout: "M10 3H5v18h5m-1-9h12m-5-5 5 5-5 5",
};

const fields = ["currentPassword", "newPassword", "confirmation"] as const;
type Field = (typeof fields)[number];
type Translate = ReturnType<typeof useLanguage>["t"];
const initialValidation = { missing: [...fields], issue: undefined as "password" | "confirmation" | undefined };
type ServerIssue = "incorrect" | "matches-email";

function passwordFormData(form: HTMLFormElement, t: Translate) {
  const values = Object.fromEntries(fields.map(field => {
    const input = form.elements.namedItem(field);
    return [field, input instanceof HTMLInputElement ? input.value : ""];
  }));
  const { currentPassword, newPassword, confirmation } = values;
  const missing = fields.filter(field => !values[field]);
  return {
    currentPassword, newPassword, missing, issue: newPassword ? passwordIssue(newPassword, confirmation, t)?.field : undefined,
  };
}

function AccountCard({ area, title, icon, description, children }: {
  area: "profile" | "security" | "sessions"; title: string; icon: string; description?: string; children: ReactNode;
}) {
  const id = "cms-account-" + area;
  return <section className={"cms-settings-card cms-account-card cms-account-" + area} aria-labelledby={id}>
    <header>
      <span className="cms-settings-icon"><Icon path={icon} size={17} /></span>
      <div><h2 id={id}>{title}</h2>{description && <p>{description}</p>}</div>
    </header>
    {children}
  </section>;
}

export function Account({ user }: { user: User }) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);

  const { confirmNeutral, confirmDestructive, confirmation } = useConfirm();
  const active = user.status === "active";
  const signOutLabel = t("Keluar", "Sign out");
  const allSessionsLabel = t("Keluar dari semua sesi", "Sign out of all sessions");


  function confirmSignOut(all: boolean) {
    const open = all ? confirmDestructive : confirmNeutral;
    open(all ? {
      title: t("Keluar dari semua sesi?", "Sign out of all sessions?"),
      description: t("Seluruh sesi login Anda akan diakhiri, termasuk perangkat ini. Anda perlu masuk kembali untuk mengakses CMS.",
        "All your login sessions will end, including this device. You will need to sign in again to access the CMS."),
      label: t("Keluar semua sesi", "Sign out of all sessions"),
      pendingLabel: t("Sedang keluar…", "Signing out…"),
    } : {
      title: t("Keluar dari akun?", "Sign out?"),
      description: t("Akhiri sesi login pada perangkat ini. Sesi di perangkat lain tetap aktif.",
        "End your login session on this device. Your other sessions will remain active."),
      label: signOutLabel,
      pendingLabel: t("Sedang keluar…", "Signing out…"),
    }, () => endSession(all), () => window.location.replace("/cms/login"));
  }

  return <section className="cms-account-workspace">
    <header className="cms-gallery-page-head">
      <div><h1>{t("Akun saya", "My account")}</h1>
        <p>{t(...pageDescriptions.account)}</p></div>
    </header>
    <div className="cms-account-grid">
      <AccountCard area="profile" title={t("Informasi profil", "Profile information")} icon={moduleIcons.account}>
        <div className="cms-account-profile-identity">
          <span className="cms-user-avatar" aria-hidden="true">{initials(user.name)}</span>
          <div><strong>{user.name}</strong><small>{user.email}</small></div>
          <span className="cms-account-role"><Icon path={icons.shield} size={14} />{roleLabel(user.role, t)}</span>
        </div>
        <dl className="cms-account-status"><dt>{t("Status akun", "Account status")}</dt>
          <dd className="cms-user-status" data-active={active}>{active ? t("Aktif", "Active") : t("Nonaktif", "Inactive")}</dd>
        </dl>
      </AccountCard>
      <AccountCard area="security" title={t("Keamanan akun", "Account security")} icon={icons.lock}
        description={t("Perbarui kata sandi untuk menjaga keamanan akun Anda.", "Update your password to keep your account secure.")}>
        <PasswordForm busy={busy} setBusy={setBusy} />
      </AccountCard>
      <AccountCard area="sessions" title={t("Sesi login", "Login sessions")} icon={icons.device}>
        <div className="cms-account-session">
          <div><h3>{t("Keluar dari akun", "Sign out")}</h3>
            <p>{t("Akhiri sesi login pada perangkat ini.", "End your login session on this device.")}</p></div>
          <button type="button" disabled={busy} onClick={() => confirmSignOut(false)}>
            <Icon path={icons.logout} size={15} />{signOutLabel}
          </button>
        </div>
        <div className="cms-account-session">
          <div><h3>{allSessionsLabel}</h3>
            <p>{t("Akhiri seluruh sesi login di semua perangkat.", "End all login sessions across your devices.")}</p></div>
          <button type="button" className="cms-account-session-danger" disabled={busy} onClick={() => confirmSignOut(true)}>
            <Icon path={icons.logout} size={15} />{allSessionsLabel}
          </button>
        </div>
      </AccountCard>
    </div>
    {confirmation}
  </section>;
}

function PasswordForm({ busy, setBusy }: {
  busy: boolean; setBusy: (value: boolean) => void;
}) {
  const { t } = useLanguage();
  const lock = useRef(false);
  const notify = useToast();
  const [generation, setGeneration] = useState(0);
  const [validation, setValidation] = useState(initialValidation);
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [serverIssue, setServerIssue] = useState<ServerIssue>();
  const [error, setError] = useState<unknown>();
  const missing = (field: Field) => touched[field] && validation.missing.includes(field);
  const currentError = serverIssue === "incorrect" ? t("Kata sandi saat ini salah.", "The current password is incorrect.")
    : missing("currentPassword") ? t("Masukkan kata sandi saat ini.", "Enter your current password.") : undefined;
  const passwordError = serverIssue === "matches-email" ? t("Kata sandi baru harus berbeda dari email.", "The new password must differ from the email address.")
    : missing("newPassword") ? t("Masukkan kata sandi baru.", "Enter a new password.")
    : touched.newPassword && validation.issue === "password" ? passwordIssueMessage("password", t) : undefined;
  const confirmationError = missing("confirmation") ? t("Konfirmasi kata sandi baru.", "Confirm your new password.")
    : touched.confirmation && validation.issue === "confirmation" ? passwordIssueMessage("confirmation", t) : undefined;
  const saving = t("Menyimpan…", "Saving…");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    const form = event.currentTarget;
    const data = passwordFormData(form, t);
    if (data.missing.length || data.issue || serverIssue) return;
    lock.current = true;
    setBusy(true);
    setError(undefined);
    try {
      await api("auth/password", "PATCH", { currentPassword: data.currentPassword, newPassword: data.newPassword });
      form.reset();
      setGeneration(value => value + 1);
      setTouched({});
      setValidation(initialValidation);
      notify(t("Kata sandi diperbarui.", "Password changed."));
    } catch (reason) {
      if (reason instanceof CmsError && reason.code === "VALIDATION_ERROR") {
        if (reason.details.some(detail => detail.path === "currentPassword")) setServerIssue("incorrect");
        else if (reason.details.some(detail => detail.path === "newPassword")) setServerIssue("matches-email");
        else setError(reason);
      } else setError(reason);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return <>
    <form method="post" aria-busy={busy} onSubmit={event => void save(event)} onInput={event => {
      const { missing, issue } = passwordFormData(event.currentTarget, t);
      setValidation({ missing, issue });
      const field = event.target;
      if (!(field instanceof HTMLInputElement)) return;
      if ((field.name === "currentPassword" && serverIssue === "incorrect")
        || (field.name === "newPassword" && serverIssue === "matches-email")) setServerIssue(undefined);
    }} onBlur={event => {
      const target = event.target;
      if (target instanceof HTMLInputElement && fields.some(field => field === target.name)) {
        const { missing, issue } = passwordFormData(event.currentTarget, t);
        setValidation({ missing, issue });
        setTouched(previous => ({ ...previous, [target.name]: true }));
      }
    }}>
      <Feedback error={error} />
      <div className="cms-account-passwords" key={generation}>
        <PasswordInput name="currentPassword" label={t("Kata sandi saat ini", "Current password")}
          autoComplete="current-password" appearance="account" disabled={busy} error={currentError} />
        <InlinePasswordFields initial={false} appearance="account" disabled={busy}
          errors={{ password: passwordError ?? "", confirmation: confirmationError ?? "" }} />
      </div>
      <p className="cms-user-notice"><Icon path={icons.info} size={16} />
        {t("Mengubah kata sandi akan mengakhiri sesi login Anda di perangkat lain.",
          "Changing your password will sign you out of your other devices.")}
      </p>
      <footer className="cms-account-security-actions">
        <PendingButton type="submit" className="cms-primary" disabled={Boolean(validation.missing.length || validation.issue || serverIssue)} pending={busy} pendingLabel={saving}>
          {t("Simpan kata sandi", "Save password")}
        </PendingButton>
      </footer>
    </form>
  </>;
}
