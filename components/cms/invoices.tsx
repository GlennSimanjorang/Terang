"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  api,
  CmsError,
  Feedback,
  PendingButton,
  pageDescriptions,
  useConfirm,
  useLanguage,
  useToast,
} from "./core";
import { Icon, moduleIcons } from "./icons";
import { InvoiceForm, type InvoiceDto, type InvoiceSummaryDto } from "./invoice-form";
import { InvoiceNavTabs } from "./invoice-masters";
import { InvoicePreview } from "./invoice-preview";
import { displayInvoiceNumber } from "@/lib/server/invoice-pdf-model";
import { TableSkeleton } from "./skeleton";
import { LoadError, NoResults, WorkspaceState, retryableLoad } from "./workspace-state";
import { eventDate } from "@/lib/server/invoice-pdf-model";
import { formatDateIdLong, formatRupiah } from "@/lib/server/invoice-format";

const backIcon = "M19 12H5m6-6-6 6 6 6";
const addIcon = "M12 5v14M5 12h14";

const WIDE_LAYOUT_QUERY = "(min-width: 1200px)";
const subscribeWideLayout = (callback: () => void) => {
  const query = window.matchMedia(WIDE_LAYOUT_QUERY);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
};
const getWideLayout = () => window.matchMedia(WIDE_LAYOUT_QUERY).matches;
const getWideLayoutServer = () => true;

export function InvoiceList({ create, id, startEditing = false }: { create: boolean; id?: string; startEditing?: boolean }) {
  const { t } = useLanguage();
  const router = useRouter();

  return (
    <div>
      <header className="cms-gallery-page-head cms-asset-page-head cms-invoice-page-head">
        <div>
          <h1>{t("Invoice", "Invoices")}</h1>
          <p>{t(...pageDescriptions.invoices)}</p>
        </div>
        {!create && !id && (
          <Link href="/cms/invoices?new=1" className="cms-primary cms-button cms-gallery-add">
            <Icon path={addIcon} size={18} />
            {t("Buat Invoice", "New Invoice")}
          </Link>
        )}
      </header>

      {!create && <InvoiceNavTabs active="invoices" />}

      {create ? (
        <InvoiceForm
          onSaved={(saved) => router.push(`/cms/invoices?id=${encodeURIComponent(saved.id)}`)}
          onCancel={() => router.push("/cms/invoices")}
        />
      ) : id ? (
        <InvoiceDetail id={id} startEditing={startEditing} />
      ) : (
        <InvoiceTable />
      )}
    </div>
  );
}

function historyNumber(inv: InvoiceSummaryDto) {
  return inv.number && displayInvoiceNumber(inv.templateKey, inv.number, inv.issuer.numberPrefix);
}

