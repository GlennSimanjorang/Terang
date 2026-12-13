"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { SettingsData } from "@/lib/server/settings";
import { api, Feedback, PendingButton, useToast, labels, LanguageTabs, useConfirm, useLanguage, useUnsaved, type Locale, pageDescriptions } from "./core";
import { SettingsSkeleton } from "./skeleton";
import { LoadError } from "./workspace-state";
import { fieldIssue, firstIssuePath } from "./content-fields";
import { Icon, moduleIcons } from "./icons";

const linkIcon = "M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2m2 6a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2";
const eyeIcon = "M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12zm13 0a3 3 0 1 0-6 0 3 3 0 0 0 6 0z";
const trashIcon = "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13";
const platforms: Record<string, { name: string; icon?: string }> = {
  instagram: { name: "Instagram", icon: "M8 3h8a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5zm8 9a4 4 0 1 1-8 0 4 4 0 0 1 8 0zm1-5h.01" },
  linkedin: { name: "LinkedIn", icon: "M4 8v12m0-16v.1M10 20V9m0 4a5 5 0 0 1 10 0v7" },
  youtube: { name: "YouTube", icon: "M6 5h12a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V9a4 4 0 0 1 4-4zm4 4 5 3-5 3z" },
  tiktok: { name: "TikTok" },
  facebook: { name: "Facebook", icon: "M14 21v-9h4l1-4h-5V6c0-1 .5-2 2-2h3V1h-3c-4 0-6 2-6 5v2H7v4h3v9" },
  x: { name: "X" },
};

type SocialLink = SettingsData["socialLinks"][number];
type Draft = Omit<SettingsData, "socialLinks"> & { socialLinks: { key: number; link: SocialLink }[] };

function payload(draft: Draft): SettingsData {
  return { contact: draft.contact, whatsappCta: draft.whatsappCta, socialLinks: draft.socialLinks.map(row => row.link) };
}

function SettingsCard({ title, description, icon, count, children }: {
  title: string; description: string; icon: string; count?: string; children: ReactNode;
}) {
  return <section className="cms-settings-card">
    <header>
      <span className="cms-settings-icon"><Icon path={icon} size={17} /></span>
      <div><h2>{title} {count !== undefined && <span className="cms-settings-count">{count}</span>}</h2><p>{description}</p></div>
    </header>
    {children}
  </section>;
}

