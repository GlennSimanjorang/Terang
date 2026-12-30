"use client";
import Image from "next/image";
import { MediaPicker } from "./media";

import Link from "next/link";
import { moduleIcons } from "./icons";
import { SettingField, SettingsCard } from "./settings-card";
import { formatInvoiceNumber } from "@/lib/server/invoice-math";
import { displayInvoiceNumber } from "@/lib/server/invoice-pdf-model";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  api,
  Feedback,
  PendingButton,
  pageDescriptions,
  useLanguage,
  useToast,
} from "./core";
import { TableSkeleton } from "./skeleton";
import { LoadError, retryableLoad } from "./workspace-state";
import type { InvoiceTemplateKey } from "@/lib/server/invoice-templates";

export type IssuerDto = {
  id: string;
  templateKey: InvoiceTemplateKey;
  numberStyle: "compact" | "year";
  name: string;
  ownerName: string | null;
  address: string | null;
  email: string | null;
  tagline: string | null;
  website: string | null;
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  signatoryName: string | null;
  signatoryCity: string | null;
  docCode: string;
  numberPrefix: string;
  defaultTermsDays: number;
  accentColor: string;
  paperColor: string;
  logoMediaId: string | null;
  logoWidth: number;
  logoHeight: number;
  signatureMediaId: string | null;
  footerMediaId: string | null;
  footerWidth: number;
  footerHeight: number;
  isArchived: boolean;
  bankAccount: {
    id: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
  } | null;
};

type SequenceDto = { numberPrefix: string; year: number; lastNumber: number; nextNumber: number };

export function InvoiceNavTabs({ active }: { active: "invoices" | "settings" }) {
  const { t } = useLanguage();
  return (
    <nav className="cms-invoice-tabs" aria-label={t("Submenu invoice", "Invoice sections")}>
      <Link href="/cms/invoices" aria-current={active === "invoices" ? "page" : undefined}>
        {t("Daftar Invoice", "Invoices")}
      </Link>
      <Link href="/cms/invoices?tab=settings" aria-current={active === "settings" ? "page" : undefined}>
        {t("Pengaturan", "Settings")}
      </Link>
    </nav>
  );
}