function InvoiceDownload({ id, primary = false }: { id: string; primary?: boolean }) {
  const { t } = useLanguage();
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>();

  async function download() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(undefined);
    try {
      const response = await fetch(`/api/cms/admin/invoices/${encodeURIComponent(id)}/pdf?download=1`, {
        cache: "no-store",
        headers: { "X-Terang-CMS": "1" },
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        const code = response.status === 401 ? "UNAUTHORIZED" : response.status === 403 ? "FORBIDDEN" : body?.error?.code;
        throw new CmsError(response.status, typeof code === "string" ? code : "INTERNAL_ERROR", "");
      }
      if (response.headers.get("Content-Type")?.split(";")[0].trim() !== "application/pdf") {
        throw new Error("Unexpected download type");
      }
      const blob = await response.blob();
      if (await blob.slice(0, 5).text() !== "%PDF-") throw new Error("Invalid PDF response");
      const filename = response.headers.get("Content-Disposition")?.match(/filename="([a-zA-Z0-9._ -]+\.pdf)"/i)?.[1];
      const link = document.createElement("a");
      link.download = filename ?? "invoice.pdf";
      link.href = URL.createObjectURL(blob);
      try {
        link.click();
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      }
    } catch (reason) {
      setError(reason);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return <>
    <PendingButton type="button" className={primary ? "cms-primary cms-button" : "cms-button"}
      pending={pending} pendingLabel={t("Mengunduh…", "Downloading…")} onClick={download}>
      {primary ? t("Unduh PDF", "Download PDF") : "PDF"}
    </PendingButton>
    <Feedback error={error} />
  </>;
}

function InvoiceTable() {
  const { t } = useLanguage();
  const notify = useToast();
  const { confirmDestructive, confirmation } = useConfirm();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [templateFilter, setTemplateFilter] = useState("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [items, setItems] = useState<InvoiceSummaryDto[]>();
  const [totalPages, setTotalPages] = useState(1);
  const [error, setError] = useState<unknown>();

  useEffect(() => {
    const timer = window.setTimeout(() => { setQ(search.trim()); setPage(1); }, 280);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), limit: "20" });
    if (q) params.set("q", q);
    if (templateFilter) params.set("template", templateFilter);

    void api<InvoiceSummaryDto[]>(`admin/invoices?${params}`, "GET", undefined, controller.signal)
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
  }, [q, templateFilter, page, revision]);

  function handleDelete(inv: InvoiceSummaryDto) {
    confirmDestructive({
      title: t("Hapus invoice?", "Delete invoice?"),
      description: t(
        "Invoice akan dihapus permanen. Nomor yang sudah dipakai tidak akan digunakan ulang otomatis.",
        "This invoice will be permanently deleted. Its number will not be automatically reused.",
      ),
      label: t("Hapus Invoice", "Delete Invoice"),
      pendingLabel: t("Menghapus…", "Deleting…"),
      record: { name: historyNumber(inv) ?? inv.projectName },
    }, async () => {
      await api(`admin/invoices/${encodeURIComponent(inv.id)}`, "DELETE");
      notify(t("Invoice dihapus.", "Invoice deleted."));
      setRevision((v) => v + 1);
    });
  }

  const hasFilter = Boolean(q || templateFilter);

  return (
    <div className="cms-panel">
      <div className="cms-invoice-toolbar">
        <div className="cms-invoice-toolbar-group">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("Cari nomor invoice atau pelanggan…", "Search invoice number or customer…")}
            aria-label={t("Cari invoice", "Search invoices")}
          />
          <select
            value={templateFilter}
            onChange={(e) => { setTemplateFilter(e.target.value); setPage(1); }}
            aria-label={t("Filter template", "Filter template")}
          >
            <option value="">{t("Semua template", "All templates")}</option>
            <option value="terang">TERANG</option>
            <option value="parataxis">PARATAXIS</option>
          </select>
        </div>
      </div>

      <div className="cms-sr" aria-live="polite">
        {items ? t(`${items.length} invoice ditampilkan.`, `${items.length} invoices shown.`) : ""}
      </div>

      {error && !items ? (
        <LoadError error={error} retry={() => setRevision((v) => v + 1)} />
      ) : !items ? (
        <TableSkeleton columns={7} rows={5} />
      ) : items.length === 0 ? (
        hasFilter ? (
          <NoResults clear={() => { setSearch(""); setTemplateFilter(""); setPage(1); }} />
        ) : (
          <WorkspaceState
            kind="empty"
            icon={moduleIcons.invoices}
            title={t("Belum ada invoice.", "No invoices yet.")}
            description={t("Buat invoice pertama dengan template TERANG atau PARATAXIS.", "Create your first invoice using TERANG or PARATAXIS.")}
            action={{ label: t("Buat Invoice", "New Invoice"), href: "/cms/invoices?new=1" }}
          />
        )
      ) : (
        <div className="cms-table cms-invoice-list-table">
          <table>
            <thead>
              <tr>
                <th>{t("Nomor", "Number")}</th>
                <th>{t("Template", "Template")}</th>
                <th>{t("Pelanggan", "Customer")}</th>
                <th>{t("Acara", "Event")}</th>
                <th className="cms-col-num">{t("Total", "Total")}</th>
                <th>{t("Tanggal", "Date")}</th>
                <th>{t("Aksi", "Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((inv) => (
                <tr key={inv.id}>
                  <td data-label={t("Nomor", "Number")}>
                    <Link href={`/cms/invoices?id=${encodeURIComponent(inv.id)}`} className="cms-invoice-link">
                      {historyNumber(inv) ?? t("Belum bernomor", "Unnumbered")}
                    </Link>
                  </td>
                  <td data-label={t("Template", "Template")}>
                    <span
                      className="cms-invoice-template-pill"
                      style={{
                        backgroundColor: inv.templateKey === "terang" ? "#0070C0" : "#C8FF2E",
                        color: inv.templateKey === "terang" ? "#FFFFFF" : "#111111",
                      }}
                    >
                      {inv.templateKey === "terang" ? "TERANG" : "PARATAXIS"}
                    </span>
                  </td>
                  <td data-label={t("Pelanggan", "Customer")}>{inv.customer.name}</td>
                  <td data-label={t("Acara", "Event")}>{inv.projectName}</td>
                  <td data-label={t("Total", "Total")} className="cms-col-num">{formatRupiah(inv.total)}</td>
                  <td data-label={t("Tanggal", "Date")}>{formatDateIdLong(inv.issueDate)}</td>
                  <td data-label={t("Aksi", "Actions")}>
                    <div className="cms-row-actions">
                      <Link href={`/cms/invoices?id=${encodeURIComponent(inv.id)}`} className="cms-button">
                        {t("Preview", "Preview")}
                      </Link>
                      <Link href={`/cms/invoices?id=${encodeURIComponent(inv.id)}&edit=1`} className="cms-button">
                        {t("Ubah", "Edit")}
                      </Link>
                      <InvoiceDownload id={inv.id} />
                      <button type="button" className="cms-button" onClick={() => handleDelete(inv)}>
                        {t("Hapus", "Delete")}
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
      {confirmation}
    </div>
  );
}

function InvoiceDetail({ id, startEditing = false }: { id: string; startEditing?: boolean }) {
  const { t } = useLanguage();
  const router = useRouter();
  const notify = useToast();
  const { confirmDestructive, confirmNeutral, confirmation } = useConfirm();
  const [invoice, setInvoice] = useState<InvoiceDto>();
  const wideLayout = useSyncExternalStore(subscribeWideLayout, getWideLayout, getWideLayoutServer);
  const [previewOverride, setPreviewOverride] = useState<boolean | null>(null);
  const showPreview = previewOverride ?? wideLayout;
  const [error, setError] = useState<unknown>();
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState(startEditing);

  useEffect(() => {
    const controller = new AbortController();
    void api<InvoiceDto>(`admin/invoices/${encodeURIComponent(id)}`, "GET", undefined, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setInvoice(res.data);
        setError(undefined);
      })
      .catch((reason) => {
        if (!controller.signal.aborted) setError(reason);
      });
    return () => controller.abort();
  }, [id, revision]);

  function handleGeneration() {
    if (!invoice || invoice.pdfSource !== "legacy") return;
    confirmNeutral({
      title: t("Buat PDF untuk invoice lama?", "Generate a PDF for this legacy invoice?"),
      description: t(
        "PDF akan dibuat dari data invoice yang tersimpan dan aset yang tersedia. Hasilnya mungkin berbeda dari PDF asli yang pernah diterbitkan. PDF ini akan disimpan untuk semua unduhan berikutnya.",
        "The PDF will use saved invoice data and available assets. It may differ from the originally issued PDF. This copy will be stored for future downloads.",
      ),
      record: { name: invoice.number ? invoice.preview.number : invoice.projectName },
      label: t("Buat PDF", "Generate PDF"),
      pendingLabel: t("Membuat PDF…", "Generating PDF…"),
    }, async () => {
      try {
        const result = await api<InvoiceDto>(`admin/invoices/${encodeURIComponent(invoice.id)}/pdf`, "POST", {
          confirmed: true, revision: invoice.revision,
        });
        setInvoice(result.data);
      } catch (error) {
        if (error instanceof CmsError && error.status < 500) throw error;
        throw new CmsError(503, "PDF_GENERATION_FAILED", "");
      }
    });
  }

  function handleDelete() {
    if (!invoice) return;
    confirmDestructive({
      title: t("Hapus invoice?", "Delete invoice?"),
      description: t(
        "Invoice akan dihapus permanen. Nomor yang sudah dipakai tidak akan digunakan ulang otomatis.",
        "This invoice will be permanently deleted. Its number will not be automatically reused.",
      ),
      label: t("Hapus Invoice", "Delete Invoice"),
      pendingLabel: t("Menghapus…", "Deleting…"),
      record: { name: invoice.number ? invoice.preview.number : invoice.projectName },
    }, async () => {
      await api(`admin/invoices/${encodeURIComponent(invoice.id)}`, "DELETE");
      notify(t("Invoice dihapus.", "Invoice deleted."));
      router.push("/cms/invoices");
    });
  }

  if (error && !invoice) return <LoadError error={error} retry={() => setRevision((v) => v + 1)} />;
  if (!invoice) return <div className="cms-panel"><TableSkeleton columns={5} rows={4} /></div>;
  if (editing) {
    return (
      <InvoiceForm
        invoice={invoice}
        onSaved={(saved) => {
          setInvoice(saved);
          setEditing(false);
          router.replace(`/cms/invoices?id=${encodeURIComponent(saved.id)}`);
        }}
        onCancel={() => {
          setEditing(false);
          router.replace(`/cms/invoices?id=${encodeURIComponent(invoice.id)}`);
        }}
      />
    );
  }

  return (
    <div className="cms-invoice-detail-layout" data-preview-open={showPreview}>
      <div className="cms-panel cms-invoice-detail-main">
        <div className="cms-invoice-detail-head">
          <div className="cms-invoice-detail-title">
            <Link href="/cms/invoices" className="cms-button cms-invoice-back">
              <Icon path={backIcon} size={16} />
              <span>{t("Kembali", "Back")}</span>
            </Link>
            <h2>{invoice.number ? invoice.preview.number : t("Invoice", "Invoice")}</h2>
            <span
              className="cms-invoice-template-pill"
              style={{
                backgroundColor: invoice.templateKey === "terang" ? "#0070C0" : "#C8FF2E",
                color: invoice.templateKey === "terang" ? "#FFFFFF" : "#111111",
              }}
            >
              {invoice.templateKey === "terang" ? "TERANG" : "PARATAXIS"}
            </span>
          </div>
          <div className="cms-invoice-detail-actions">
            {!showPreview && (
              <button type="button" className="cms-button" onClick={() => setPreviewOverride(true)}>
                {t("Tampilkan Pratinjau", "Show Preview")}
              </button>
            )}
            {invoice.pdfSource === "legacy" ? (
              <button type="button" className="cms-primary cms-button" onClick={handleGeneration}>
                {t("Buat PDF", "Generate PDF")}
              </button>
            ) : (
              <InvoiceDownload key={invoice.id} id={invoice.id} primary />
            )}
            <button type="button" className="cms-button" onClick={() => setEditing(true)}>
              {t("Ubah", "Edit")}
            </button>
            <button type="button" className="cms-button" onClick={handleDelete}>
              {t("Hapus", "Delete")}
            </button>
          </div>
        </div>

        {invoice.pdfSource === "legacy" && (
          <p role="status">{t("PDF untuk invoice lama ini belum tersimpan.", "This legacy invoice has no stored PDF.")}</p>
        )}
        {invoice.pdfSource === "reconstructed" && (
          <p role="status">{t("PDF dibuat ulang dari data invoice lama.", "PDF reconstructed from saved legacy invoice data.")}</p>
        )}
        <div className="cms-invoice-detail-meta">
          <div><small>{t("Pelanggan", "Customer")}</small><div><strong>{invoice.customer.name}</strong>{invoice.customer.contactName ? ` (${invoice.customer.contactName})` : ""}</div></div>
          <div><small>{t("Acara", "Event")}</small><div><strong>{invoice.projectName}</strong>{invoice.projectVenue ? ` — ${invoice.projectVenue}` : ""}</div></div>
          <div><small>{t("Tanggal Invoice", "Invoice Date")}</small><div>{formatDateIdLong(invoice.issueDate)}</div></div>
          <div><small>{t("Tgl Jatuh Tempo", "Due Date")}</small><div>{invoice.dueDate ? formatDateIdLong(invoice.dueDate) : "—"}</div></div>
          {invoice.projectDate && (
            <div><small>{t("Tanggal Acara", "Event Date")}</small><div>{eventDate(invoice.projectDate, invoice.projectEndDate)}</div></div>
          )}
        </div>

        <div className="cms-table">
          <table>
            <thead>
              <tr>
                <th>{t("Deskripsi", "Description")}</th>
                <th className="cms-col-num">{t("Qty", "Qty")}</th>
                <th>{t("Satuan", "Unit")}</th>
                <th className="cms-col-num">{t("Freq", "Freq")}</th>
                <th>{t("Satuan Freq", "Freq Unit")}</th>
                <th className="cms-col-num">{t("Unit Price", "Unit Price")}</th>
                <th className="cms-col-num">{t("Total", "Total")}</th>
              </tr>
            </thead>
            <tbody>
              {invoice.sections.map((section) =>
                section.items.map((item) => (
                  <tr key={item.id}>
                    <td style={{ whiteSpace: "pre-line" }}>{item.description}</td>
                    <td className="cms-col-num">{item.quantity ?? "—"}</td>
                    <td>{item.unit ?? "—"}</td>
                    <td className="cms-col-num">{item.freq ?? "—"}</td>
                    <td>{item.freqUnit ?? "—"}</td>
                    <td className="cms-col-num">{formatRupiah(item.unitPrice)}</td>
                    <td className="cms-col-num"><strong>{formatRupiah(item.amount)}</strong></td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>

        <div className="cms-invoice-detail-totals">
          <div>{t("Subtotal", "Subtotal")}: <strong>{formatRupiah(invoice.subtotal)}</strong></div>
          {invoice.vatBps != null && <div>VAT {invoice.vatBps / 100}% <strong>{formatRupiah(invoice.taxAmount)}</strong></div>}
          {invoice.discountAmount > 0 && invoice.templateKey !== "terang" && (
            <div>{t("Diskon", "Discount")}: - {formatRupiah(invoice.discountAmount)}</div>
          )}
          <div className="cms-invoice-detail-grand">{t("Total", "Total")}: <strong>{formatRupiah(invoice.total)}</strong></div>
        </div>

        {invoice.specs.length > 0 && (
          <div className="cms-invoice-detail-specs">
            <h3>{t("Spesifikasi Alat", "Equipment Specification")}</h3>
            <div className="cms-table">
              <table>
                <thead>
                  <tr>
                    <th>{t("Kategori", "Category")}</th>
                    <th>{t("Nama Alat", "Equipment")}</th>
                    <th className="cms-col-num">Qty</th>
                    <th>{t("Satuan", "Unit")}</th>
                    <th className="cms-col-num">Freq</th>
                    <th>{t("Satuan Freq", "Freq Unit")}</th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.specs.map((sp) => (
                    <tr key={sp.id}>
                      <td>{sp.category}</td>
                      <td>{sp.name}</td>
                      <td className="cms-col-num">{sp.quantity ?? "—"}</td>
                      <td>{sp.unit ?? "—"}</td>
                      <td className="cms-col-num">{sp.freq ?? "—"}</td>
                      <td>{sp.freqUnit ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {invoice.notes && (
          <div><small>{t("Catatan", "Notes")}</small><p>{invoice.notes}</p></div>
        )}
      </div>

      {showPreview && (
        <div className="cms-invoice-preview-slot">
          <InvoicePreview
            model={invoice.preview}
            media={{
              logoMediaId: invoice.issuer.logoMediaId,
              signatureMediaId: invoice.templateKey === "terang" || invoice.pdfSource !== "original" ? invoice.issuer.signatureMediaId : null,
              footerMediaId: invoice.issuer.footerMediaId,
            }}
            onHidePreview={() => setPreviewOverride(false)}
          />
        </div>
      )}

      {confirmation}
    </div>
  );
}
