"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent } from "react";
import {
  api,
  Feedback,
  Modal,
  PendingButton,
  pageDescriptions,
  useConfirm,
  useLanguage,
  useToast,
} from "./core";
import { Icon, moduleIcons } from "./icons";
import { InvoiceForm, type InvoiceDto, type InvoiceSummaryDto } from "./invoice-form";
import { InvoiceNavTabs, type IssuerDto } from "./invoice-masters";
import { InvoicePreview, invoiceStatusLabel } from "./invoice-preview";
import { TableSkeleton } from "./skeleton";
import { LoadError, NoResults, WorkspaceState, retryableLoad } from "./workspace-state";
import { formatDateId, formatDateIdLong, formatRupiah } from "@/lib/server/invoice-format";
import { todayIso } from "@/lib/server/invoice-math";

const backIcon = "M19 12H5m6-6-6 6 6 6";
const moreIcon = "M5 12h.8M11.6 12h.8M18.2 12h.8";
const addIcon = "M12 5v14M5 12h14";

const WIDE_LAYOUT_QUERY = "(min-width: 1200px)";
const subscribeWideLayout = (callback: () => void) => {
  const query = window.matchMedia(WIDE_LAYOUT_QUERY);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
};
const getWideLayout = () => window.matchMedia(WIDE_LAYOUT_QUERY).matches;
const getWideLayoutServer = () => true;

type SequenceDto = { year: number; lastNumber: number; nextNumber: number };

function StatusBadge({ status, overdue, showOverdue = true }: { status: InvoiceSummaryDto["status"]; overdue: boolean; showOverdue?: boolean }) {
  const { t } = useLanguage();
  const label = invoiceStatusLabel(status, t);
  const overdueLabel = t("Lewat jatuh tempo", "Overdue");
  const groupLabel = overdue
    ? `${t("Status:", "Status:")} ${label}, ${overdueLabel}`
    : `${t("Status:", "Status:")} ${label}`;

  return (
    <span className="cms-invoice-status-group" role="group" aria-label={groupLabel}>
      <span className="cms-badge" data-status={status}>{label}</span>
      {overdue && showOverdue && (
        <span className="cms-badge cms-badge-overdue">
          <span aria-hidden="true">!</span> {overdueLabel}
        </span>
      )}
    </span>
  );
}

export function InvoiceList({ create, id }: { create: boolean; id?: string }) {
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
        <InvoiceDetail id={id} />
      ) : (
        <InvoiceTable />
      )}
    </div>
  );
}

