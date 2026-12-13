"use client";

import { useId, useState } from "react";
import { passwordLength, passwordMax, passwordMin } from "@/lib/password-policy";
import { useLanguage } from "./core";
import { eyeIcon, eyeOffIcon, Icon } from "./icons";

export function passwordIssueMessage(field: "password" | "confirmation", t: ReturnType<typeof useLanguage>["t"]) {
  return field === "password"
    ? t(`Gunakan ${passwordMin}–${passwordMax} karakter.`, `Use ${passwordMin}–${passwordMax} characters.`)
    : t("Kata sandi berbeda.", "Passwords do not match.");
}

export function passwordIssue(value: string, confirmation: string, t: ReturnType<typeof useLanguage>["t"]) {
  const length = passwordLength(value);
  if (length < passwordMin || length > passwordMax) {
    return { field: "password", message: passwordIssueMessage("password", t) } as const;
  }
  if (value !== confirmation) {
    return { field: "confirmation", message: passwordIssueMessage("confirmation", t) } as const;
  }
}

export function InlinePasswordFields({ initial, disabled, errors, appearance }: {
  initial: boolean; disabled: boolean; errors: Record<string, string>; appearance?: "auth" | "account";
}) {
  const { t } = useLanguage();
  return <>
    <PasswordInput
      name={initial ? "password" : "newPassword"} label={initial ? t("Kata sandi", "Password") : t("Kata sandi baru", "New password")}
      disabled={disabled} error={errors.password} appearance={appearance}
      hint={t(`${passwordMin}–${passwordMax} karakter. Gunakan kata sandi yang lebih panjang dan unik.`, `${passwordMin}–${passwordMax} characters. Use a longer, unique password.`)}
    />
    <PasswordInput
      name="confirmation" label={initial ? t("Konfirmasi kata sandi", "Confirm password") : t("Konfirmasi kata sandi baru", "Confirm new password")}
      disabled={disabled} error={errors.confirmation} appearance={appearance}
    />
  </>;
}

export function PasswordInput({ name, label, disabled, error, hint, autoComplete = "new-password", appearance }: {
  name: string; label: string; disabled: boolean; error?: string; hint?: string; autoComplete?: "new-password" | "current-password"; appearance?: "auth" | "account";
}) {
  const { t } = useLanguage();
  const id = useId();
  const [visible, setVisible] = useState(false);
  let toggle = name === "confirmation"
    ? visible ? t("Sembunyikan konfirmasi kata sandi", "Hide password confirmation") : t("Tampilkan konfirmasi kata sandi", "Show password confirmation")
    : visible ? t("Sembunyikan kata sandi", "Hide password") : t("Tampilkan kata sandi", "Show password");
  if (appearance === "account" && name === "currentPassword") {
    toggle = visible ? t("Sembunyikan kata sandi saat ini", "Hide current password") : t("Tampilkan kata sandi saat ini", "Show current password");
  }
  if (appearance === "account" && name === "newPassword") {
    toggle = visible ? t("Sembunyikan kata sandi baru", "Hide new password") : t("Tampilkan kata sandi baru", "Show new password");
  }
  const prefix = appearance === "auth" ? "cms-auth" : "cms-user";
  return <div className={prefix + "-field"}>
    <label htmlFor={id}>{label}</label>
    <div className={prefix + "-password" + (appearance === "auth" ? "" : " cms-composite-field")}>
      <input id={id} className={!appearance && name === "newPassword" ? "cms-user-first" : undefined} name={name} type={visible ? "text" : "password"} required disabled={disabled}
        autoComplete={autoComplete} spellCheck={false} autoCapitalize="none" aria-invalid={error ? true : undefined}
        aria-describedby={[hint && id + "-hint", error && id + "-error"].filter(Boolean).join(" ") || undefined} />
      <button type="button" aria-label={toggle} title={toggle} disabled={disabled} onClick={() => setVisible(value => !value)}>
        <Icon path={visible ? eyeOffIcon : eyeIcon} size={17} />
      </button>
    </div>
    {hint && <small id={id + "-hint"}>{hint}</small>}
    {error && <small id={id + "-error"} className={prefix + "-field-error"} role="alert">{error}</small>}
  </div>;
}
