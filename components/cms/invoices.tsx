"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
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
import { RowActionMenu } from "./row-action-menu";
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

export function InvoiceList({ create, id, startEditing = false }: { create: boolean; id?: string; startEditing?: boolean }) {
  const { t } = useLanguage();
  const router = useRouter();

  return (
    <div data-invoice-create={create || undefined}>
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

      <InvoiceNavTabs active="invoices" />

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

function InvoiceDownload({ id, primary = false, onError }: {
  id: string; primary?: boolean; onError?: (error: unknown) => void;
}) {
  const { t } = useLanguage();
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>();

  async function download() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(undefined);
    onError?.(undefined);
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
      if (onError) onError(reason);
      else setError(reason);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return <>
    <PendingButton type="button" className={primary ? "cms-primary cms-button" : undefined}
      role={primary ? undefined : "menuitem"} tabIndex={primary ? undefined : -1}
      pending={pending} pendingLabel={t("Mengunduh…", "Downloading…")} onClick={download}>
      {!primary && <Icon path="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4" />}{t("Unduh PDF", "Download PDF")}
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
  const [downloadError, setDownloadError] = useState<unknown>();
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [error, setError] = useState<unknown>();

  useEffect(() => {
    const timer = window.setTimeout(() => setQ(search.trim()), 280);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), limit: "10" });
    if (q) params.set("q", q);
    if (templateFilter) params.set("template", templateFilter);

    void api<InvoiceSummaryDto[]>(`admin/invoices?${params}`, "GET", undefined, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setItems(res.data);
        setTotal(res.meta?.pagination?.total ?? res.data.length);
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
      if (items?.length === 1 && page > 1) setPage((current) => current - 1);
      else setRevision((v) => v + 1);
    });
  }

  const hasFilter = Boolean(q || templateFilter);

  return (
    <div className="cms-users invoice-history">
      <div className="cms-users-toolbar">
        <div className="cms-users-search cms-composite-field">
          <Icon path={moduleIcons.seo} size={16} />
          <input
            type="search"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder={t("Nomor atau pelanggan...", "Number or customer...")}
            aria-label={t("Cari invoice", "Search invoices")}
          />
        </div>
        <div className="cms-users-filters">
          <div className="cms-users-select">
            <select
              value={templateFilter}
              onChange={(e) => { setTemplateFilter(e.target.value); setPage(1); }}
              aria-label={t("Saring template", "Filter template")}
            >
              <option value="">{t("Semua template", "All templates")}</option>
              <option value="terang">TERANG</option>
              <option value="parataxis">PARATAXIS</option>
            </select>
            <Icon path="m6 9 6 6 6-6" size={13} />
          </div>
        </div>
      </div>

      <Feedback error={downloadError} />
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
        <div className="cms-users-list">
          <div className="invoice-history-scroll" role="region" aria-label={t("Daftar invoice", "Invoice list")} tabIndex={0}>
            <table className="cms-users-table">
              <thead>
                <tr>
                  <th scope="col">{t("Nomor", "Number")}</th>
                  <th scope="col">{t("Template", "Template")}</th>
                  <th scope="col">{t("Pelanggan", "Customer")}</th>
                  <th scope="col">{t("Acara", "Event")}</th>
                  <th scope="col" className="cms-col-num">{t("Total", "Total")}</th>
                  <th scope="col">{t("Tanggal", "Date")}</th>
                  <th scope="col">{t("Aksi", "Actions")}</th>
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
                      <RowActionMenu label={t("Aksi", "Actions") + " - " + (historyNumber(inv) ?? inv.id)}>
                        <Link href={`/cms/invoices?id=${encodeURIComponent(inv.id)}`} role="menuitem" className="invoice-menu-link" tabIndex={-1}>
                          <Icon size={15} path="M2 12Q12 -2 22 12Q12 26 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0" />{t("Lihat invoice", "View invoice")}
                        </Link>
                        <Link href={`/cms/invoices?id=${encodeURIComponent(inv.id)}&edit=1`} role="menuitem" className="invoice-menu-link" tabIndex={-1}>
                          <Icon size={15} path="M4 16L16 4l4 4L8 20H4z" />{t("Ubah", "Edit")}
                        </Link>
                        <InvoiceDownload id={inv.id} onError={setDownloadError} />
                        <div role="separator" />
                        <button type="button" data-action="delete" role="menuitem" tabIndex={-1} onClick={() => handleDelete(inv)}>
                          <Icon size={15} path="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15" />{t("Hapus", "Delete")}
                        </button>
                      </RowActionMenu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <footer className="cms-users-list-footer">
            <small role="status">
              {t(`Menampilkan ${(page - 1) * 10 + 1}-${Math.min(page * 10, total)} dari ${total} invoice.`, `Showing ${(page - 1) * 10 + 1}-${Math.min(page * 10, total)} of ${total} ${total === 1 ? "invoice" : "invoices"}.`)}
            </small>
            <nav aria-label={t("Halaman invoice", "Invoice pages")}>
              <button type="button" disabled={page <= 1 || !!error} onClick={() => setPage((p) => p - 1)}>{t("Sebelumnya", "Previous")}</button>
              <small>{page} / {totalPages}</small>
              <button type="button" disabled={page >= totalPages || !!error} onClick={() => setPage((p) => p + 1)}>{t("Berikutnya", "Next")}</button>
            </nav>
          </footer>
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
  const showPreview = invoice?.pdfSource !== "legacy";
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
            <button type="button" className="cms-button cms-destructive" onClick={handleDelete}>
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

      </div>

      {showPreview && (
        <div className="cms-invoice-preview-slot">
          <InvoicePreview
            key={invoice.id}
            savedId={invoice.id}
            revision={invoice.revision}
          />
        </div>
      )}

      {confirmation}
    </div>
  );
}
