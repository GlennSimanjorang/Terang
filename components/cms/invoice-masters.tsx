"use client";

import Link from "next/link";
import { useEffect, useId, useState, type FormEvent } from "react";
import {
  api,
  CmsError,
  Feedback,
  Modal,
  PendingButton,
  pageDescriptions,
  useConfirm,
  useLanguage,
  useToast,
} from "./core";
import { moduleIcons } from "./icons";
import { MediaField } from "./media";
import { TableSkeleton } from "./skeleton";
import { LoadError, NoResults, WorkspaceState, retryableLoad } from "./workspace-state";
import {
  INVOICE_DEFAULT_ACCENT,
  INVOICE_DEFAULT_FOOTER_HEIGHT,
  INVOICE_DEFAULT_FOOTER_WIDTH,
  INVOICE_DEFAULT_LOGO_HEIGHT,
  INVOICE_DEFAULT_LOGO_WIDTH,
  INVOICE_DEFAULT_PAPER,
} from "@/lib/server/invoice-pdf-model";

export type IssuerDto = {
  id: string;
  name: string;
  tagline: string | null;
  website: string | null;
  contactPhone: string | null;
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
};

export type BankAccountDto = {
  id: string;
  issuerId: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  isDefault: boolean;
  isArchived: boolean;
};

export type CustomerDto = {
  id: string;
  name: string;
  address: string | null;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  taxId: string | null;
  isArchived: boolean;
};

type SequenceDto = { year: number; lastNumber: number; nextNumber: number };

export function InvoiceNavTabs({ active }: { active: "invoices" | "customers" | "issuers" }) {
  const { t } = useLanguage();
  return (
    <nav className="cms-invoice-tabs" aria-label={t("Submenu invoice", "Invoice sections")}>
      <Link href="/cms/invoices" aria-current={active === "invoices" ? "page" : undefined}>
        {t("Daftar Invoice", "Invoices")}
      </Link>
      <Link href="/cms/invoices?tab=customers" aria-current={active === "customers" ? "page" : undefined}>
        {t("Pelanggan", "Customers")}
      </Link>
      <Link href="/cms/invoices?tab=issuers" aria-current={active === "issuers" ? "page" : undefined}>
        {t("Penerbit", "Issuers")}
      </Link>
    </nav>
  );
}

export function InvoiceMasters({ tab }: { tab: "customers" | "issuers" }) {
  const { t } = useLanguage();
  return (
    <div>
      <header className="cms-gallery-page-head cms-invoice-page-head">
        <div>
          <h1>{t("Invoice", "Invoices")}</h1>
          <p>{t(...pageDescriptions.invoices)}</p>
        </div>
      </header>
      <InvoiceNavTabs active={tab} />
      {tab === "customers" ? <CustomerManager /> : <IssuerManager />}
    </div>
  );
}