function InvoiceTable() {
  const { t } = useLanguage();
  const [payTarget, setPayTarget] = useState<InvoiceSummaryDto>();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [items, setItems] = useState<InvoiceSummaryDto[]>();
  const [summary, setSummary] = useState<{ unpaidTotal?: number; overdueTotal?: number }>();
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
    if (statusFilter === "overdue") params.set("overdue", "true");
    else if (statusFilter) params.set("status", statusFilter);

    void api<InvoiceSummaryDto[]>(`admin/invoices?${params}`, "GET", undefined, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setItems(res.data);
        setTotalPages(Math.max(1, res.meta?.pagination?.totalPages ?? 1));
        setSummary(res.meta?.summary);
        setError(undefined);
      })
      .catch((reason) => {
        if (controller.signal.aborted) return;
        setError(reason);
        if (!retryableLoad(reason)) setItems(undefined);
      });
    return () => controller.abort();
  }, [q, statusFilter, page, revision]);

  const hasFilter = Boolean(q || statusFilter);

  return (
    <div className="cms-panel">
      {summary && (
        <div className="cms-invoice-summary-strip">
          <span>
            {t("Belum dibayar", "Unpaid")} <strong>{formatRupiah(summary.unpaidTotal ?? 0)}</strong>
          </span>
          <span className={(summary.overdueTotal ?? 0) > 0 ? "cms-text-danger" : undefined}>
            {t("Lewat tempo", "Overdue")} <strong>{formatRupiah(summary.overdueTotal ?? 0)}</strong>
          </span>
        </div>
      )}
      <div className="cms-invoice-toolbar">
        <div className="cms-invoice-toolbar-group">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("Cari nomor, proyek, pelanggan…", "Search number, project, customer…")}
            aria-label={t("Cari invoice", "Search invoices")}
          />
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            aria-label={t("Filter status", "Filter status")}
          >
            <option value="">{t("Semua status", "All statuses")}</option>
            <option value="draft">{t("Draf", "Draft")}</option>
            <option value="issued">{t("Terbit", "Issued")}</option>
            <option value="overdue">{t("Lewat jatuh tempo", "Overdue")}</option>
            <option value="paid">{t("Lunas", "Paid")}</option>
            <option value="void">{t("Dibatalkan", "Voided")}</option>
          </select>
        </div>
      </div>

      <div className="cms-sr" aria-live="polite">
        {items ? t(`${items.length} invoice ditampilkan.`, `${items.length} invoices shown.`) : ""}
      </div>

      {error && !items ? (
        <LoadError error={error} retry={() => setRevision((v) => v + 1)} />
      ) : !items ? (
        <TableSkeleton columns={8} rows={5} />
      ) : items.length === 0 ? (
        hasFilter ? (
          <NoResults clear={() => { setSearch(""); setStatusFilter(""); setPage(1); }} />
        ) : (
          <WorkspaceState
            kind="empty"
            icon={moduleIcons.invoices}
            title={t("Belum ada invoice.", "No invoices yet.")}
            description={t("Buat invoice pertama untuk mulai mencatat tagihan proyek.", "Create your first invoice to start billing projects.")}
            action={{ label: t("Buat invoice pertama", "Create first invoice"), href: "/cms/invoices?new=1" }}
          />
        )
      ) : (
        <div className="cms-table">
          <table>
            <thead>
              <tr>
                <th>{t("Nomor", "Number")}</th>
                <th>{t("Status", "Status")}</th>
                <th>{t("Penerbit", "Issuer")}</th>
                <th>{t("Pelanggan", "Customer")}</th>
                <th>{t("Proyek", "Project")}</th>
                <th className="cms-col-num">{t("Total", "Total")}</th>
                <th>{t("Jatuh Tempo", "Due Date")}</th>
                <th>{t("Aksi", "Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((inv) => {
                const detailTarget = inv.number ?? inv.projectName;
                return (
                  <tr key={inv.id}>
                    <td>
                      <Link href={`/cms/invoices?id=${encodeURIComponent(inv.id)}`} className="cms-invoice-link">
                        {inv.number ?? t("Belum bernomor", "Not numbered")}
                      </Link>
                    </td>
                    <td><StatusBadge status={inv.status} overdue={inv.overdue} showOverdue={false} /></td>
                    <td>{inv.issuer.name}</td>
                    <td>{inv.customer.name}</td>
                    <td>{inv.projectName}</td>
                    <td className="cms-col-num">{formatRupiah(inv.total)}</td>
                    <td className={inv.overdue ? "cms-text-danger" : undefined}>
                      {formatDateId(inv.dueDate)}
                      {inv.overdue ? <span className="cms-sr"> {t("Lewat jatuh tempo", "Overdue")}</span> : null}
                    </td>
                    <td>
                      <div className="cms-row-actions">
                        <Link
                          href={`/cms/invoices?id=${encodeURIComponent(inv.id)}`}
                          className="cms-button"
                          aria-label={t(`Detail invoice ${detailTarget}`, `Invoice details ${detailTarget}`)}
                        >
                          {t("Detail", "Details")}
                        </Link>
                        <a
                          href={`/api/cms/admin/invoices/${encodeURIComponent(inv.id)}/pdf?download=1`}
                          className="cms-button"
                          download
                          aria-label={t(`Unduh PDF ${detailTarget}`, `Download PDF ${detailTarget}`)}
                        >
                          PDF
                        </a>
                        {inv.status === "issued" && (
                          <button
                            type="button"
                            className="cms-button"
                            onClick={() => setPayTarget(inv)}
                            aria-label={t(`Tandai lunas ${detailTarget}`, `Mark paid ${detailTarget}`)}
                          >
                            {t("Tandai Lunas", "Mark Paid")}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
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
      {payTarget && (
        <PayDialog
          invoice={payTarget}
          close={() => setPayTarget(undefined)}
          onDone={() => { setPayTarget(undefined); setRevision((v) => v + 1); }}
        />
      )}
    </div>
  );
}

function InvoiceDetail({ id }: { id: string }) {
  const { t } = useLanguage();
  const router = useRouter();
  const notify = useToast();
  const { confirmDestructive, confirmNeutral, confirmation } = useConfirm();
  const [invoice, setInvoice] = useState<InvoiceDto>();
  const [issuerMeta, setIssuerMeta] = useState<IssuerDto>();
  const wideLayout = useSyncExternalStore(subscribeWideLayout, getWideLayout, getWideLayoutServer);
  const [previewOverride, setPreviewOverride] = useState<boolean | null>(null);
  const showPreview = previewOverride ?? wideLayout;
  const [error, setError] = useState<unknown>();
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState<"issue" | "pay" | "void">();

  useEffect(() => {
    const controller = new AbortController();
    void api<InvoiceDto>(`admin/invoices/${encodeURIComponent(id)}`, "GET", undefined, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setInvoice(res.data);
        setError(undefined);
        void api<IssuerDto>(`admin/issuers/${encodeURIComponent(res.data.issuerId)}`, "GET", undefined, controller.signal)
          .then((issRes) => {
            if (!controller.signal.aborted) setIssuerMeta(issRes.data);
          })
          .catch(() => {});
      })
      .catch((reason) => {
        if (!controller.signal.aborted) setError(reason);
      });
    return () => controller.abort();
  }, [id, revision]);

  function removeDraft() {
    if (!invoice) return;
    confirmDestructive({
      title: t("Hapus draf invoice?", "Delete invoice draft?"),
      description: t("Draf invoice ini akan dihapus secara permanen.", "This invoice draft will be permanently deleted."),
      label: t("Hapus Draf", "Delete Draft"),
      pendingLabel: t("Menghapus…", "Deleting…"),
      record: { name: invoice.projectName },
    }, async () => {
      await api(`admin/invoices/${invoice.id}`, "DELETE");
      notify(t("Draf invoice dihapus.", "Invoice draft deleted."));
      router.push("/cms/invoices");
    });
  }

  function duplicateDraft() {
    if (!invoice) return;
    confirmNeutral({
      title: t("Duplikat sebagai draf?", "Duplicate as draft?"),
      description: t(
        "Invoice baru akan dibuat sebagai draf dengan data yang sama dan tanggal terbit hari ini.",
        "A new invoice will be created as a draft with the same data and today's issue date.",
      ),
      label: t("Duplikat", "Duplicate"),
      record: { name: invoice.projectName },
    }, async () => {
      const res = await api<InvoiceDto>("admin/invoices", "POST", {
        issuerId: invoice.issuerId,
        customerId: invoice.customerId,
        bankAccountId: invoice.bankAccountId,
        issueDate: todayIso(),
        dueDate: null,
        projectName: invoice.projectName,
        projectVenue: invoice.projectVenue,
        projectDate: invoice.projectDate,
        discountAmount: invoice.discountAmount,
        taxAmount: invoice.taxAmount,
        notes: invoice.notes,
        sections: invoice.sections.map((section) => ({
          title: section.title,
          items: section.items.map((item) => ({
            description: item.description,
            quantity: item.quantity,
            unit: item.unit,
            unitPrice: item.unitPrice,
          })),
        })),
      });
      notify(t("Draf duplikat dibuat.", "Duplicate draft created."));
      router.push(`/cms/invoices?id=${encodeURIComponent(res.data.id)}`);
    });
  }

  if (error && !invoice) return <LoadError error={error} retry={() => setRevision((v) => v + 1)} />;
  if (!invoice) return <div className="cms-panel"><TableSkeleton columns={5} rows={4} /></div>;
  if (editing && invoice.status === "draft") {
    return (
      <InvoiceForm
        invoice={invoice}
        onSaved={(saved) => { setInvoice(saved); setEditing(false); }}
        onCancel={() => setEditing(false)}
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
            <h2>{invoice.number ?? t("Draf Invoice", "Invoice Draft")}</h2>
            <StatusBadge status={invoice.status} overdue={invoice.overdue} />
          </div>
          <div className="cms-invoice-detail-actions">
            {!showPreview && (
              <button
                type="button"
                className="cms-button"
                onClick={() => setPreviewOverride(true)}
              >
                {t("Tampilkan Pratinjau", "Show Preview")}
              </button>
            )}
            <a
              href={`/api/cms/admin/invoices/${encodeURIComponent(invoice.id)}/pdf?download=1`}
              className="cms-button"
              download
            >
              {t("Unduh PDF", "Download PDF")}
            </a>
            {invoice.status === "draft" && (
              <>
                <button type="button" className="cms-button" onClick={() => setEditing(true)}>{t("Ubah Draf", "Edit Draft")}</button>
                <button type="button" className="cms-primary" onClick={() => setDialog("issue")}>{t("Review & Terbitkan", "Review & Issue")}</button>
              </>
            )}
            {invoice.status === "issued" && (
              <button type="button" className="cms-primary" onClick={() => setDialog("pay")}>{t("Tandai Lunas", "Mark Paid")}</button>
            )}
            <InvoiceMoreMenu
              destructiveLabel={
                invoice.status === "void"
                  ? undefined
                  : invoice.status === "draft"
                    ? t("Hapus", "Delete")
                    : t("Batalkan", "Void")
              }
              onDuplicate={duplicateDraft}
              onDestructive={
                invoice.status === "void"
                  ? undefined
                  : () => {
                      if (invoice.status === "draft") void removeDraft();
                      else setDialog("void");
                    }
              }
            />
          </div>
        </div>

        <div className="cms-invoice-detail-meta">
          <div><small>{t("Penerbit", "Issuer")}</small><div><strong>{invoice.issuer.name}</strong> ({invoice.issuer.docCode})</div></div>
          <div><small>{t("Pelanggan", "Customer")}</small><div><strong>{invoice.customer.name}</strong></div></div>
          <div><small>{t("Proyek", "Project")}</small><div><strong>{invoice.projectName}</strong>{invoice.projectVenue ? ` — ${invoice.projectVenue}` : ""}</div></div>
          <div><small>{t("Tanggal Terbit", "Issue Date")}</small><div>{formatDateId(invoice.issueDate)}</div></div>
          <div>
            <small>{t("Jatuh Tempo", "Due Date")}</small>
            <div className={invoice.overdue ? "cms-text-danger" : undefined}>
              {formatDateId(invoice.dueDate)}
              {invoice.overdue ? ` · ${t("Lewat jatuh tempo", "Overdue")}` : ""}
            </div>
          </div>
          {invoice.paidAt && (
            <div>
              <small>{t("Tanggal Lunas", "Paid Date")}</small>
              <div>{t("Lunas", "Paid")} {formatDateIdLong(invoice.paidAt.slice(0, 10))}</div>
            </div>
          )}
        </div>

        {invoice.voidReason && (
          <div className="cms-alert">
            <strong>{t("Alasan Pembatalan:", "Void Reason:")}</strong> {invoice.voidReason}
            {invoice.voidedAt && (
              <div>
                <small>
                  {t("Dibatalkan pada", "Voided on")} {formatDateIdLong(invoice.voidedAt.slice(0, 10))}
                </small>
              </div>
            )}
          </div>
        )}

        <div className="cms-table">
          <table>
            <thead>
              <tr>
                <th>{t("Deskripsi", "Description")}</th>
                <th>{t("Qty", "Qty")}</th>
                <th>{t("Satuan", "Unit")}</th>
                <th>{t("Harga Satuan", "Unit Price")}</th>
                <th>{t("Jumlah", "Amount")}</th>
              </tr>
            </thead>
            <tbody>
              {invoice.sections.map((section, sIdx) => (
                <FragmentSection key={section.id} index={sIdx + 1} section={section} />
              ))}
            </tbody>
          </table>
        </div>

        <div className="cms-invoice-detail-totals">
          <div>{t("Subtotal", "Subtotal")}: <strong>{formatRupiah(invoice.subtotal)}</strong></div>
          {invoice.discountAmount > 0 && <div>{t("Diskon", "Discount")}: - {formatRupiah(invoice.discountAmount)}</div>}
          {invoice.taxAmount > 0 && <div>{t("Pajak", "Tax")}: {formatRupiah(invoice.taxAmount)}</div>}
          <div className="cms-invoice-detail-grand">{t("Total", "Total")}: <strong>{formatRupiah(invoice.total)}</strong></div>
        </div>

        {invoice.notes && (
          <div><small>{t("Catatan", "Notes")}</small><p>{invoice.notes}</p></div>
        )}
      </div>

      {showPreview && (
        <div className="cms-invoice-preview-slot">
          <InvoicePreview
            model={invoice.preview}
            media={{
              logoMediaId: issuerMeta?.logoMediaId,
              signatureMediaId: issuerMeta?.signatureMediaId,
              footerMediaId: issuerMeta?.footerMediaId,
            }}
            status={invoice.status}
            overdue={invoice.overdue}
            onHidePreview={() => setPreviewOverride(false)}
          />
        </div>
      )}

      {dialog === "issue" && (
        <IssueDialog
          invoice={invoice}
          bankLabel={`${invoice.preview.payment.bankName} — ${invoice.preview.payment.accountNumber}`}
          close={() => setDialog(undefined)}
          onDone={(updated) => { setInvoice(updated); setDialog(undefined); }}
        />
      )}
      {dialog === "pay" && (
        <PayDialog
          invoice={invoice}
          close={() => setDialog(undefined)}
          onDone={(updated) => { setInvoice(updated); setDialog(undefined); }}
        />
      )}
      {dialog === "void" && (
        <VoidDialog
          invoice={invoice}
          close={() => setDialog(undefined)}
          onDone={(updated) => { setInvoice(updated); setDialog(undefined); }}
        />
      )}
      {confirmation}
    </div>
  );
}

function InvoiceMoreMenu({
  destructiveLabel,
  onDuplicate,
  onDestructive,
}: {
  destructiveLabel?: string;
  onDuplicate?: () => void;
  onDestructive?: () => void;
}) {
  const { t } = useLanguage();
  const id = useId();
  const anchor = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const close = (event: Event) => {
      if (event.target instanceof Node && menu.current?.contains(event.target)) return;
      menu.current?.hidePopover();
    };
    window.addEventListener("resize", close);
    document.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("resize", close);
      document.removeEventListener("scroll", close, true);
    };
  }, []);

  function show() {
    const element = menu.current;
    const trigger = anchor.current;
    if (!element || !trigger || element.matches(":popover-open")) return;
    element.showPopover({ source: trigger });
    const rect = trigger.getBoundingClientRect();
    const width = element.offsetWidth;
    const height = element.offsetHeight;
    element.style.left = `${Math.max(8, Math.min(rect.right - width, document.documentElement.clientWidth - width - 8))}px`;
    const below = rect.bottom + 6;
    element.style.top = `${below + height > document.documentElement.clientHeight - 8 ? Math.max(8, rect.top - height - 6) : below}px`;
    element.querySelector<HTMLButtonElement>("button")?.focus();
  }

  function hide(restore = false) {
    menu.current?.hidePopover();
    if (restore) anchor.current?.focus({ preventScroll: true });
  }

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      hide(true);
    }
  }

  const label = t("Lainnya", "More");

  return (
    <>
      <button
        ref={anchor}
        type="button"
        className="cms-button cms-invoice-more-trigger"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => (menu.current?.matches(":popover-open") ? hide() : show())}
      >
        <Icon path={moreIcon} size={18} />
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        role="menu"
        aria-label={label}
        className="cms-invoice-more-menu"
        onToggle={(e) => setOpen(e.currentTarget.matches(":popover-open"))}
        onKeyDown={handleKeys}
      >
        {onDuplicate && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              hide();
              onDuplicate();
            }}
          >
            {t("Duplikat sebagai draf", "Duplicate as draft")}
          </button>
        )}
        {destructiveLabel && onDestructive && (
          <button
            type="button"
            role="menuitem"
            className="is-destructive"
            onClick={() => {
              hide();
              onDestructive();
            }}
          >
            {destructiveLabel}
          </button>
        )}
      </div>
    </>
  );
}

