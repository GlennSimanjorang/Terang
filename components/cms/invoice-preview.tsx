"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "./core";
import { MediaThumbnail } from "./media";
import {
  INVOICE_DEFAULT_ACCENT,
  INVOICE_DEFAULT_PAPER,
  type InvoicePdfModel,
} from "@/lib/server/invoice-pdf-model";
import type { InvoiceStatus } from "@/lib/server/invoice-math";

const A4_WIDTH_PX = 794;

export function invoiceStatusLabel(status: InvoiceStatus, t: (id: string, en: string) => string): string {
  const labels: Record<InvoiceStatus, string> = {
    draft: t("Draf", "Draft"),
    issued: t("Terbit", "Issued"),
    paid: t("Lunas", "Paid"),
    void: t("Dibatalkan", "Voided"),
  };
  return labels[status];
}

export type InvoicePreviewMedia = {
  logoMediaId?: string | null;
  signatureMediaId?: string | null;
  footerMediaId?: string | null;
};

export function InvoicePreview({
  model,
  media,
  status,
  overdue,
  compactToolbar = false,
  onHidePreview,
}: {
  model: InvoicePdfModel;
  media?: InvoicePreviewMedia;
  status?: InvoiceStatus;
  overdue?: boolean;
  compactToolbar?: boolean;
  onHidePreview?: () => void;
}) {
  const { t } = useLanguage();
  const [zoomMode, setZoomMode] = useState<"fit" | "actual">("fit");
  const canvasRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLElement>(null);
  const [canvasWidth, setCanvasWidth] = useState(0);
  const [paperHeight, setPaperHeight] = useState(1123);

  useEffect(() => {
    const canvas = canvasRef.current;
    const paper = paperRef.current;
    if (!canvas || !paper || typeof ResizeObserver === "undefined") return;
    const update = () => {
      const style = window.getComputedStyle(canvas);
      const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      setCanvasWidth(Math.max(200, canvas.clientWidth - (Number.isFinite(padX) ? padX : 0)));
      setPaperHeight(Math.max(400, paper.offsetHeight));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(canvas);
    ro.observe(paper);
    return () => ro.disconnect();
  }, []);

  const scale = zoomMode === "actual"
    ? 1
    : canvasWidth > 0
      ? Math.min(1, canvasWidth / A4_WIDTH_PX)
      : 1;

  const accent = model.issuer.accentColor || INVOICE_DEFAULT_ACCENT;
  const paper = model.issuer.paperColor || INVOICE_DEFAULT_PAPER;
  const showQty = model.sections.some((s) => s.rows.some((r) => r.quantity.trim() !== ""));
  const showUnit = model.sections.some((s) => s.rows.some((r) => r.unit.trim() !== ""));

  return (
    <section className="cms-invoice-preview-pane" aria-label={t("Pratinjau Invoice", "Invoice Preview")}>
      {!compactToolbar && (
        <header className="cms-invoice-preview-head">
          <div className="cms-invoice-preview-title">
            <strong>{t("Pratinjau Dokumen", "Document Preview")}</strong>
            <span className="cms-invoice-preview-meta">
              A4 · {model.number}
              {status ? ` · ${invoiceStatusLabel(status, t)}` : ""}
              {overdue ? ` · ${t("Lewat jatuh tempo", "Overdue")}` : ""}
            </span>
          </div>
          <div className="cms-invoice-preview-controls">
            <div className="cms-invoice-zoom-switch" role="group" aria-label={t("Ukuran pratinjau", "Preview scale")}>
              <button
                type="button"
                aria-pressed={zoomMode === "fit"}
                onClick={() => setZoomMode("fit")}
              >
                {t("Sesuaikan", "Fit")}
              </button>
              <button
                type="button"
                aria-pressed={zoomMode === "actual"}
                onClick={() => setZoomMode("actual")}
              >
                100%
              </button>
            </div>
            {onHidePreview && (
              <button type="button" className="cms-button cms-invoice-preview-hide" onClick={onHidePreview}>
                {t("Sembunyikan", "Hide")}
              </button>
            )}
          </div>
        </header>
      )}

      <div ref={canvasRef} className="cms-invoice-canvas" data-zoom={zoomMode}>
        <div
          className="cms-invoice-paper-frame"
          style={{
            width: Math.round(A4_WIDTH_PX * scale),
            height: Math.round(paperHeight * scale),
          }}
        >
          <article
            ref={paperRef}
            className="cms-invoice-paper"
            style={{
              backgroundColor: paper,
              transform: `scale(${scale})`,
            }}
            aria-label={t("Tampilan kertas invoice", "Invoice paper sheet")}
          >
          {/* Header: Issuer Logo/Name + Document Metadata */}
          <div className="inv-doc-header">
            <div className="inv-doc-brand">
              {media?.logoMediaId ? (
                <MediaThumbnail
                  id={media.logoMediaId}
                  alt={model.issuer.name}
                  className="inv-doc-logo"
                />
              ) : (
                <div className="inv-doc-issuer-name">{model.issuer.name}</div>
              )}
            </div>
            <div className="inv-doc-meta">
              <div className="inv-doc-code">DOC / {model.docCode} / INV</div>
              <div className="inv-doc-number">{model.number}</div>
              <div className="inv-doc-dates">
                DATE {model.issueDate} &nbsp;|&nbsp; DUE {model.dueDate}
              </div>
            </div>
          </div>

          {/* Outline Display Title */}
          <div className="inv-doc-title" aria-hidden="true">INVOICE /</div>

          {/* Bill To & Project */}
          <div className="inv-doc-parties">
            <div>
              <div className="inv-doc-label">Bill to</div>
              <div className="inv-doc-party-name">{model.billTo.name}</div>
              {model.billTo.address && (
                <div className="inv-doc-party-detail">{model.billTo.address}</div>
              )}
            </div>
            <div>
              <div className="inv-doc-label">Project</div>
              <div className="inv-doc-party-name">{model.project.name}</div>
              {model.project.detail && (
                <div className="inv-doc-party-detail">{model.project.detail}</div>
              )}
            </div>
          </div>

          {/* Line Items Table */}
          <div className="inv-doc-table-wrap">
            <table className="inv-doc-table">
              <thead>
                <tr style={{ backgroundColor: accent }}>
                  <th className="col-no">No</th>
                  <th className="col-desc">Description</th>
                  {showQty && <th className="col-qty">Qty</th>}
                  {showUnit && <th className="col-unit">Unit</th>}
                  <th className="col-price">Unit Price</th>
                  <th className="col-amount">Amount</th>
                </tr>
              </thead>
              <tbody>
                {model.sections.map((section) => (
                  <SectionRows
                    key={`${section.numberLabel}-${section.title}`}
                    section={section}
                    showQty={showQty}
                    showUnit={showUnit}
                  />
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals Block */}
          <div className="inv-doc-totals-wrap">
            <div className="inv-doc-totals">
              <div className="inv-doc-subtotal">
                <span>Subtotal</span>
                <strong>{model.subtotal}</strong>
              </div>
              {model.discount && (
                <div className="inv-doc-adj">
                  <span>Discount</span>
                  <span>- {model.discount}</span>
                </div>
              )}
              {model.tax && (
                <div className="inv-doc-adj">
                  <span>Tax</span>
                  <span>{model.tax}</span>
                </div>
              )}
              <div className="inv-doc-grand-total" style={{ backgroundColor: accent }}>
                <span className="inv-doc-total-label">Total /</span>
                <strong>{model.total}</strong>
              </div>
            </div>
          </div>

          {/* Notes */}
          {model.notes && (
            <div className="inv-doc-notes">
              <div className="inv-doc-label">Notes</div>
              <p>{model.notes}</p>
            </div>
          )}

          {/* Payment Instruction & Signature */}
          <div className="inv-doc-payment-row">
            <div className="inv-doc-payment">
              <div className="inv-doc-payment-title">Payment Instruction /</div>
              <dl className="inv-doc-payment-list">
                <div>
                  <dt>Bank</dt>
                  <dd>{model.payment.bankName}</dd>
                </div>
                <div>
                  <dt>Account No</dt>
                  <dd>{model.payment.accountNumber}</dd>
                </div>
                <div>
                  <dt>Account Name</dt>
                  <dd>{model.payment.accountName}</dd>
                </div>
                <div>
                  <dt>Payment Due</dt>
                  <dd>{model.payment.dueDate}</dd>
                </div>
                {model.issuer.contactPhone && (
                  <div>
                    <dt>For Info</dt>
                    <dd>{model.issuer.contactPhone}</dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="inv-doc-signature">
              <div className="inv-doc-sig-box">
                {media?.signatureMediaId && (
                  <MediaThumbnail
                    id={media.signatureMediaId}
                    alt={model.issuer.name}
                    className="inv-doc-sig-img"
                  />
                )}
              </div>
              <div className="inv-doc-sig-line">{model.issuer.name}</div>
            </div>
          </div>

          {/* Footer */}
          {(media?.footerMediaId || model.issuer.tagline || model.issuer.website) && (
            <footer className="inv-doc-footer">
              <div>
                {media?.footerMediaId ? (
                  <MediaThumbnail
                    id={media.footerMediaId}
                    alt={model.issuer.tagline ?? model.issuer.name}
                    className="inv-doc-footer-img"
                  />
                ) : model.issuer.tagline ? (
                  <strong>{model.issuer.tagline}</strong>
                ) : null}
              </div>
              {model.issuer.website && (
                <span className="inv-doc-website">{model.issuer.website}</span>
              )}
            </footer>
          )}
          </article>
        </div>
      </div>
    </section>
  );
}

function SectionRows({
  section,
  showQty,
  showUnit,
}: {
  section: InvoicePdfModel["sections"][number];
  showQty: boolean;
  showUnit: boolean;
}) {
  const titleSpan = 3 + (showQty ? 1 : 0) + (showUnit ? 1 : 0);
  return (
    <>
      <tr className="inv-doc-section-row">
        <td className="col-no">{section.numberLabel}</td>
        <td colSpan={titleSpan}>{section.title}</td>
      </tr>
      {section.rows.map((row, idx) => (
        <tr key={idx} className="inv-doc-item-row">
          <td className="col-no" />
          <td className="col-desc">{row.description}</td>
          {showQty && <td className="col-qty">{row.quantity}</td>}
          {showUnit && <td className="col-unit">{row.unit}</td>}
          <td className="col-price">{row.unitPrice}</td>
          <td className="col-amount">{row.amount}</td>
        </tr>
      ))}
    </>
  );
}