function CustomerManager() {
  const { t } = useLanguage();
  const notify = useToast();
  const { confirmDestructive, confirmation } = useConfirm();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [items, setItems] = useState<CustomerDto[]>();
  const [totalPages, setTotalPages] = useState(1);
  const [error, setError] = useState<unknown>();
  const [editing, setEditing] = useState<CustomerDto | "new">();

  useEffect(() => {
    const timer = window.setTimeout(() => { setQ(search.trim()); setPage(1); }, 280);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), limit: "20" });
    if (q) params.set("q", q);
    if (includeArchived) params.set("includeArchived", "true");
    void api<CustomerDto[]>(`admin/customers?${params}`, "GET", undefined, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setItems(res.data);
        setTotalPages(Math.max(1, res.meta?.pagination?.totalPages ?? 1));
        setError(undefined);
      })
      .catch((reason) => {
        if (controller.signal.aborted) return;
        setError(reason);
        if (!retryableLoad(reason)) setItems(undefined);
      });
    return () => controller.abort();
  }, [q, includeArchived, page, revision]);

  function toggleArchive(customer: CustomerDto) {
    const run = async () => {
      await api(`admin/customers/${customer.id}`, "PUT", { isArchived: !customer.isArchived });
      notify(customer.isArchived ? t("Pelanggan diaktifkan kembali.", "Customer restored.") : t("Pelanggan diarsipkan.", "Customer archived."));
      setRevision((v) => v + 1);
    };
    if (!customer.isArchived) {
      confirmDestructive({
        title: t("Arsipkan pelanggan?", "Archive customer?"),
        description: t("Pelanggan yang diarsipkan tidak dapat dipilih untuk invoice baru.", "Archived customers cannot be selected for new invoices."),
        label: t("Arsipkan", "Archive"),
        pendingLabel: t("Mengarsipkan…", "Archiving…"),
        record: { name: customer.name },
      }, run);
      return;
    }
    void run().catch((reason) => {
      notify(reason instanceof CmsError ? reason.message : t("Gagal memperbarui pelanggan.", "Failed to update customer."), "error");
    });
  }

  const hasFilter = Boolean(q || includeArchived);

  return (
    <div className="cms-panel">
      <div className="cms-invoice-toolbar">
        <div className="cms-invoice-toolbar-group">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("Cari nama pelanggan…", "Search customer name…")}
            aria-label={t("Cari nama pelanggan", "Search customer name")}
          />
          <label className="cms-invoice-check">
            <input type="checkbox" checked={includeArchived} onChange={(e) => { setIncludeArchived(e.target.checked); setPage(1); }} />
            <span>{t("Tampilkan arsip", "Show archived")}</span>
          </label>
        </div>
        <button type="button" className="cms-primary" onClick={() => setEditing("new")}>
          {t("Tambah Pelanggan", "Add Customer")}
        </button>
      </div>

      <div className="cms-sr" aria-live="polite">
        {items ? t(`${items.length} pelanggan ditampilkan.`, `${items.length} customers shown.`) : ""}
      </div>

      {error && !items ? (
        <LoadError error={error} retry={() => setRevision((v) => v + 1)} />
      ) : !items ? (
        <TableSkeleton columns={6} rows={5} />
      ) : items.length === 0 ? (
        hasFilter ? (
          <NoResults clear={() => { setSearch(""); setIncludeArchived(false); }} />
        ) : (
          <WorkspaceState
            kind="empty"
            icon={moduleIcons.clients}
            title={t("Belum ada pelanggan.", "No customers yet.")}
            description={t("Tambahkan pelanggan untuk mulai membuat invoice.", "Add a customer to start creating invoices.")}
            action={{ label: t("Tambah Pelanggan", "Add Customer"), run: () => setEditing("new"), primary: true }}
          />
        )
      ) : (
        <div className="cms-table">
          <table>
            <thead>
              <tr>
                <th>{t("Nama", "Name")}</th>
                <th>{t("Kontak", "Contact")}</th>
                <th>{t("Email", "Email")}</th>
                <th>{t("Telepon", "Phone")}</th>
                <th>{t("Status", "Status")}</th>
                <th>{t("Aksi", "Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.name}</strong>{c.taxId ? <div><small>NPWP: {c.taxId}</small></div> : null}</td>
                  <td>{c.contactName || "—"}</td>
                  <td>{c.email || "—"}</td>
                  <td>{c.phone || "—"}</td>
                  <td>{c.isArchived ? t("Arsip", "Archived") : t("Aktif", "Active")}</td>
                  <td>
                    <div className="cms-row-actions">
                      <button type="button" className="cms-button" onClick={() => setEditing(c)}>{t("Ubah", "Edit")}</button>
                      <button type="button" className="cms-button" onClick={() => void toggleArchive(c)}>
                        {c.isArchived ? t("Aktifkan", "Restore") : t("Arsipkan", "Archive")}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="cms-invoice-pagination">
          <button type="button" className="cms-button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>{t("Sebelumnya", "Previous")}</button>
          <span>{page} / {totalPages}</span>
          <button type="button" className="cms-button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>{t("Berikutnya", "Next")}</button>
        </div>
      )}

      {editing && (
        <CustomerDialog
          customer={editing === "new" ? undefined : editing}
          close={() => setEditing(undefined)}
          onSaved={() => { setEditing(undefined); setRevision((v) => v + 1); }}
        />
      )}
      {confirmation}
    </div>
  );
}