function SettingField({ label, name, help, error, children }: {
  label: string; name: string; help?: string; error: unknown;
  children: (attributes: { id: string; name: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode;
}) {
  const { t } = useLanguage();
  const id = "cms-settings-" + name;
  const issue = fieldIssue(error, name);
  const describedBy = [help && id + "-help", issue && id + "-error"].filter(Boolean).join(" ") || undefined;
  return <div className="cms-settings-field">
    <label htmlFor={id}>{label}</label>
    {children({ id, name, "aria-invalid": issue ? true : undefined, "aria-describedby": describedBy })}
    {help && <small id={id + "-help"}>{help}</small>}
    {issue && <small className="cms-field-issue" id={id + "-error"}>{t(issue.message, "Review this value.")}</small>}
  </div>;
}

function MessagePreview({ number, message }: { number: string; message: string }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  return <div className="cms-settings-preview">
    <button type="button" aria-expanded={open} aria-controls="cms-settings-message-preview" onClick={() => setOpen(value => !value)}>
      <Icon path={eyeIcon} size={16} />
      {open ? t("Tutup pratinjau", "Close preview") : t("Pratinjau pesan", "Preview message")}
    </button>
    <div id="cms-settings-message-preview" className="cms-settings-preview-fold" data-open={open} inert={!open} aria-hidden={!open}>
      <div className="cms-settings-preview-clip">
        <figure className="cms-settings-chat">
          <div className="cms-settings-chat-head"><span className="cms-settings-icon"><Icon path={moduleIcons.testimonials} size={16} /></span>
            <div><strong>TERANG</strong><small>{number.trim() ? number : t("Nomor belum diisi", "No number entered")}</small></div>
          </div>
          <p className="cms-settings-bubble" data-empty={!message.trim()}>{message.trim() ? message : t("Pesan belum diisi.", "No message entered.")}</p>
          <figcaption>{t("Simulasi pesan sebelum dikirim.", "Simulation of the message before sending.")}</figcaption>
        </figure>
      </div>
    </div>
  </div>;
}

export function Settings() {
  const { t, locale: uiLocale } = useLanguage();
  const [locale, setLocale] = useState<Locale>("id");
  const [state, setState] = useState<{ draft: Draft; baseline: string }>();
  const [error, setError] = useState<unknown>();
  const notify = useToast();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [attempt, retry] = useState(0);
  const nextKey = useRef(0);
  const saveLock = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const focusAfterEdit = useRef<number | "add" | undefined>(undefined);
  const { confirm, confirmDestructive, confirmation } = useConfirm();
  const draft = state?.draft;
  const dirty = !!state && JSON.stringify(payload(state.draft)) !== state.baseline;
  useUnsaved(dirty);

  useEffect(() => {
    const controller = new AbortController();
    void api<SettingsData>("admin/settings", "GET", undefined, controller.signal).then(({ data }) => {
      if (controller.signal.aborted) return;
      const draft: Draft = {
        contact: data.contact, whatsappCta: data.whatsappCta, socialLinks: data.socialLinks.map(link => ({ key: nextKey.current++, link })),
      };
      setState({ draft, baseline: JSON.stringify(payload(draft)) });
    }).catch(reason => { if (!controller.signal.aborted) setError(reason); });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    const target = focusAfterEdit.current;
    if (target === undefined) return;
    focusAfterEdit.current = undefined;
    const selector = target === "add" ? "[data-add-link]" : `[data-social-row="${target}"] select`;
    form.current?.querySelector<HTMLElement>(selector)?.focus();
  }, [draft]);

  useEffect(() => {
    const path = firstIssuePath(error);
    if (busy || !path) return;
    const control = [...(form.current?.elements ?? [])].find(element => element.getAttribute("name") === path);
    if (control instanceof HTMLElement) control.focus();
  }, [busy, error, locale]);

  function change(update: (current: Draft) => Draft) {
    setState(current => current && ({ ...current, draft: update(current.draft) }));
    setSaved(false);
    setError(undefined);
  }

  function changeContact(key: keyof SettingsData["contact"], value: string) {
    change(current => ({ ...current, contact: { ...current.contact, [key]: value } }));
  }

  function changeLink(key: number, field: keyof SocialLink, value: string) {
    change(current => ({ ...current, socialLinks: current.socialLinks.map(row =>
      row.key === key ? { ...row, link: { ...row.link, [field]: value } } : row) }));
  }

  function addLink() {
    const key = nextKey.current++;
    focusAfterEdit.current = key;
    change(current => ({ ...current, socialLinks: [...current.socialLinks, { key, link: { platform: "instagram", label: "", url: "" } }] }));
  }

  async function save(current: Draft) {
    if (saveLock.current) return;
    saveLock.current = true;
    setBusy(true);
    setError(undefined);
    setSaved(false);
    try {
      const { data } = await api<SettingsData>("admin/settings", "PUT", payload(current));
      const savedDraft: Draft = {
        contact: data.contact, whatsappCta: data.whatsappCta,
        socialLinks: data.socialLinks.map((link, index) => ({ key: current.socialLinks[index]?.key ?? nextKey.current++, link })),
      };
      setState({ draft: savedDraft, baseline: JSON.stringify(payload(savedDraft)) });
      setSaved(true);
      notify(t("Pengaturan situs diperbarui.", "Website settings updated."));
    } catch (reason) {
      const language = /^whatsappCta\.translations\.(id|en)\./.exec(firstIssuePath(reason) ?? "")?.[1];
      if (language === "id" || language === "en") setLocale(language);
      if (firstIssuePath(reason)) setError(reason);
      else throw reason;
    } finally {
      setBusy(false);
      saveLock.current = false;
    }
  }

  const message = draft?.whatsappCta.translations[locale].prefilledText ?? "";
  const status = busy ? t("Menyimpan pengaturan...", "Saving settings...")
    : dirty ? t("Perubahan belum disimpan", "Unsaved changes")
    : saved ? t("Pengaturan tersimpan", "Settings saved")
    : t("Tidak ada perubahan", "No changes");

  return <div className="cms-settings">
    <header className="cms-gallery-page-head"><div><h1>{t(...labels.settings)}</h1>
      <p>{t(...pageDescriptions.settings)}</p>
    </div></header>
    {!draft ? error ? <LoadError error={error} title={t("Pengaturan situs gagal dimuat", "Couldn’t load website settings")}
      retry={() => { setError(undefined); retry(value => value + 1); }} /> : <SettingsSkeleton /> : <form ref={form} className="cms-settings-form" onSubmit={event => {
      event.preventDefault();
      if (!dirty || busy || saveLock.current) return;
      confirm(t("Terapkan pengaturan ke situs sekarang?", "Apply these settings to the website now?"), () => save(draft), t("Menyimpan…", "Saving…"));
    }}>
      <SettingsCard title={t("Informasi kontak", "Contact information")} description={t("Informasi yang ditampilkan pada website.", "Information displayed on the website.")}
        icon={moduleIcons.account}>
        <div className="cms-settings-pair">
          <SettingField name="contact.email" label="Email" error={error}>{props =>
            <input {...props} type="email" required disabled={busy} value={draft.contact.email} onChange={event => changeContact("email", event.target.value)} />
          }</SettingField>
          <SettingField name="contact.phone" label={t("Nomor telepon", "Phone number")} error={error}>{props =>
            <input {...props} type="tel" required disabled={busy} value={draft.contact.phone} onChange={event => changeContact("phone", event.target.value)} />
          }</SettingField>
        </div>
      </SettingsCard>
      <SettingsCard title="WhatsApp" description={t("Atur nomor tujuan dan pesan otomatis pengunjung.", "Set the destination number and prefilled visitor message.")}
        icon={moduleIcons.testimonials}>
        <div className="cms-settings-number">
          <SettingField name="contact.whatsappNumber" label={t("Nomor WhatsApp", "WhatsApp number")} error={error}
            help={t("Gunakan kode negara tanpa tanda +, spasi, atau tanda hubung.", "Include the country code without a plus sign, spaces, or hyphens.")}>{props =>
            <input {...props} type="tel" inputMode="numeric" pattern="[0-9]{8,15}" required disabled={busy} value={draft.contact.whatsappNumber}
              onChange={event => changeContact("whatsappNumber", event.target.value)} />
          }</SettingField>
        </div>
        <div className="cms-settings-message">
          <div className="cms-settings-message-head"><h3>{t("Pesan otomatis", "Prefilled message")}</h3>
            <fieldset className="cms-content-language" disabled={busy}><LanguageTabs value={locale} onChange={setLocale} /></fieldset>
          </div>
          <SettingField name={`whatsappCta.translations.${locale}.prefilledText`} label={t("Pesan WhatsApp", "WhatsApp message")} error={error}
            help={t("Pesan ini akan terisi otomatis ketika pengunjung membuka tautan WhatsApp. Pengunjung tetap harus mengirimnya sendiri.", "The message is prefilled when a visitor opens the WhatsApp link. The visitor still needs to send it.")}>{props =>
            <textarea {...props} rows={4} required disabled={busy} value={message} onChange={event => {
              const prefilledText = event.target.value;
              change(current => ({ ...current, whatsappCta: { translations: { ...current.whatsappCta.translations, [locale]: { prefilledText } } } }));
            }} />
          }</SettingField>
          <MessagePreview number={draft.contact.whatsappNumber} message={message} />
        </div>
      </SettingsCard>
      <SettingsCard title={t("Media sosial", "Social media")} description={t("Kelola tautan platform sosial TERANG.", "Manage TERANG’s social media links.")}
        icon={linkIcon} count={draft.socialLinks.length.toLocaleString(uiLocale)}>
        {draft.socialLinks.length === 0 && <p className="cms-settings-empty"><Icon path={linkIcon} size={16} />
          {t("Belum ada tautan media sosial.", "No social media links yet.")}
        </p>}
        {draft.socialLinks.map(({ key, link }, index) => {
          const platform = platforms[link.platform];
          const name = platform?.name ?? link.platform;
          return <article key={key} className="cms-settings-social" data-social-row={key}>
            <header>
              <span className="cms-settings-icon"><Icon path={platform?.icon ?? linkIcon} size={16} /></span><h3>{name}</h3>
              <button type="button" className="cms-settings-remove" disabled={busy}
                aria-label={t("Hapus tautan " + (link.label || name), "Remove " + (link.label || name) + " link")}
                title={t("Hapus tautan", "Remove link")} onClick={() => confirmDestructive({
                  title: t("Hapus tautan media sosial?", "Remove social media link?"),
                  description: t("Tautan akan dihapus dari pengaturan. Perubahan berlaku setelah pengaturan disimpan.", "The link will be removed from settings. The change takes effect after settings are saved."),
                  label: t("Hapus tautan", "Remove link"),
                  record: { name: link.label || name, collection: link.label && link.label !== name ? name : undefined },
                }, undefined, () => {
                  focusAfterEdit.current = draft.socialLinks[index + 1]?.key ?? draft.socialLinks[index - 1]?.key ?? "add";
                  change(current => ({ ...current, socialLinks: current.socialLinks.filter(row => row.key !== key) }));
                })}><Icon path={trashIcon} size={17} /></button>
            </header>
            <div className="cms-settings-pair">
              <SettingField name={`socialLinks[${index}].platform`} label="Platform" error={error}>{props =>
                <select {...props} disabled={busy} value={link.platform} onChange={event => changeLink(key, "platform", event.target.value)}>
                  {Object.entries(platforms).map(([value, display]) => <option key={value} value={value}>{display.name}</option>)}
                </select>
              }</SettingField>
              <SettingField name={`socialLinks[${index}].label`} label="Label" error={error}>{props =>
                <input {...props} required disabled={busy} value={link.label} onChange={event => changeLink(key, "label", event.target.value)} />
              }</SettingField>
            </div>
            <SettingField name={`socialLinks[${index}].url`} label="URL" error={error}>{props =>
              <input {...props} type="url" pattern="https://.+" required disabled={busy} value={link.url}
                onChange={event => changeLink(key, "url", event.target.value)} />
            }</SettingField>
          </article>;
        })}
        <button type="button" className="cms-settings-add" data-add-link disabled={busy} onClick={addLink}>
          <Icon path="M12 5v14m-7-7h14" size={16} />{t("Tambah tautan", "Add link")}
        </button>
      </SettingsCard>
      <Feedback error={error} />
      <div className="cms-seo-actions cms-settings-actions">
        <section><strong data-saved={saved}>{status}</strong>
          <small>{t("Perubahan berlaku langsung setelah disimpan.", "Changes apply as soon as they are saved.")}</small>
        </section>
        <PendingButton type="submit" className="cms-primary" disabled={!dirty} pending={busy} pendingLabel={t("Menyimpan…", "Saving…")}>{t("Simpan pengaturan", "Save settings")}</PendingButton>
      </div>
    </form>}
    {confirmation}
  </div>;
}