export function InvoiceSettingsPage() {
  const { t } = useLanguage();
  const [items, setItems] = useState<IssuerDto[]>();
  const [error, setError] = useState<unknown>();
  const [revision, setRevision] = useState(0);
  const [activeTemplate, setActiveTemplate] = useState<InvoiceTemplateKey>("terang");
  const [dirtyTemplates, setDirtyTemplates] = useState<Record<string, boolean>>({});
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const reportDirty = useCallback((template: InvoiceTemplateKey, dirty: boolean) => {
    setDirtyTemplates((current) => current[template] === dirty ? current : { ...current, [template]: dirty });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void api<IssuerDto[]>("admin/issuers", "GET", undefined, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setItems(res.data);
        setError(undefined);
      })
      .catch((reason) => {
        if (controller.signal.aborted) return;
        setError(reason);
        if (!retryableLoad(reason)) setItems(undefined);
      });
    return () => controller.abort();
  }, [revision]);

  return (
    <div>
      <header className="cms-gallery-page-head cms-invoice-page-head">
        <div>
          <h1>{t("Invoice", "Invoices")}</h1>
          <p>{t(...pageDescriptions.invoices)}</p>
        </div>
      </header>
      <InvoiceNavTabs active="settings" />

      {error && !items ? (
        <LoadError error={error} retry={() => setRevision((v) => v + 1)} />
      ) : !items ? (
        <div className="cms-panel"><TableSkeleton columns={3} rows={6} /></div>
      ) : items.length === 0 ? (
        <div className="cms-panel">
          <p>{t("Data template penerbit (TERANG / PARATAXIS) belum tersedia di database.", "Issuer template records (TERANG / PARATAXIS) are not yet present in the database.")}</p>
        </div>
      ) : (
        <div className="cms-invoice-settings-grid">
          <div className="cms-invoice-settings-mobile-tabs cms-tabs" role="tablist" aria-label={t("Template invoice", "Invoice templates")}>
            {items.map((issuer, index) => {
              const selected = activeTemplate === issuer.templateKey;
              const dirty = dirtyTemplates[issuer.templateKey] === true;
              const label = issuer.templateKey === "terang" ? "TERANG" : "PARATAXIS";
              return (
                <button
                  key={issuer.id}
                  ref={(element) => { tabRefs.current[index] = element; }}
                  id={`invoice-settings-tab-${issuer.templateKey}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={`invoice-settings-panel-${issuer.templateKey}`}
                  aria-label={dirty ? `${label}, ${t("perubahan belum disimpan", "unsaved changes")}` : label}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveTemplate(issuer.templateKey)}
                  onKeyDown={(event) => {
                    let nextIndex = index;
                    if (event.key === "ArrowRight") nextIndex = (index + 1) % items.length;
                    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + items.length) % items.length;
                    else if (event.key === "Home") nextIndex = 0;
                    else if (event.key === "End") nextIndex = items.length - 1;
                    else return;
                    event.preventDefault();
                    setActiveTemplate(items[nextIndex].templateKey);
                    tabRefs.current[nextIndex]?.focus();
                  }}
                >
                  {label}
                  {dirty && <span className="cms-invoice-settings-dirty" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
          {items.map((issuer) => (
            <section
              key={issuer.id}
              className="cms-invoice-settings-panel"
              id={`invoice-settings-panel-${issuer.templateKey}`}
              role="tabpanel"
              aria-labelledby={`invoice-settings-tab-${issuer.templateKey}`}
              tabIndex={0}
              data-template={issuer.templateKey}
              data-active={activeTemplate === issuer.templateKey}
            >
              <TemplateSettingsCard
                issuer={issuer}
                onSaved={() => setRevision((v) => v + 1)}
                onDirtyChange={reportDirty}
              />
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function InvoiceArtwork({ template, slot, media, choose }: {
  template: InvoiceTemplateKey; slot: "logo" | "signature"; media: string | null; choose: () => void;
}) {
  const { t } = useLanguage();
  const [asset, setAsset] = useState<{ source: "configured" | "default" | "missing" | "error"; url?: string }>();
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ template, slot });
    if (media) params.set("media", media);
    void fetch("/api/cms/admin/invoices/artwork?" + params, {
      cache: "no-store", signal: controller.signal, headers: { "X-Terang-CMS": "1" },
    }).then(async response => {
      if (!response.ok) throw new Error("Artwork unavailable");
      const result = await response.json();
      if (!controller.signal.aborted) setAsset(result);
    }).catch(() => { if (!controller.signal.aborted) setAsset({ source: "error" }); });
    return () => controller.abort();
  }, [template, slot, media]);
  const label = slot === "logo" ? "Logo" : t("Tanda tangan", "Signature");
  const change = media || asset?.url;
  return <div className="invoice-artwork">
    {asset?.url && <Image unoptimized width={120} height={60} className="cms-image" src={asset.url} alt={label} />}
    <small role="status" data-source={asset?.source}>{!asset ? t("Memeriksa aset...", "Checking artwork...")
      : asset.source === "configured" ? t("Dari pustaka media", "From the media library")
      : asset.source === "default" ? media
        ? t("Format media tidak didukung. Menggunakan bawaan template.", "Unsupported format. Using the template default.")
        : t("Bawaan template", "Template default")
      : asset.source === "missing" ? t("Aset tidak tersedia. Pilih gambar.", "Artwork missing. Choose an image.")
      : t("Status aset gagal dimuat.", "Unable to check artwork.")}</small>
    <button type="button" className="cms-button" onClick={choose}>
      {slot === "logo" ? change ? t("Ganti logo", "Change logo") : t("Pilih logo", "Choose logo")
        : change ? t("Ganti tanda tangan", "Change signature") : t("Pilih tanda tangan", "Choose signature")}
    </button>
  </div>;
}

function TemplateSettingsCard({ issuer, onSaved, onDirtyChange }: {
  issuer: IssuerDto;
  onSaved: () => void;
  onDirtyChange: (template: InvoiceTemplateKey, dirty: boolean) => void;
}) {
  const { t } = useLanguage();
  const notify = useToast();
  const isTerang = issuer.templateKey === "terang";
  const [baseline, setBaseline] = useState<SequenceDto>();
  const [numberRevision, setNumberRevision] = useState(0);
  const [lookupFailed, setLookupFailed] = useState(false);

  const [name, setName] = useState(issuer.name);
  const [ownerName, setOwnerName] = useState(issuer.ownerName ?? "");
  const [address, setAddress] = useState(issuer.address ?? "");
  const [email, setEmail] = useState(issuer.email ?? "");
  const [contactName, setContactName] = useState(issuer.contactName ?? "");
  const [contactPhone, setContactPhone] = useState(issuer.contactPhone ?? "");
  const [contactEmail, setContactEmail] = useState(issuer.contactEmail ?? "");
  const [logo, setLogo] = useState(issuer.logoMediaId);
  const [signature, setSignature] = useState(issuer.signatureMediaId);
  const [picker, setPicker] = useState<"logo" | "signature" | null>(null);
  const [website, setWebsite] = useState(issuer.website ?? "");
  const [signatoryName, setSignatoryName] = useState(issuer.signatoryName ?? "");
  const [signatoryCity, setSignatoryCity] = useState(issuer.signatoryCity ?? "");
  const [bankName, setBankName] = useState(issuer.bankAccount?.bankName ?? "");
  const [accountNumber, setAccountNumber] = useState(issuer.bankAccount?.accountNumber ?? "");
  const [accountName, setAccountName] = useState(issuer.bankAccount?.accountName ?? "");
  const [numberPrefix, setNumberPrefix] = useState(issuer.numberPrefix);
  const [nextNumber, setNextNumber] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();

  const dirty = name.trim() !== issuer.name.trim() ||
    (ownerName.trim() || "") !== (issuer.ownerName?.trim() || "") ||
    (address.trim() || "") !== (issuer.address?.trim() || "") ||
    (email.trim() || "") !== (issuer.email?.trim() || "") ||
    (contactName.trim() || "") !== (issuer.contactName?.trim() || "") ||
    (contactPhone.trim() || "") !== (issuer.contactPhone?.trim() || "") ||
    (contactEmail.trim() || "") !== (issuer.contactEmail?.trim() || "") ||
    (website.trim() || "") !== (issuer.website?.trim() || "") ||
    logo !== issuer.logoMediaId ||
    signature !== issuer.signatureMediaId ||
    (signatoryName.trim() || "") !== (issuer.signatoryName?.trim() || "") ||
    (signatoryCity.trim() || "") !== (issuer.signatoryCity?.trim() || "") ||
    (bankName.trim() || "") !== (issuer.bankAccount?.bankName.trim() || "") ||
    (accountNumber.trim() || "") !== (issuer.bankAccount?.accountNumber.trim() || "") ||
    (accountName.trim() || "") !== (issuer.bankAccount?.accountName.trim() || "") ||
    Boolean(baseline && (numberPrefix.trim() !== baseline.numberPrefix || Number(nextNumber) !== baseline.nextNumber));

  useEffect(() => {
    onDirtyChange(issuer.templateKey, dirty);
  }, [dirty, issuer.templateKey, onDirtyChange]);

  useEffect(() => {
    const controller = new AbortController();
    void api<SequenceDto>(`admin/invoices/next-number?issuerId=${encodeURIComponent(issuer.id)}`, "GET", undefined, controller.signal)
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setLookupFailed(false);
        setBaseline(data);
        setNumberPrefix(data.numberPrefix);
        setNextNumber(String(data.nextNumber));
      })
      .catch(() => {
        if (!controller.signal.aborted) setLookupFailed(true);
      });
    return () => controller.abort();
  }, [issuer.id, numberRevision]);

  const previewNumber = baseline && Number.isSafeInteger(Number(nextNumber)) && Number(nextNumber) >= 1 && numberPrefix.trim()
    ? displayInvoiceNumber(
        issuer.templateKey,
        formatInvoiceNumber(numberPrefix.trim(), baseline.year, Number(nextNumber), issuer.numberStyle),
        numberPrefix.trim(),
      )
    : "—";

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const numberingChanged = baseline && (numberPrefix.trim() !== baseline.numberPrefix || Number(nextNumber) !== baseline.nextNumber);
      const hasBank = bankName.trim() || accountNumber.trim() || accountName.trim();
      await api(`admin/issuers/${encodeURIComponent(issuer.id)}`, "PUT", {
        name: name.trim(),
        ownerName: ownerName.trim() || null,
        address: address.trim() || null,
        email: email.trim() || null,
        logoMediaId: logo,
        website: website.trim() || null,
        contactName: contactName.trim() || null,
        contactPhone: contactPhone.trim() || null,
        contactEmail: contactEmail.trim() || null,
        signatureMediaId: signature,
        signatoryName: signatoryName.trim() || null,
        signatoryCity: signatoryCity.trim() || null,
        ...(baseline && numberingChanged
          ? { numbering: {
              year: baseline.year,
              expectedLastNumber: baseline.lastNumber,
              expectedPrefix: baseline.numberPrefix,
              numberPrefix: numberPrefix.trim(),
              nextNumber: Number(nextNumber),
            } }
          : {}),
        ...(hasBank
          ? {
              bankAccount: {
                bankName: bankName.trim(),
                accountNumber: accountNumber.trim(),
                accountName: accountName.trim(),
              },
            }
          : {}),
      });
      notify(t(`Pengaturan ${isTerang ? "TERANG" : "PARATAXIS"} disimpan.`, `${isTerang ? "TERANG" : "PARATAXIS"} settings saved.`));
      if (numberingChanged) {
        setBaseline(undefined);
        setNumberRevision((value) => value + 1);
      }
      onSaved();
    } catch (reason) {
      setError(reason);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="cms-settings cms-settings-form cms-issuer-settings" aria-label={isTerang ? "TERANG" : "PARATAXIS"}>
      <header className="cms-invoice-settings-card-head">
        <div>
          <h2>{isTerang ? "TERANG" : "PARATAXIS"}</h2>
          <small>
            {isTerang
              ? t("Template 3 halaman (Invoice, Specification, Syarat & Ketentuan)", "3-page template (Invoice, Specification, Terms)")
              : t("Template 1 halaman (PARATAXIS)", "1-page template (PARATAXIS)")}
          </small>
        </div>
        <span
          className="cms-invoice-template-pill"
          style={{ backgroundColor: isTerang ? "#0070C0" : "#C8FF2E", color: isTerang ? "#FFFFFF" : "#111111" }}
        >
          {isTerang ? t("Biru #0070C0", "Blue #0070C0") : "Lime #C8FF2E"}
        </span>
      </header>

      <SettingsCard title={t("Penerbit", "Issuer")} icon={moduleIcons.account}
        description={t("Identitas dan alamat penerbit invoice.", "Business information and address.")}>
        <div className="cms-settings-pair">
          <SettingField idPrefix={issuer.id} name="name" label={t("Nama Usaha *", "Business Name *")} error={error}>{props =>
            <input {...props} required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
          }</SettingField>
          <SettingField idPrefix={issuer.id} name="ownerName" label={t("Nama Pemilik", "Owner Name")} error={error}>{props =>
            <input {...props} maxLength={120} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} />
          }</SettingField>
        </div>
        <SettingField idPrefix={issuer.id} name="address" label={t("Alamat", "Address")} error={error}>{props =>
          <textarea {...props} rows={2} maxLength={500} value={address} onChange={(e) => setAddress(e.target.value)} />
        }</SettingField>
        <div className="cms-settings-pair">
          <SettingField idPrefix={issuer.id} name="email" label={t("Email", "Email")} error={error}>{props =>
            <input {...props} type="email" maxLength={160} value={email} onChange={(e) => setEmail(e.target.value)} />
          }</SettingField>
          <SettingField idPrefix={issuer.id} name="contactPhone" label={t("Telepon", "Phone")} error={error}>{props =>
            <input {...props} maxLength={40} value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} />
          }</SettingField>
        </div>
        {!isTerang && (
          <SettingField idPrefix={issuer.id} name="website" label={t("Website", "Website")} error={error}>{props =>
            <input {...props} maxLength={120} value={website} onChange={(e) => setWebsite(e.target.value)} />
          }</SettingField>
        )}
      </SettingsCard>

      <SettingsCard title={t("Pembayaran (1 Rekening)", "Payment (1 Bank Account)")} icon={moduleIcons.invoices}
        description={t("Gunakan satu rekening untuk template ini.", "Use one bank account for this template.")}>
        <div className="cms-settings-pair invoice-payment-pair">
          <SettingField idPrefix={issuer.id} name="bankAccount.bankName" label={t("Nama Bank *", "Bank Name *")} error={error}>{props =>
            <input {...props} required maxLength={60} value={bankName} onChange={(e) => setBankName(e.target.value)} />
          }</SettingField>
          <SettingField idPrefix={issuer.id} name="bankAccount.accountNumber" label={t("Nomor Rekening *", "Account Number *")} error={error}>{props =>
            <input {...props} required maxLength={40} value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} />
          }</SettingField>
          <SettingField idPrefix={issuer.id} name="bankAccount.accountName" label={t("Nama Pemilik Rekening *", "Account Name *")} error={error}>{props =>
            <input {...props} required maxLength={100} value={accountName} onChange={(e) => setAccountName(e.target.value)} />
          }</SettingField>
        </div>
      </SettingsCard>

      <SettingsCard title={t("Kontak Invoice", "Invoice Contact")} icon={moduleIcons.users}
        description={t("Kontak yang tercantum pada invoice.", "Contact details printed on the invoice.")}>
        <div className="cms-settings-pair">
          <SettingField idPrefix={issuer.id} name="contactName" label={t("Nama Kontak", "Contact Name")} error={error}>{props =>
            <input {...props} maxLength={120} value={contactName} onChange={(e) => setContactName(e.target.value)} />
          }</SettingField>
          <SettingField idPrefix={issuer.id} name="contactEmail" label={t("Email Kontak", "Contact Email")} error={error}>{props =>
            <input {...props} type="email" maxLength={160} value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
          }</SettingField>
        </div>
      </SettingsCard>

      <SettingsCard title="Logo" icon={moduleIcons.media}
        description={t("Logo untuk template invoice ini.", "Logo for this invoice template.")}>
        <InvoiceArtwork key={logo} template={issuer.templateKey} slot="logo" media={logo} choose={() => setPicker("logo")} />
      </SettingsCard>
      {picker && (
        <MediaPicker
          folder=""
          title={picker === "logo" ? "Logo" : t("Tanda tangan", "Signature")}
          close={() => setPicker(null)}
          onSelect={media => {
            if (picker === "logo") setLogo(media.id);
            else setSignature(media.id);
          }}
        />
      )}
      <SettingsCard title={t("Tanda Tangan", "Signature")} icon={moduleIcons.media}
        description={isTerang
          ? t("Tanda tangan dan informasi penanda tangan TERANG.", "TERANG signature and signatory details.")
          : t("Tanda tangan dan informasi penanda tangan PARATAXIS.", "PARATAXIS signature and signatory details.")}>
          <InvoiceArtwork key={signature} template={issuer.templateKey} slot="signature" media={signature} choose={() => setPicker("signature")} />
          <div className="cms-settings-pair">
            <SettingField idPrefix={issuer.id} name="signatoryName" label={t("Nama Penanda Tangan", "Signatory Name")} error={error}>{props =>
              <input {...props} maxLength={120} value={signatoryName} onChange={(e) => setSignatoryName(e.target.value)} />
            }</SettingField>
            <SettingField idPrefix={issuer.id} name="signatoryCity" label={t("Kota", "City")} error={error}>{props =>
              <input {...props} maxLength={80} value={signatoryCity} onChange={(e) => setSignatoryCity(e.target.value)} placeholder="Tangerang" />
            }</SettingField>
          </div>
      </SettingsCard>

      <SettingsCard title={t("Penomoran", "Numbering")} icon={moduleIcons.settings}
        description={t("Periksa contoh nomor sebelum menyimpan.", "Check the number preview before saving.")}>
        <div className="cms-settings-pair">
          <SettingField idPrefix={issuer.id} name="numbering.numberPrefix" label={t("Prefiks *", "Prefix *")} error={error}>{props =>
            <input {...props} disabled={!baseline} required maxLength={16} value={numberPrefix} onChange={(e) => setNumberPrefix(e.target.value)} />
          }</SettingField>
          <SettingField idPrefix={issuer.id} name="numbering.nextNumber" label={t("Nomor Berikutnya", "Next Number")} error={error}>{props =>
            <input {...props} disabled={!baseline} type="number" min={1} max={999999999} required value={nextNumber} onChange={(e) => setNextNumber(e.target.value)} />
          }</SettingField>
        </div>
        <small className="cms-field-hint">
          {lookupFailed && <span role="alert">{t("Nomor gagal dimuat. Muat ulang halaman.", "Number unavailable. Reload the page.")}</span>}
          {t("Contoh nomor berikutnya:", "Next number preview:")} <strong>{previewNumber}</strong>
        </small>
      </SettingsCard>

      <Feedback error={error} />

      <div className="invoice-issuer-save">
        <PendingButton type="submit" className="cms-primary" pending={busy} pendingLabel={t("Menyimpan…", "Saving…")}>
          {t("Simpan Pengaturan", "Save Settings")}
        </PendingButton>
      </div>
    </form>
  );
}
