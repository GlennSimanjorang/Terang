"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { useLanguage } from "./core";
import { MediaThumbnail } from "./media";
import {
  INVOICE_DEFAULT_ACCENT,
  INVOICE_DEFAULT_PAPER,
  type InvoicePdfModel,
} from "@/lib/server/invoice-pdf-model";
import type { InvoiceStatus } from "@/lib/server/invoice-math";

// The sheet is laid out in PDF points (A4 = 595 x 842), 1pt = 1 CSS px, so every
// number in invoice-workspace.css matches lib/server/invoice-pdf.ts. "100%" is
// the physical A4 size at 96dpi (794px wide), i.e. a 4/3 scale of the sheet.
const PAPER_WIDTH = 595;
const PAPER_MIN_HEIGHT = 842;
const ACTUAL_SCALE = 794 / PAPER_WIDTH;
// Never shrink the sheet below this when fitting; a narrower pane scrolls
// horizontally instead, so body text stays at least ~7.5px on screen.
const MIN_FIT_SCALE = 0.8;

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
  onLogoResize,
  onFooterResize,
}: {
  model: InvoicePdfModel;
  media?: InvoicePreviewMedia;
  status?: InvoiceStatus;
  overdue?: boolean;
  compactToolbar?: boolean;
  onHidePreview?: () => void;
  /** When provided, the logo gets a drag handle that reports the new size in PDF points. */
  onLogoResize?: (width: number, height: number) => void;
  /** When provided, the footer image gets a drag handle that reports the new size in PDF points. */
  onFooterResize?: (width: number, height: number) => void;
}) {
  const { t } = useLanguage();
  const [zoomMode, setZoomMode] = useState<"fit" | "actual">("fit");
  const [draggingLogo, setDraggingLogo] = useState(false);
  const [draggingFooter, setDraggingFooter] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLElement>(null);
  const [canvasWidth, setCanvasWidth] = useState(0);
  const [paperHeight, setPaperHeight] = useState(PAPER_MIN_HEIGHT);

  useEffect(() => {
    const canvas = canvasRef.current;
    const paper = paperRef.current;
    if (!canvas || !paper || typeof ResizeObserver === "undefined") return;
    const update = () => {
      const style = window.getComputedStyle(canvas);
      const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      setCanvasWidth(Math.max(200, canvas.clientWidth - (Number.isFinite(padX) ? padX : 0)));
      setPaperHeight(Math.max(PAPER_MIN_HEIGHT, paper.offsetHeight));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(canvas);
    ro.observe(paper);
    return () => ro.disconnect();
  }, []);

  const scale = zoomMode === "actual"
    ? ACTUAL_SCALE
    : canvasWidth > 0
      ? Math.min(ACTUAL_SCALE, Math.max(MIN_FIT_SCALE, canvasWidth / PAPER_WIDTH))
      : ACTUAL_SCALE;

  const accent = model.issuer.accentColor || INVOICE_DEFAULT_ACCENT;
  const paper = model.issuer.paperColor || INVOICE_DEFAULT_PAPER;
  // Same rules as the PDF: Qty / Unit appear only when used; Unit Price only next to a quantity.
  const showQty = model.sections.some((s) => s.rows.some((r) => r.quantity.trim() !== ""));
  const showUnit = model.sections.some((s) => s.rows.some((r) => r.unit.trim() !== ""));
  const showPrice = showQty;

  function resizeLogoBy(factor: number) {
    if (!onLogoResize) return;
    const startW = model.issuer.logoWidth;
    const startH = model.issuer.logoHeight;
    const minFactor = Math.max(40 / startW, 16 / startH);
    const maxFactor = Math.min(340 / startW, 120 / startH);
    const clamped = Math.min(maxFactor, Math.max(minFactor, factor));
    onLogoResize(
      Math.min(340, Math.max(40, Math.round(startW * clamped))),
      Math.min(120, Math.max(16, Math.round(startH * clamped))),
    );
  }

  function startLogoDrag(event: ReactPointerEvent<HTMLButtonElement>, axis: "x" | "y") {
    if (!onLogoResize) return;
    event.preventDefault();
    event.stopPropagation();
    const startW = model.issuer.logoWidth;
    const startH = model.issuer.logoHeight;
    const startX = event.clientX;
    const startY = event.clientY;
    const minFactor = Math.max(40 / startW, 16 / startH);
    const maxFactor = Math.min(340 / startW, 120 / startH);
    setDraggingLogo(true);
    const onMove = (moveEvent: PointerEvent) => {
      // Screen pixels -> sheet points (1pt = 1 CSS px before the preview scale).
      const dx = (moveEvent.clientX - startX) / scale;
      const dy = (moveEvent.clientY - startY) / scale;
      // Each arrow drives its own axis but keeps the logo proportional.
      const raw = axis === "x" ? 1 + dx / startW : 1 + dy / startH;
      const factor = Math.min(maxFactor, Math.max(minFactor, raw));
      onLogoResize(
        Math.min(340, Math.max(40, Math.round(startW * factor))),
        Math.min(120, Math.max(16, Math.round(startH * factor))),
      );
    };
    const onUp = () => {
      setDraggingLogo(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function handleLogoKeyDown(event: KeyboardEvent<HTMLButtonElement>, axis: "x" | "y") {
    const grow = axis === "x" ? "ArrowRight" : "ArrowDown";
    const shrink = axis === "x" ? "ArrowLeft" : "ArrowUp";
    if (event.key === grow) {
      event.preventDefault();
      resizeLogoBy(1.05);
    } else if (event.key === shrink) {
      event.preventDefault();
      resizeLogoBy(0.95);
    }
  }

  function resizeFooterBy(factor: number) {
    if (!onFooterResize) return;
    const startW = model.issuer.footerWidth;
    const startH = model.issuer.footerHeight;
    const minFactor = Math.max(40 / startW, 16 / startH);
    const maxFactor = Math.min(340 / startW, 80 / startH);
    const clamped = Math.min(maxFactor, Math.max(minFactor, factor));
    onFooterResize(
      Math.min(340, Math.max(40, Math.round(startW * clamped))),
      Math.min(80, Math.max(16, Math.round(startH * clamped))),
    );
  }

  function startFooterDrag(event: ReactPointerEvent<HTMLButtonElement>, axis: "x" | "y") {
    if (!onFooterResize) return;
    event.preventDefault();
    event.stopPropagation();
    const startW = model.issuer.footerWidth;
    const startH = model.issuer.footerHeight;
    const startX = event.clientX;
    const startY = event.clientY;
    const minFactor = Math.max(40 / startW, 16 / startH);
    const maxFactor = Math.min(340 / startW, 80 / startH);
    setDraggingFooter(true);
    const onMove = (moveEvent: PointerEvent) => {
      const dx = (moveEvent.clientX - startX) / scale;
      const dy = (moveEvent.clientY - startY) / scale;
      const raw = axis === "x" ? 1 + dx / startW : 1 + dy / startH;
      const factor = Math.min(maxFactor, Math.max(minFactor, raw));
      onFooterResize(
        Math.min(340, Math.max(40, Math.round(startW * factor))),
        Math.min(80, Math.max(16, Math.round(startH * factor))),
      );
    };
    const onUp = () => {
      setDraggingFooter(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function handleFooterKeyDown(event: KeyboardEvent<HTMLButtonElement>, axis: "x" | "y") {
    const grow = axis === "x" ? "ArrowRight" : "ArrowDown";
    const shrink = axis === "x" ? "ArrowLeft" : "ArrowUp";
    if (event.key === grow) {
      event.preventDefault();
      resizeFooterBy(1.05);
    } else if (event.key === shrink) {
      event.preventDefault();
      resizeFooterBy(0.95);
    }
  }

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
            width: Math.round(PAPER_WIDTH * scale),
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
                <div className="inv-doc-logo-wrap" data-dragging={draggingLogo || undefined}>
                  <MediaThumbnail
                    id={media.logoMediaId}
                    alt={model.issuer.name}
                    className="inv-doc-logo"
                    style={{ maxWidth: model.issuer.logoWidth, maxHeight: model.issuer.logoHeight }}
                  />
                  {onLogoResize && (
                    <>
                      <button
                        type="button"
                        className="inv-doc-resize-handle inv-doc-resize-handle-x"
                        aria-label={t(
                          `Ubah lebar logo, sekarang ${model.issuer.logoWidth} × ${model.issuer.logoHeight} pt`,
                          `Resize logo width, currently ${model.issuer.logoWidth} × ${model.issuer.logoHeight} pt`,
                        )}
                        title={t("Tarik ke samping untuk mengubah ukuran logo", "Drag sideways to resize the logo")}
                        onPointerDown={(event) => startLogoDrag(event, "x")}
                        onKeyDown={(event) => handleLogoKeyDown(event, "x")}
                      >
                        <span aria-hidden="true">↔</span>
                      </button>
                      <button
                        type="button"
                        className="inv-doc-resize-handle inv-doc-resize-handle-y"
                        aria-label={t(
                          `Ubah tinggi logo, sekarang ${model.issuer.logoWidth} × ${model.issuer.logoHeight} pt`,
                          `Resize logo height, currently ${model.issuer.logoWidth} × ${model.issuer.logoHeight} pt`,
                        )}
                        title={t("Tarik ke bawah untuk mengubah ukuran logo", "Drag down to resize the logo")}
                        onPointerDown={(event) => startLogoDrag(event, "y")}
                        onKeyDown={(event) => handleLogoKeyDown(event, "y")}
                      >
                        <span aria-hidden="true">↕</span>
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <div className="inv-doc-issuer-name">{model.issuer.name}</div>
              )}
            </div>
            <div className="inv-doc-meta">
              <div className="inv-doc-code">DOC / {model.docCode} / INV</div>
              <div className="inv-doc-number">NO. {model.number}</div>
              <div className="inv-doc-dates">DATE. {model.issueDate}</div>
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

          {/* Line Items Table (header band is full-bleed) */}
          <div className="inv-doc-table-wrap">
            <table className="inv-doc-table">
              <thead>
                <tr style={{ backgroundColor: accent }}>
                  <th className="col-no">No</th>
                  <th className="col-desc">Description</th>
                  {showQty && <th className="col-qty">Qty</th>}
                  {showUnit && <th className="col-unit">Unit</th>}
                  {showPrice && <th className="col-price">Unit Price</th>}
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
                    showPrice={showPrice}
                  />
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals: full-bleed grey band, accent block only behind "TOTAL /" */}
          <div className="inv-doc-totals-band">
            <div className="inv-doc-totals">
              <div className="inv-doc-subtotal">
                <span>SUBTOTAL</span>
                <strong>{model.subtotal}</strong>
              </div>
              {model.discount && (
                <div className="inv-doc-adj">
                  <span>DISCOUNT</span>
                  <span>- {model.discount}</span>
                </div>
              )}
              {model.tax && (
                <div className="inv-doc-adj">
                  <span>TAX</span>
                  <span>{model.tax}</span>
                </div>
              )}
              <div className="inv-doc-grand-row">
                <span className="inv-doc-total-label" style={{ backgroundColor: accent }}>TOTAL /</span>
                <strong className="inv-doc-total-value">{model.total}</strong>
              </div>
            </div>
          </div>

          {/* Notes */}
          {model.notes && (
            <div className="inv-doc-notes">
              <div className="inv-doc-notes-label">NOTES</div>
              <p>{model.notes}</p>
            </div>
          )}

          {/* Payment Instruction & Signature */}
          <div className="inv-doc-payment-row">
            <div className="inv-doc-payment">
              <div className="inv-doc-payment-title">PAYMENT INSTRUCTION /</div>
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
                  <div className="inv-doc-payment-info">
                    <dt>For Info</dt>
                    <dd>{model.issuer.contactPhone}</dd>
                  </div>
                )}
              </dl>
            </div>

            {media?.signatureMediaId && (
              <div className="inv-doc-signature">
                <MediaThumbnail
                  id={media.signatureMediaId}
                  alt={model.issuer.name}
                  className="inv-doc-sig-img"
                />
              </div>
            )}
          </div>

          {/* Footer: centred logo, website bottom-right */}
          {(media?.footerMediaId || model.issuer.tagline || model.issuer.website) && (
            <footer className="inv-doc-footer">
              {media?.footerMediaId ? (
                <div className="inv-doc-footer-wrap" data-dragging={draggingFooter || undefined}>
                  <MediaThumbnail
                    id={media.footerMediaId}
                    alt={model.issuer.tagline ?? model.issuer.name}
                    className="inv-doc-footer-img"
                    style={{ maxWidth: model.issuer.footerWidth, maxHeight: model.issuer.footerHeight }}
                  />
                  {onFooterResize && (
                    <>
                      <button
                        type="button"
                        className="inv-doc-resize-handle inv-doc-resize-handle-x"
                        aria-label={t(
                          `Ubah lebar footer, sekarang ${model.issuer.footerWidth} × ${model.issuer.footerHeight} pt`,
                          `Resize footer width, currently ${model.issuer.footerWidth} × ${model.issuer.footerHeight} pt`,
                        )}
                        title={t("Tarik ke samping untuk mengubah ukuran footer", "Drag sideways to resize the footer")}
                        onPointerDown={(event) => startFooterDrag(event, "x")}
                        onKeyDown={(event) => handleFooterKeyDown(event, "x")}
                      >
                        <span aria-hidden="true">↔</span>
                      </button>
                      <button
                        type="button"
                        className="inv-doc-resize-handle inv-doc-resize-handle-y"
                        aria-label={t(
                          `Ubah tinggi footer, sekarang ${model.issuer.footerWidth} × ${model.issuer.footerHeight} pt`,
                          `Resize footer height, currently ${model.issuer.footerWidth} × ${model.issuer.footerHeight} pt`,
                        )}
                        title={t("Tarik ke bawah untuk mengubah ukuran footer", "Drag down to resize the footer")}
                        onPointerDown={(event) => startFooterDrag(event, "y")}
                        onKeyDown={(event) => handleFooterKeyDown(event, "y")}
                      >
                        <span aria-hidden="true">↕</span>
                      </button>
                    </>
                  )}
                </div>
              ) : model.issuer.tagline ? (
                <strong className="inv-doc-footer-tagline">{model.issuer.tagline}</strong>
              ) : (
                <span />
              )}
              {model.issuer.website && (
                <span className="inv-doc-website">{model.issuer.website.toUpperCase()}</span>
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
  showPrice,
}: {
  section: InvoicePdfModel["sections"][number];
  showQty: boolean;
  showUnit: boolean;
  showPrice: boolean;
}) {
  const titleSpan = 3 + (showQty ? 1 : 0) + (showUnit ? 1 : 0) + (showPrice ? 1 : 0) - 1;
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
          {showPrice && <td className="col-price">{row.unitPrice}</td>}
          <td className="col-amount">{row.amount}</td>
        </tr>
      ))}
    </>
  );
}