function FragmentSection({ index, section }: { index: number; section: InvoiceDto["sections"][number] }) {
  return (
    <>
      <tr>
        <td colSpan={5}><strong>{String(index).padStart(2, "0")} — {section.title}</strong></td>
      </tr>
      {section.items.map((item) => (
        <tr key={item.id}>
          <td>{item.description}</td>
          <td>{item.quantity ?? ""}</td>
          <td>{item.unit ?? ""}</td>
          <td>{formatRupiah(item.unitPrice)}</td>
          <td><strong>{formatRupiah(item.amount)}</strong></td>
        </tr>
      ))}
    </>
  );
}

function IssueDialog({
  invoice,
  bankLabel,
  close,
  onDone,
}: {
  invoice: InvoiceDto;
  bankLabel?: string;
  close: () => void;
  onDone: (updated: InvoiceDto) => void;
}) {
  const { t } = useLanguage();
  const notify = useToast();
  const [numberMode, setNumberMode] = useState<"auto" | "custom">("auto");
  const [customNumber, setCustomNumber] = useState("");
  const [nextPreview, setNextPreview] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();

  useEffect(() => {
    const year = Number(invoice.issueDate.slice(0, 4));
    const prefix = invoice.issuer.numberPrefix || "INV";
    const controller = new AbortController();
    void api<SequenceDto[]>(`admin/issuers/${encodeURIComponent(invoice.issuerId)}/sequence`, "GET", undefined, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        const match = res.data.find((s) => s.year === year);
        const nextNum = match?.nextNumber ?? 1;
        setNextPreview(`${prefix}/${year}/${String(nextNum).padStart(4, "0")}`);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [invoice.issuerId, invoice.issuer.numberPrefix, invoice.issueDate]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const payload = numberMode === "auto" ? { numberMode: "auto" } : { numberMode: "custom", number: customNumber.trim() };
      const res = await api<InvoiceDto>(`admin/invoices/${invoice.id}/issue`, "POST", payload);
      notify(t("Invoice berhasil diterbitkan.", "Invoice issued."));
      onDone(res.data);
    } catch (reason) {
      setError(reason);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={t("Review & Terbitkan Invoice", "Review & Issue Invoice")} close={close}>
      {() => (
        <form onSubmit={submit} className="cms-dialog-form">
          <div className="cms-invoice-review-box">
            <dl className="cms-invoice-review-summary">
              <div><dt>{t("Penerbit", "Issuer")}</dt><dd>{invoice.issuer.name} ({invoice.issuer.docCode})</dd></div>
              <div><dt>{t("Pelanggan", "Customer")}</dt><dd>{invoice.customer.name}</dd></div>
              <div><dt>{t("Proyek", "Project")}</dt><dd>{invoice.projectName}</dd></div>
              <div><dt>{t("Terbit / Jatuh Tempo", "Issue / Due")}</dt><dd>{formatDateId(invoice.issueDate)} — {formatDateId(invoice.dueDate)}</dd></div>
              {bankLabel && <div><dt>{t("Rekening", "Bank Account")}</dt><dd>{bankLabel}</dd></div>}
              <div><dt>{t("Total", "Total")}</dt><dd><strong>{formatRupiah(invoice.total)}</strong></dd></div>
            </dl>
            <div className="cms-invoice-review-pdf">
              <a
                href={`/api/cms/admin/invoices/${encodeURIComponent(invoice.id)}/pdf`}
                target="_blank"
                rel="noreferrer"
                className="cms-button"
              >
                {t("Periksa Pratinjau PDF ↗", "Inspect PDF Preview ↗")}
              </a>
            </div>
          </div>

          <p className="cms-invoice-review-note">
            {t(
              "Setelah diterbitkan, invoice mendapat nomor resmi dan tidak dapat diubah lagi. Koreksi setelah terbit hanya dapat dilakukan melalui pembatalan.",
              "Once issued, this invoice receives an official number and can no longer be edited. Corrections after issuing require voiding the invoice.",
            )}
          </p>

          <label className="cms-invoice-radio">
            <input type="radio" name="numberMode" checked={numberMode === "auto"} onChange={() => setNumberMode("auto")} />
            <span>
              {t("Otomatis", "Automatic")}
              {nextPreview ? ` (${t("Nomor berikutnya:", "Next number:")} ${nextPreview})` : ""}
            </span>
          </label>
          <label className="cms-invoice-radio">
            <input type="radio" name="numberMode" checked={numberMode === "custom"} onChange={() => setNumberMode("custom")} />
            <span>{t("Nomor Custom", "Custom Number")}</span>
          </label>
          {numberMode === "custom" && (
            <label className="cms-field">
              <span>{t("Nomor Invoice *", "Invoice Number *")}</span>
              <input
                required
                maxLength={60}
                value={customNumber}
                onChange={(e) => setCustomNumber(e.target.value)}
                placeholder={nextPreview ?? `${invoice.issuer.numberPrefix || "INV"}/${invoice.issueDate.slice(0, 4)}/0001`}
              />
            </label>
          )}
          <Feedback error={error} />
          <div className="cms-dialog-actions">
            <button type="button" className="cms-button" onClick={close} disabled={busy}>{t("Batal", "Cancel")}</button>
            <PendingButton type="submit" className="cms-primary" pending={busy} pendingLabel={t("Menerbitkan…", "Issuing…")}>
              {t("Terbitkan", "Issue")}
            </PendingButton>
          </div>
        </form>
      )}
    </Modal>
  );
}

function PayDialog({
  invoice,
  close,
  onDone,
}: {
  invoice: Pick<InvoiceSummaryDto, "id" | "number" | "projectName" | "total">;
  close: () => void;
  onDone: (updated: InvoiceDto) => void;
}) {
  const { t } = useLanguage();
  const notify = useToast();
  const [paidAt, setPaidAt] = useState(todayIso());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const res = await api<InvoiceDto>(`admin/invoices/${invoice.id}/pay`, "POST", { paidAt });
      notify(t("Invoice ditandai lunas.", "Invoice marked as paid."));
      onDone(res.data);
    } catch (reason) {
      setError(reason);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={t("Tandai Lunas", "Mark as Paid")} close={close}>
      {() => (
        <form onSubmit={submit} className="cms-dialog-form">
          <p className="cms-invoice-review-note">
            <strong>{invoice.number ?? invoice.projectName}</strong> · {formatRupiah(invoice.total)}
          </p>
          <label className="cms-field">
            <span>{t("Tanggal Pembayaran *", "Payment Date *")}</span>
            <input type="date" required max={todayIso()} value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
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

function VoidDialog({ invoice, close, onDone }: { invoice: InvoiceDto; close: () => void; onDone: (updated: InvoiceDto) => void }) {
  const { t } = useLanguage();
  const notify = useToast();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const res = await api<InvoiceDto>(`admin/invoices/${invoice.id}/void`, "POST", { reason: reason.trim() });
      notify(t("Invoice dibatalkan.", "Invoice voided."));
      onDone(res.data);
    } catch (reasonErr) {
      setError(reasonErr);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={t("Batalkan Invoice", "Void Invoice")} close={close}>
      {() => (
        <form onSubmit={submit} className="cms-dialog-form">
          <label className="cms-field">
            <span>{t("Alasan Pembatalan *", "Void Reason *")}</span>
            <textarea required minLength={3} maxLength={300} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          <Feedback error={error} />
          <div className="cms-dialog-actions">
            <button type="button" className="cms-button" onClick={close} disabled={busy}>{t("Kembali", "Back")}</button>
            <PendingButton type="submit" className="cms-primary" pending={busy} pendingLabel={t("Membatalkan…", "Voiding…")}>
              {t("Batalkan Invoice", "Void Invoice")}
            </PendingButton>
          </div>
        </form>
      )}
    </Modal>
  );
}
