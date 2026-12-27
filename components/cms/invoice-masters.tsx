"use client";
import { MediaPicker } from "./media";

import Link from "next/link";
import { formatInvoiceNumber } from "@/lib/server/invoice-math";
import { displayInvoiceNumber } from "@/lib/server/invoice-pdf-model";
import { useEffect, useState, type FormEvent } from "react";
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

      <div className="cms-invoice-settings-note">
        {t(
          "Logo dapat dipilih untuk kedua template. Tanda tangan hanya tersedia untuk TERANG.",
          "Choose a logo for either template and a signature for TERANG.",
        )}
      </div>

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
          {items.map((issuer) => (
            <TemplateSettingsCard
              key={issuer.id}
              issuer={issuer}
              onSaved={() => setRevision((v) => v + 1)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function TemplateSettingsCard({ issuer, onSaved }: { issuer: IssuerDto; onSaved: () => void }) {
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
        ...(isTerang && { signatureMediaId: signature, signatoryName: signatoryName.trim() || null, signatoryCity: signatoryCity.trim() || null }),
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
    <form onSubmit={submit} className="cms-panel cms-invoice-settings-card">
      <div className="cms-invoice-settings-card-head">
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
          {isTerang ? "Biru #0070C0" : "Lime #C8FF2E"}
        </span>
      </div>

      <fieldset className="cms-invoice-fieldset">
        <legend>{t("Penerbit", "Issuer")}</legend>
        <div className="cms-dialog-grid-2">
          <label className="cms-field">
            <span>{t("Nama Usaha *", "Business Name *")}</span>
            <input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="cms-field">
            <span>{t("Nama Pemilik", "Owner Name")}</span>
            <input maxLength={120} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} />
          </label>
        </div>
        <label className="cms-field">
          <span>{t("Alamat", "Address")}</span>
          <textarea rows={2} maxLength={500} value={address} onChange={(e) => setAddress(e.target.value)} />
        </label>
        <div className="cms-dialog-grid-2">
          <label className="cms-field">
            <span>{t("Email", "Email")}</span>
            <input type="email" maxLength={160} value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="cms-field">
            <span>{t("Telepon", "Phone")}</span>
            <input maxLength={40} value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} />
          </label>
        </div>
        {!isTerang && (
          <div className="cms-dialog-grid-2">
            <label className="cms-field">
              <span>{t("Website", "Website")}</span>
              <input maxLength={120} value={website} onChange={(e) => setWebsite(e.target.value)} />
            </label>
          </div>
        )}
      </fieldset>

      <fieldset className="cms-invoice-fieldset">
        <legend>{t("Pembayaran (1 Rekening)", "Payment (1 Bank Account)")}</legend>
        <div className="cms-dialog-grid-3">
          <label className="cms-field">
            <span>{t("Nama Bank *", "Bank Name *")}</span>
            <input required maxLength={60} value={bankName} onChange={(e) => setBankName(e.target.value)} />
          </label>
          <label className="cms-field">
            <span>{t("Nomor Rekening *", "Account Number *")}</span>
            <input required maxLength={40} value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} />
          </label>
          <label className="cms-field">
            <span>{t("Nama Pemilik Rekening *", "Account Name *")}</span>
            <input required maxLength={100} value={accountName} onChange={(e) => setAccountName(e.target.value)} />
          </label>
        </div>
      </fieldset>

      <fieldset className="cms-invoice-fieldset">
        <legend>{t("Kontak Invoice", "Invoice Contact")}</legend>
        <div className="cms-dialog-grid-2">
          <label className="cms-field">
            <span>{t("Nama Kontak", "Contact Name")}</span>
            <input maxLength={120} value={contactName} onChange={(e) => setContactName(e.target.value)} />
          </label>
          <label className="cms-field">
            <span>{t("Email Kontak", "Contact Email")}</span>
            <input type="email" maxLength={160} value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
          </label>
        </div>
      </fieldset>

      <button type="button" onClick={() => setPicker("logo")}>{logo ? t("Ganti logo", "Change logo") : t("Pilih logo", "Choose logo")}</button>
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
      {isTerang && <fieldset className="cms-invoice-fieldset">
        <legend>{t("Tanda Tangan", "Signature")}</legend>
        <button type="button" onClick={() => setPicker("signature")}>{signature ? t("Ganti tanda tangan", "Change signature") : t("Pilih tanda tangan", "Choose signature")}</button>
        <div className="cms-dialog-grid-2">
          <label className="cms-field">
            <span>{t("Nama Penanda Tangan", "Signatory Name")}</span>
            <input maxLength={120} value={signatoryName} onChange={(e) => setSignatoryName(e.target.value)} />
          </label>
          <label className="cms-field">
            <span>{t("Kota", "City")}</span>
            <input maxLength={80} value={signatoryCity} onChange={(e) => setSignatoryCity(e.target.value)} placeholder="Tangerang" />
          </label>
        </div>
      </fieldset>}

      <fieldset className="cms-invoice-fieldset">
        <legend>{t("Penomoran", "Numbering")}</legend>
        <div className="cms-dialog-grid-3">
          <label className="cms-field">
            <span>{t("Prefiks *", "Prefix *")}</span>
            <input disabled={!baseline} required maxLength={16} value={numberPrefix} onChange={(e) => setNumberPrefix(e.target.value)} />
          </label>
          <label className="cms-field">
            <span>{t("Nomor Berikutnya", "Next Number")}</span>
            <input disabled={!baseline} type="number" min={1} max={999999999} required value={nextNumber} onChange={(e) => setNextNumber(e.target.value)} />
          </label>
        </div>
        <small className="cms-field-hint">
          {lookupFailed && <span role="alert">{t("Nomor gagal dimuat. Muat ulang halaman.", "Number unavailable. Reload the page.")}</span>}
          {t("Contoh nomor berikutnya:", "Next number preview:")} <strong>{previewNumber}</strong>
        </small>
      </fieldset>

      <Feedback error={error} />

      <div className="cms-invoice-form-actions">
        <PendingButton type="submit" className="cms-primary" pending={busy} pendingLabel={t("Menyimpan…", "Saving…")}>
          {t("Simpan Pengaturan", "Save Settings")}
        </PendingButton>
      </div>
    </form>
  );
}