export function CustomerDialog({
  customer,
  initialName,
  close,
  onSaved,
}: {
  customer?: CustomerDto;
  initialName?: string;
  close: () => void;
  onSaved: (saved?: CustomerDto) => void;
}) {
  const { t } = useLanguage();
  const notify = useToast();
  const [name, setName] = useState(customer?.name ?? initialName ?? "");
  const [address, setAddress] = useState(customer?.address ?? "");
  const [contactName, setContactName] = useState(customer?.contactName ?? "");
  const [email, setEmail] = useState(customer?.email ?? "");
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [taxId, setTaxId] = useState(customer?.taxId ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const payload = {
        name: name.trim(),
        address: address.trim() || null,
        contactName: contactName.trim() || null,
        email: email.trim() || null,
        phone: phone.trim() || null,
        taxId: taxId.trim() || null,
      };
      let saved: CustomerDto;
      if (customer) {
        const res = await api<CustomerDto>(`admin/customers/${customer.id}`, "PUT", payload);
        saved = res.data;
        notify(t("Pelanggan diperbarui.", "Customer updated."));
      } else {
        const res = await api<CustomerDto>("admin/customers", "POST", payload);
        saved = res.data;
        notify(t("Pelanggan ditambahkan.", "Customer created."));
      }
      onSaved(saved);
    } catch (reason) {
      setError(reason);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={customer ? t("Ubah Pelanggan", "Edit Customer") : t("Tambah Pelanggan", "Add Customer")} close={close}>
      {() => (
        <form onSubmit={submit} className="cms-dialog-form">
          <label className="cms-field">
            <span>{t("Nama Pelanggan *", "Customer Name *")}</span>
            <input required maxLength={160} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="cms-field">
            <span>{t("Alamat", "Address")}</span>
            <textarea rows={2} maxLength={500} value={address} onChange={(e) => setAddress(e.target.value)} />
          </label>
          <label className="cms-field">
            <span>{t("Nama Kontak", "Contact Name")}</span>
            <input maxLength={100} value={contactName} onChange={(e) => setContactName(e.target.value)} />
          </label>
          <label className="cms-field">
            <span>{t("Email", "Email")}</span>
            <input type="email" maxLength={160} value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="cms-field">
            <span>{t("Telepon", "Phone")}</span>
            <input maxLength={30} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <label className="cms-field">
            <span>{t("NPWP / Tax ID", "Tax ID")}</span>
            <input maxLength={40} value={taxId} onChange={(e) => setTaxId(e.target.value)} />
          </label>
          <Feedback error={error} />
          <div className="cms-dialog-actions">
            <button type="button" className="cms-button" onClick={close} disabled={busy}>{t("Batal", "Cancel")}</button>
            <PendingButton type="submit" className="cms-primary" pending={busy} pendingLabel={t("Menyimpan…", "Saving…")}>
              {t("Simpan", "Save")}
            </PendingButton>
          </div>
        </form>
      )}
    </Modal>
  );
}

function IssuerManager() {
  const { t } = useLanguage();
  const notify = useToast();
  const { confirmDestructive, confirmation } = useConfirm();
  const [includeArchived, setIncludeArchived] = useState(false);
  const [revision, setRevision] = useState(0);
  const [items, setItems] = useState<IssuerDto[]>();
  const [error, setError] = useState<unknown>();
  const [editing, setEditing] = useState<IssuerDto | "new">();
  const [banksFor, setBanksFor] = useState<IssuerDto>();
  const [seqFor, setSeqFor] = useState<IssuerDto>();

  useEffect(() => {
    const controller = new AbortController();
    const params = includeArchived ? "?includeArchived=true" : "";
    void api<IssuerDto[]>(`admin/issuers${params}`, "GET", undefined, controller.signal)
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
  }, [includeArchived, revision]);

  function toggleArchive(issuer: IssuerDto) {
    const run = async () => {
      await api(`admin/issuers/${issuer.id}`, "PUT", { isArchived: !issuer.isArchived });
      notify(issuer.isArchived ? t("Penerbit diaktifkan kembali.", "Issuer restored.") : t("Penerbit diarsipkan.", "Issuer archived."));
      setRevision((v) => v + 1);
    };
    if (!issuer.isArchived) {
      confirmDestructive({
        title: t("Arsipkan penerbit?", "Archive issuer?"),
        description: t("Penerbit yang diarsipkan tidak dapat dipakai untuk invoice baru.", "Archived issuers cannot be used for new invoices."),
        label: t("Arsipkan", "Archive"),
        pendingLabel: t("Mengarsipkan…", "Archiving…"),
        record: { name: issuer.name },
      }, run);
      return;
    }
    void run().catch((reason) => {
      notify(reason instanceof CmsError ? reason.message : t("Gagal memperbarui penerbit.", "Failed to update issuer."), "error");
    });
  }

  return (
    <div className="cms-panel">
      <div className="cms-invoice-toolbar">
        <label className="cms-invoice-check">
          <input type="checkbox" checked={includeArchived} onChange={(e) => setIncludeArchived(e.target.checked)} />
          <span>{t("Tampilkan arsip", "Show archived")}</span>
        </label>
        <button type="button" className="cms-primary" onClick={() => setEditing("new")}>
          {t("Tambah Penerbit", "Add Issuer")}
        </button>
      </div>

      <div className="cms-sr" aria-live="polite">
        {items ? t(`${items.length} penerbit ditampilkan.`, `${items.length} issuers shown.`) : ""}
      </div>

      {error && !items ? (
        <LoadError error={error} retry={() => setRevision((v) => v + 1)} />
      ) : !items ? (
        <TableSkeleton columns={6} rows={4} />
      ) : items.length === 0 ? (
        includeArchived ? (
          <NoResults clear={() => setIncludeArchived(false)} />
        ) : (
          <WorkspaceState
            kind="empty"
            icon={moduleIcons.invoices}
            title={t("Belum ada penerbit.", "No issuers yet.")}
            description={t("Tambahkan penerbit untuk mengatur identitas, warna, dan penomoran invoice.", "Add an issuer to configure branding, colors, and invoice numbering.")}
            action={{ label: t("Tambah Penerbit", "Add Issuer"), run: () => setEditing("new"), primary: true }}
          />
        )
      ) : (
        <div className="cms-table">
          <table>
            <thead>
              <tr>
                <th>{t("Penerbit", "Issuer")}</th>
                <th>{t("Kode / Prefiks", "Code / Prefix")}</th>
                <th>{t("Termin", "Terms")}</th>
                <th>{t("Warna", "Colors")}</th>
                <th>{t("Status", "Status")}</th>
                <th>{t("Aksi", "Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((iss) => (
                <tr key={iss.id}>
                  <td>
                    <strong>{iss.name}</strong>
                    {iss.tagline ? <div><small>{iss.tagline}</small></div> : null}
                  </td>
                  <td><code>{iss.docCode}</code> / <code>{iss.numberPrefix}</code></td>
                  <td>{iss.defaultTermsDays} {t("hari", "days")}</td>
                  <td>
                    <span className="cms-invoice-swatch-group">
                      <span title={iss.accentColor} className="cms-invoice-swatch" style={{ background: iss.accentColor }} />
                      <span title={iss.paperColor} className="cms-invoice-swatch" style={{ background: iss.paperColor }} />
                    </span>
                  </td>
                  <td>{iss.isArchived ? t("Arsip", "Archived") : t("Aktif", "Active")}</td>
                  <td>
                    <div className="cms-row-actions">
                      <button type="button" className="cms-button" onClick={() => setEditing(iss)}>{t("Ubah", "Edit")}</button>
                      <button type="button" className="cms-button" onClick={() => setBanksFor(iss)}>{t("Rekening", "Bank Accounts")}</button>
                      <button type="button" className="cms-button" onClick={() => setSeqFor(iss)}>{t("Nomor Invoice", "Numbering")}</button>
                      <button type="button" className="cms-button" onClick={() => void toggleArchive(iss)}>
                        {iss.isArchived ? t("Aktifkan", "Restore") : t("Arsipkan", "Archive")}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <IssuerDialog
          issuer={editing === "new" ? undefined : editing}
          close={() => setEditing(undefined)}
          onSaved={() => { setEditing(undefined); setRevision((v) => v + 1); }}
        />
      )}
      {banksFor && <BankAccountsDialog issuer={banksFor} close={() => setBanksFor(undefined)} />}
      {seqFor && <SequenceDialog issuer={seqFor} close={() => setSeqFor(undefined)} />}
      {confirmation}
    </div>
  );
}

function IssuerDialog({ issuer, close, onSaved }: { issuer?: IssuerDto; close: () => void; onSaved: () => void }) {
  const { t } = useLanguage();
  const notify = useToast();
  const [name, setName] = useState(issuer?.name ?? "");
  const [tagline, setTagline] = useState(issuer?.tagline ?? "");
  const [website, setWebsite] = useState(issuer?.website ?? "");
  const [contactPhone, setContactPhone] = useState(issuer?.contactPhone ?? "");
  const [docCode, setDocCode] = useState(issuer?.docCode ?? "");
  const [numberPrefix, setNumberPrefix] = useState(issuer?.numberPrefix ?? "INV");
  const [defaultTermsDays, setDefaultTermsDays] = useState(String(issuer?.defaultTermsDays ?? 7));
  const [accentColor, setAccentColor] = useState(issuer?.accentColor ?? INVOICE_DEFAULT_ACCENT);
  const [paperColor, setPaperColor] = useState(issuer?.paperColor ?? INVOICE_DEFAULT_PAPER);
  const [logoMediaId, setLogoMediaId] = useState<string | null>(issuer?.logoMediaId ?? null);
  const [logoWidth, setLogoWidth] = useState(String(issuer?.logoWidth ?? INVOICE_DEFAULT_LOGO_WIDTH));
  const [logoHeight, setLogoHeight] = useState(String(issuer?.logoHeight ?? INVOICE_DEFAULT_LOGO_HEIGHT));
  const [signatureMediaId, setSignatureMediaId] = useState<string | null>(issuer?.signatureMediaId ?? null);
  const [footerMediaId, setFooterMediaId] = useState<string | null>(issuer?.footerMediaId ?? null);
  const [footerWidth, setFooterWidth] = useState(String(issuer?.footerWidth ?? INVOICE_DEFAULT_FOOTER_WIDTH));
  const [footerHeight, setFooterHeight] = useState(String(issuer?.footerHeight ?? INVOICE_DEFAULT_FOOTER_HEIGHT));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [colorErrors, setColorErrors] = useState<{ accentColor?: string; paperColor?: string }>({});
  const colorId = useId();
  const hexPattern = /^#[0-9A-Fa-f]{6}$/;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const nextColorErrors: { accentColor?: string; paperColor?: string } = {};
    if (!hexPattern.test(accentColor.trim())) {
      nextColorErrors.accentColor = t("Gunakan format hex #RRGGBB.", "Use hex format #RRGGBB.");
    }
    if (!hexPattern.test(paperColor.trim())) {
      nextColorErrors.paperColor = t("Gunakan format hex #RRGGBB.", "Use hex format #RRGGBB.");
    }
    if (nextColorErrors.accentColor || nextColorErrors.paperColor) {
      setColorErrors(nextColorErrors);
      const firstId = nextColorErrors.accentColor ? `${colorId}-accent` : `${colorId}-paper`;
      document.getElementById(firstId)?.focus();
      return;
    }
    setColorErrors({});
    setBusy(true);
    setError(undefined);
    try {
      const payload = {
        name: name.trim(),
        tagline: tagline.trim() || null,
        website: website.trim() || null,
        contactPhone: contactPhone.trim() || null,
        docCode: docCode.trim().toUpperCase(),
        numberPrefix: numberPrefix.trim().toUpperCase() || "INV",
        defaultTermsDays: Number(defaultTermsDays),
        accentColor: accentColor.trim(),
        paperColor: paperColor.trim(),
        logoMediaId,
        logoWidth: Number(logoWidth),
        logoHeight: Number(logoHeight),
        signatureMediaId,
        footerMediaId,
        footerWidth: Number(footerWidth),
        footerHeight: Number(footerHeight),
      };
      if (issuer) {
        await api(`admin/issuers/${issuer.id}`, "PUT", payload);
        notify(t("Penerbit diperbarui.", "Issuer updated."));
      } else {
        await api("admin/issuers", "POST", payload);
        notify(t("Penerbit ditambahkan.", "Issuer created."));
      }
      onSaved();
    } catch (reason) {
      setError(reason);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={issuer ? t("Ubah Penerbit", "Edit Issuer") : t("Tambah Penerbit", "Add Issuer")} close={close}>
      {() => (
        <form onSubmit={submit} className="cms-dialog-form">
          <label className="cms-field">
            <span>{t("Nama Penerbit *", "Issuer Name *")}</span>
            <input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="cms-dialog-grid-3">
            <label className="cms-field">
              <span>{t("Kode Dokumen *", "Doc Code *")}</span>
              <input required maxLength={10} value={docCode} onChange={(e) => setDocCode(e.target.value.toUpperCase())} placeholder="PRT" />
            </label>
            <label className="cms-field">
              <span>{t("Prefiks Nomor", "Number Prefix")}</span>
              <input required maxLength={10} value={numberPrefix} onChange={(e) => setNumberPrefix(e.target.value.toUpperCase())} placeholder="INV" />
            </label>
            <label className="cms-field">
              <span>{t("Termin (Hari)", "Terms (Days)")}</span>
              <input type="number" min={0} max={365} required value={defaultTermsDays} onChange={(e) => setDefaultTermsDays(e.target.value)} />
            </label>
          </div>
          <label className="cms-field">
            <span>{t("Tagline", "Tagline")}</span>
            <input maxLength={160} value={tagline} onChange={(e) => setTagline(e.target.value)} />
          </label>
          <div className="cms-dialog-grid-2">
            <label className="cms-field">
              <span>{t("Website", "Website")}</span>
              <input maxLength={120} value={website} onChange={(e) => setWebsite(e.target.value)} />
            </label>
            <label className="cms-field">
              <span>{t("Telepon Kontak", "Contact Phone")}</span>
              <input maxLength={30} value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} />
            </label>
          </div>
          <div className="cms-dialog-grid-2">
            <div className="cms-field">
              <label htmlFor={`${colorId}-accent`}><span>{t("Warna Aksen", "Accent Color")}</span></label>
              <div className="cms-invoice-color-row">
                <input
                  type="color"
                  aria-label={t("Pilih warna aksen", "Pick accent color")}
                  value={hexPattern.test(accentColor.trim()) ? accentColor.trim() : INVOICE_DEFAULT_ACCENT}
                  onChange={(e) => {
                    setAccentColor(e.target.value.toUpperCase());
                    setColorErrors((prev) => ({ ...prev, accentColor: undefined }));
                  }}
                />
                <input
                  id={`${colorId}-accent`}
                  type="text"
                  maxLength={7}
                  value={accentColor}
                  aria-invalid={colorErrors.accentColor ? true : undefined}
                  aria-describedby={colorErrors.accentColor ? `${colorId}-accent-err` : undefined}
                  onChange={(e) => {
                    setAccentColor(e.target.value);
                    if (hexPattern.test(e.target.value.trim())) {
                      setColorErrors((prev) => ({ ...prev, accentColor: undefined }));
                    }
                  }}
                  placeholder={INVOICE_DEFAULT_ACCENT}
                />
              </div>
              {colorErrors.accentColor && (
                <small role="alert" id={`${colorId}-accent-err`} className="cms-field-issue">{colorErrors.accentColor}</small>
              )}
            </div>
            <div className="cms-field">
              <label htmlFor={`${colorId}-paper`}><span>{t("Warna Kertas", "Paper Color")}</span></label>
              <div className="cms-invoice-color-row">
                <input
                  type="color"
                  aria-label={t("Pilih warna kertas", "Pick paper color")}
                  value={hexPattern.test(paperColor.trim()) ? paperColor.trim() : INVOICE_DEFAULT_PAPER}
                  onChange={(e) => {
                    setPaperColor(e.target.value.toUpperCase());
                    setColorErrors((prev) => ({ ...prev, paperColor: undefined }));
                  }}
                />
                <input
                  id={`${colorId}-paper`}
                  type="text"
                  maxLength={7}
                  value={paperColor}
                  aria-invalid={colorErrors.paperColor ? true : undefined}
                  aria-describedby={colorErrors.paperColor ? `${colorId}-paper-err` : undefined}
                  onChange={(e) => {
                    setPaperColor(e.target.value);
                    if (hexPattern.test(e.target.value.trim())) {
                      setColorErrors((prev) => ({ ...prev, paperColor: undefined }));
                    }
                  }}
                  placeholder={INVOICE_DEFAULT_PAPER}
                />
              </div>
              {colorErrors.paperColor && (
                <small role="alert" id={`${colorId}-paper-err`} className="cms-field-issue">{colorErrors.paperColor}</small>
              )}
            </div>
          </div>
          <MediaField label={t("Logo Penerbit (PNG/JPEG)", "Issuer Logo (PNG/JPEG)")} folder="invoices" value={logoMediaId ?? undefined} change={(media) => setLogoMediaId(media?.id ?? null)} />
          <div className="cms-dialog-grid-2">
            <label className="cms-field">
              <span>{t("Lebar Maks. Logo (pt)", "Max Logo Width (pt)")}</span>
              <input
                type="number"
                min={40}
                max={340}
                required
                value={logoWidth}
                onChange={(e) => setLogoWidth(e.target.value)}
              />
            </label>
            <label className="cms-field">
              <span>{t("Tinggi Maks. Logo (pt)", "Max Logo Height (pt)")}</span>
              <input
                type="number"
                min={16}
                max={120}
                required
                value={logoHeight}
                onChange={(e) => setLogoHeight(e.target.value)}
              />
            </label>
          </div>
          <small className="cms-field-hint">
            {t(
              "Logo diperkecil proporsional agar muat di dalam batas lebar dan tinggi ini (berlaku di pratinjau dan PDF).",
              "The logo is scaled proportionally to fit inside these width and height limits (applies to preview and PDF).",
            )}
          </small>
          <MediaField label={t("Tanda Tangan (PNG/JPEG)", "Signature (PNG/JPEG)")} folder="invoices" value={signatureMediaId ?? undefined} change={(media) => setSignatureMediaId(media?.id ?? null)} />
          <MediaField label={t("Gambar Footer (PNG/JPEG)", "Footer Image (PNG/JPEG)")} folder="invoices" value={footerMediaId ?? undefined} change={(media) => setFooterMediaId(media?.id ?? null)} />
          <div className="cms-dialog-grid-2">
            <label className="cms-field">
              <span>{t("Lebar Maks. Footer (pt)", "Max Footer Width (pt)")}</span>
              <input
                type="number"
                min={40}
                max={340}
                required
                value={footerWidth}
                onChange={(e) => setFooterWidth(e.target.value)}
              />
            </label>
            <label className="cms-field">
              <span>{t("Tinggi Maks. Footer (pt)", "Max Footer Height (pt)")}</span>
              <input
                type="number"
                min={16}
                max={80}
                required
                value={footerHeight}
                onChange={(e) => setFooterHeight(e.target.value)}
              />
            </label>
          </div>
          <small className="cms-field-hint">
            {t(
              "Gambar footer diperkecil proporsional agar muat di dalam batas lebar dan tinggi ini (berlaku di pratinjau dan PDF).",
              "The footer image is scaled proportionally to fit inside these width and height limits (applies to preview and PDF).",
            )}
          </small>
          <Feedback error={error} />
          <div className="cms-dialog-actions">
            <button type="button" className="cms-button" onClick={close} disabled={busy}>{t("Batal", "Cancel")}</button>
            <PendingButton type="submit" className="cms-primary" pending={busy} pendingLabel={t("Menyimpan…", "Saving…")}>
              {t("Simpan", "Save")}
            </PendingButton>
          </div>
        </form>
      )}
    </Modal>
  );
}

function BankAccountsDialog({ issuer, close }: { issuer: IssuerDto; close: () => void }) {
  const { t } = useLanguage();
  const notify = useToast();
  const [accounts, setAccounts] = useState<BankAccountDto[]>();
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState<unknown>();
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [isDefault, setIsDefault] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void api<BankAccountDto[]>(`admin/bank-accounts?issuerId=${encodeURIComponent(issuer.id)}&includeArchived=true`, "GET", undefined, controller.signal)
      .then((res) => { if (!controller.signal.aborted) { setAccounts(res.data); setError(undefined); } })
      .catch((reason) => { if (!controller.signal.aborted) setError(reason); });
    return () => controller.abort();
  }, [issuer.id, revision]);

  async function addAccount(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await api("admin/bank-accounts", "POST", {
        issuerId: issuer.id,
        bankName: bankName.trim(),
        accountNumber: accountNumber.trim(),
        accountName: accountName.trim(),
        isDefault,
      });
      setBankName("");
      setAccountNumber("");
      setAccountName("");
      notify(t("Rekening bank ditambahkan.", "Bank account added."));
      setRevision((v) => v + 1);
    } catch (reason) {
      setError(reason);
    } finally {
      setBusy(false);
    }
  }

  async function setDefaultAccount(id: string) {
    try {
      await api(`admin/bank-accounts/${id}`, "PUT", { isDefault: true });
      notify(t("Rekening default diperbarui.", "Default bank account updated."));
      setRevision((v) => v + 1);
    } catch (reason) {
      setError(reason);
    }
  }

  async function toggleArchive(account: BankAccountDto) {
    try {
      await api(`admin/bank-accounts/${account.id}`, "PUT", { isArchived: !account.isArchived });
      setRevision((v) => v + 1);
    } catch (reason) {
      setError(reason);
    }
  }

  return (
    <Modal title={`${t("Rekening Bank", "Bank Accounts")} — ${issuer.name}`} close={close}>
      {() => (
        <div className="cms-dialog-form">
          {accounts ? (
            accounts.length === 0 ? <p>{t("Belum ada rekening.", "No bank accounts yet.")}</p> : (
              <div className="cms-table">
                <table>
                  <thead>
                    <tr>
                      <th>{t("Bank", "Bank")}</th>
                      <th>{t("Nomor", "Number")}</th>
                      <th>{t("Atas Nama", "Account Name")}</th>
                      <th>{t("Aksi", "Actions")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accounts.map((acc) => (
                      <tr key={acc.id}>
                        <td>{acc.bankName} {acc.isDefault ? <small>({t("Default", "Default")})</small> : null} {acc.isArchived ? <small>[{t("Arsip", "Archived")}]</small> : null}</td>
                        <td><code>{acc.accountNumber}</code></td>
                        <td>{acc.accountName}</td>
                        <td>
                          <div className="cms-row-actions">
                            {!acc.isDefault && !acc.isArchived && (
                              <button type="button" className="cms-button" onClick={() => void setDefaultAccount(acc.id)}>{t("Jadikan Default", "Set Default")}</button>
                            )}
                            <button type="button" className="cms-button" onClick={() => void toggleArchive(acc)}>
                              {acc.isArchived ? t("Aktifkan", "Restore") : t("Arsipkan", "Archive")}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : <TableSkeleton columns={4} rows={3} />}

          <form onSubmit={addAccount} className="cms-dialog-form-section">
            <strong>{t("Tambah Rekening Baru", "Add New Bank Account")}</strong>
            <label className="cms-field">
              <span>{t("Nama Bank *", "Bank Name *")}</span>
              <input required maxLength={60} value={bankName} onChange={(e) => setBankName(e.target.value)} />
            </label>
            <label className="cms-field">
              <span>{t("Nomor Rekening *", "Account Number *")}</span>
              <input required maxLength={40} value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} />
            </label>
            <label className="cms-field">
              <span>{t("Nama Pemilik *", "Account Holder *")}</span>
              <input required maxLength={100} value={accountName} onChange={(e) => setAccountName(e.target.value)} />
            </label>
            <label className="cms-invoice-check">
              <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />
              <span>{t("Jadikan rekening default", "Set as default account")}</span>
            </label>
            <Feedback error={error} />
            <div className="cms-dialog-actions">
              <button type="button" className="cms-button" onClick={close}>{t("Tutup", "Close")}</button>
              <PendingButton type="submit" className="cms-primary" pending={busy} pendingLabel={t("Menyimpan…", "Saving…")}>
                {t("Tambah Rekening", "Add Account")}
              </PendingButton>
            </div>
          </form>
        </div>
      )}
    </Modal>
  );
}

function SequenceDialog({ issuer, close }: { issuer: IssuerDto; close: () => void }) {
  const { t } = useLanguage();
  const notify = useToast();
  const [sequences, setSequences] = useState<SequenceDto[]>();
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [nextNumber, setNextNumber] = useState("1");
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();

  useEffect(() => {
    const controller = new AbortController();
    void api<SequenceDto[]>(`admin/issuers/${issuer.id}/sequence`, "GET", undefined, controller.signal)
      .then((res) => { if (!controller.signal.aborted) { setSequences(res.data); setError(undefined); } })
      .catch((reason) => { if (!controller.signal.aborted) setError(reason); });
    return () => controller.abort();
  }, [issuer.id, revision]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await api(`admin/issuers/${issuer.id}/sequence`, "PUT", {
        year: Number(year),
        nextNumber: Number(nextNumber),
      });
      notify(t("Nomor urut diperbarui.", "Sequence updated."));
      setRevision((v) => v + 1);
    } catch (reason) {
      setError(reason);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={`${t("Nomor Invoice", "Invoice Numbering")} — ${issuer.name}`} close={close}>
      {() => (
        <div className="cms-dialog-form">
          {sequences ? (
            sequences.length === 0 ? <p>{t("Belum ada counter tahunan.", "No yearly counters yet.")}</p> : (
              <div className="cms-table">
                <table>
                  <thead>
                    <tr>
                      <th>{t("Tahun", "Year")}</th>
                      <th>{t("Terakhir Dipakai", "Last Used")}</th>
                      <th>{t("Nomor Berikutnya", "Next Number")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sequences.map((s) => (
                      <tr key={s.year}>
                        <td>{s.year}</td>
                        <td>{s.lastNumber}</td>
                        <td><code>{`${issuer.numberPrefix}/${s.year}/${String(s.nextNumber).padStart(4, "0")}`}</code></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : <TableSkeleton columns={3} rows={3} />}

          <form onSubmit={save} className="cms-dialog-form-section">
            <strong>{t("Atur Nomor Berikutnya", "Set Next Number")}</strong>
            <div className="cms-dialog-grid-2">
              <label className="cms-field">
                <span>{t("Tahun *", "Year *")}</span>
                <input type="number" min={2000} max={2100} required value={year} onChange={(e) => setYear(e.target.value)} />
              </label>
              <label className="cms-field">
                <span>{t("Nomor Berikutnya *", "Next Number *")}</span>
                <input type="number" min={1} required value={nextNumber} onChange={(e) => setNextNumber(e.target.value)} />
              </label>
            </div>
            <Feedback error={error} />
            <div className="cms-dialog-actions">
              <button type="button" className="cms-button" onClick={close}>{t("Tutup", "Close")}</button>
              <PendingButton type="submit" className="cms-primary" pending={busy} pendingLabel={t("Menyimpan…", "Saving…")}>
                {t("Simpan Counter", "Save Counter")}
              </PendingButton>
            </div>
          </form>
        </div>
      )}
    </Modal>
  );
}
