"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { useLanguage } from "./core";
import { MediaThumbnail } from "./media";
import {
  INVOICE_DEFAULT_ACCENT,
  INVOICE_DEFAULT_PAPER,
  type InvoicePdfModel,
} from "@/lib/server/invoice-pdf-model";
import { TERANG_STATIC_ASSETS, TERANG_TERMS_SECTIONS } from "@/lib/server/invoice-templates";

const PAPER_WIDTH = 595;
const PAPER_MIN_HEIGHT = 842;
const ACTUAL_SCALE = 794 / PAPER_WIDTH;
const MIN_FIT_SCALE = 0.8;

export type InvoicePreviewMedia = {
  logoMediaId?: string | null;
  signatureMediaId?: string | null;
  footerMediaId?: string | null;
};

export function InvoicePreview({
  model,
  media,
  compactToolbar = false,
  onHidePreview,
  onLogoResize,
  onFooterResize,
}: {
  model: InvoicePdfModel;
  media?: InvoicePreviewMedia;
  compactToolbar?: boolean;
  onHidePreview?: () => void;
  onLogoResize?: (width: number, height: number) => void;
  onFooterResize?: (width: number, height: number) => void;
}) {
  const { t } = useLanguage();
  const [zoomMode, setZoomMode] = useState<"fit" | "actual">("fit");
  const canvasRef = useRef<HTMLDivElement>(null);
  const [canvasWidth, setCanvasWidth] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === "undefined") return;
    const update = () => {
      const style = window.getComputedStyle(canvas);
      const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      setCanvasWidth(Math.max(200, canvas.clientWidth - (Number.isFinite(padX) ? padX : 0)));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  const scale = zoomMode === "actual"
    ? ACTUAL_SCALE
    : canvasWidth > 0
      ? Math.min(ACTUAL_SCALE, Math.max(MIN_FIT_SCALE, canvasWidth / PAPER_WIDTH))
      : ACTUAL_SCALE;

  const isTerang = model.templateKey === "terang";
  const pageCountLabel = isTerang ? t("3 halaman", "3 pages") : "A4";

  return (
    <section className="cms-invoice-preview-pane" aria-label={t("Pratinjau Invoice", "Invoice Preview")}>
      {!compactToolbar && (
        <header className="cms-invoice-preview-head">
          <div className="cms-invoice-preview-title">
            <strong>{t("Pratinjau Dokumen", "Document Preview")}</strong>
            <span className="cms-invoice-preview-meta">
              {isTerang ? "TERANG" : "PARATAXIS"} · {pageCountLabel} · {model.number}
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
        {isTerang ? (
          <TerangPagesPreview model={model} media={media} scale={scale} />
        ) : (
          <ParataxisPreview
            model={model}
            media={media}
            scale={scale}
            onLogoResize={onLogoResize}
            onFooterResize={onFooterResize}
          />
        )}
      </div>
    </section>
  );
}

function TerangPageShell({
  title,
  pageNumber,
  totalPages,
  issueDate,
  issuerName,
  media,
  scale,
  children,
}: {
  title: string;
  pageNumber: number;
  totalPages: number;
  issueDate: string;
  issuerName: string;
  media?: InvoicePreviewMedia;
  scale: number;
  children: React.ReactNode;
}) {
  return (
    <div
      className="cms-invoice-paper-frame"
      style={{
        width: Math.round(PAPER_WIDTH * scale),
        height: Math.round(PAPER_MIN_HEIGHT * scale),
      }}
    >
      <article
        className="cms-invoice-paper inv-trg-sheet"
        style={{ transform: `scale(${scale})` }}
        aria-label={`${title} (${pageNumber}/${totalPages})`}
      >
        <header className="inv-trg-header">
          <div className="inv-trg-logo-slot">
            {media?.logoMediaId ? (
              <MediaThumbnail id={media.logoMediaId} alt={issuerName} className="inv-trg-logo" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={TERANG_STATIC_ASSETS.logoUrl} alt={issuerName} className="inv-trg-logo" />
            )}
          </div>
        </header>

        <div className="inv-trg-page-title-row">
          <div className="inv-trg-page-title">{title}</div>
        </div>

        <div className={`inv-trg-body inv-trg-body-${title.toLowerCase().replaceAll(" ", "-")}`}>{children}</div>

        <footer className="inv-trg-footer">
          <div className="inv-trg-footer-rule" />
          <div className="inv-trg-footer-meta">
            <span className="inv-trg-footer-date">{issueDate}</span>
            <span className="inv-trg-footer-page">{pageNumber}</span>
          </div>
        </footer>
      </article>
    </div>
  );
}

function TerangPagesPreview({
  model,
  media,
  scale,
}: {
  model: InvoicePdfModel;
  media?: InvoicePreviewMedia;
  scale: number;
}) {
  const allRows = model.sections.flatMap((section) => section.rows);
  const cityDate = [model.issuer.signatoryCity, model.issueDateLong].filter(Boolean).join(", ");

  return (
    <div className="inv-trg-stack">
      {/* Page 1: Invoice */}
      <TerangPageShell
        title="INVOICE"
        pageNumber={1}
        totalPages={3}
        issueDate={model.issueDateFooter}
        issuerName={model.issuer.name}
        media={media}
        scale={scale}
      >
        <div className="inv-trg-ref-block">
          <div><span>Ref:</span><span>{model.number}</span></div>
          <div><span>Date:</span><span>{model.issueDate}</span></div>
          <div><span>Tgl Jatuh Tempo:</span><strong className="inv-trg-due-date">{model.dueDate}</strong></div>
        </div>

        <div className="inv-trg-parties">
          <div>
            <div className="inv-trg-party-label">From:</div>
            <div className="inv-trg-party-name">{model.issuer.name}</div>
            {model.issuer.ownerName && <div><strong>{model.issuer.ownerName.toUpperCase()}</strong></div>}
            {model.issuer.address && <div className="inv-trg-preline inv-trg-party-gap">{model.issuer.address}</div>}
            {model.issuer.email && <div className="inv-trg-email inv-trg-party-gap">{model.issuer.email}</div>}
            {model.issuer.contactPhone && <div><strong>{model.issuer.contactPhone}</strong></div>}
          </div>
          <div>
            <div className="inv-trg-party-label">To:</div>
            <div className="inv-trg-party-name">{(model.billTo.name || "—").toUpperCase()}</div>
            {model.billTo.contactName && <div><strong>{model.billTo.contactName.toUpperCase()}</strong></div>}
            {model.billTo.address && <div className="inv-trg-preline inv-trg-party-gap">{model.billTo.address}</div>}
            {model.billTo.phone && <div className="inv-trg-party-gap"><strong>{model.billTo.phone}</strong></div>}
          </div>
        </div>

        <div className="inv-trg-event">
          <div className="inv-trg-event-name">{model.project.name.toUpperCase()}</div>
          {model.project.venue && <div className="inv-trg-event-venue">{model.project.venue.toUpperCase()}</div>}
          {model.project.date && <div className="inv-trg-event-date">{model.project.date.toUpperCase()}</div>}
        </div>

        <div className="inv-trg-table-wrap">
          <table className="inv-trg-table">
            <thead>
              <tr>
                <th className="col-item">Item</th>
                <th className="col-qty">Qty<span className="inv-trg-sublabel">Unit</span></th>
                <th className="col-freq">Freq<span className="inv-trg-sublabel">St</span></th>
                <th className="col-price">Unit Price</th>
                <th className="col-total">Total</th>
              </tr>
            </thead>
            <tbody>
              {allRows.map((row, idx) => (
                <tr key={idx}>
                  <td className="col-item inv-trg-preline"><strong>{row.description}</strong></td>
                  <td className="col-qty">{[row.quantity, row.unit].filter(Boolean).join(" ") || "—"}</td>
                  <td className="col-freq">{[row.freq, row.freqUnit].filter(Boolean).join(" ") || "—"}</td>
                  <td className="col-price">{row.unitPrice}</td>
                  <td className="col-total">{row.amount}</td>
                </tr>
              ))}
              {model.itemCount > 1 && (
                <tr className="inv-trg-grand-row">
                  <td colSpan={3} />
                  <td className="inv-trg-grand-label">TOTAL</td>
                  <td className="inv-trg-grand-value">{model.total}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="inv-trg-bottom">
          <div className="inv-trg-payment">
            <div className="inv-trg-italic inv-trg-pay-gap">Make all checks payable to:</div>
            <div><strong>{model.payment.bankName.toUpperCase()} :</strong></div>
            <div><strong>{model.payment.accountNumber}</strong></div>
            <div><strong>A/N {model.payment.accountName.toUpperCase()}</strong></div>

            {(model.issuer.contactName || model.issuer.contactPhone || model.issuer.contactEmail) && (
              <div className="inv-trg-contact">
                <div className="inv-trg-italic">If you have any questions concerning this invoice</div>
                <div className="inv-trg-italic">Contact :</div>
                <div>
                  {[model.issuer.contactName, model.issuer.contactPhone].filter(Boolean).join(" ")}
                  {(model.issuer.contactName || model.issuer.contactPhone) && model.issuer.contactEmail ? ", " : ""}
                  {model.issuer.contactEmail && <span className="inv-trg-email">{model.issuer.contactEmail}</span>}
                </div>
              </div>
            )}
          </div>

          <div className="inv-trg-sign">
            <div>{cityDate}</div>
            <div className="inv-trg-sig-box">
              {media?.signatureMediaId ? (
                <MediaThumbnail id={media.signatureMediaId} alt={model.issuer.signatoryName ?? model.issuer.name} className="inv-trg-sig-img" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={TERANG_STATIC_ASSETS.signatureUrl} alt={model.issuer.signatoryName ?? model.issuer.name} className="inv-trg-sig-img" />
              )}
            </div>
            {model.issuer.signatoryName && <strong>{model.issuer.signatoryName}</strong>}
          </div>
        </div>
      </TerangPageShell>

      {/* Page 2: Specification */}
      <TerangPageShell
        title="SPECIFICATION"
        pageNumber={2}
        totalPages={3}
        issueDate={model.issueDateFooter}
        issuerName={model.issuer.name}
        media={media}
        scale={scale}
      >
        <div className="inv-trg-spec-wrap">
          <table className="inv-trg-spec-table">
            <colgroup>
              <col className="inv-trg-spec-col-category" />
              <col className="inv-trg-spec-col-name" />
              <col className="inv-trg-spec-col-qty" />
              <col className="inv-trg-spec-col-unit" />
              <col className="inv-trg-spec-col-freq" />
              <col className="inv-trg-spec-col-freq-unit" />
            </colgroup>
            <thead>
              <tr>
                <th>Kategori</th>
                <th>Nama Alat</th>
                <th>Qty</th>
                <th>Unit</th>
                <th>Frq</th>
                <th>St</th>
              </tr>
            </thead>
            <tbody>
              {model.specs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="inv-trg-spec-empty">Belum ada daftar spesifikasi alat.</td>
                </tr>
              ) : (
                model.specs.map((group) =>
                  group.rows.map((row, rIdx) => (
                    <tr key={`${group.category}-${rIdx}`}>
                      {rIdx === 0 && (
                        <td rowSpan={group.rows.length} className="inv-trg-spec-cat">
                          {group.category.toUpperCase()}
                        </td>
                      )}
                      <td>{row.name}</td>
                      <td className="inv-trg-center">{row.quantity || "—"}</td>
                      <td className="inv-trg-center">{row.unit || "—"}</td>
                      <td className="inv-trg-center">{row.freq || "—"}</td>
                      <td className="inv-trg-center">{row.freqUnit || "—"}</td>
                    </tr>
                  )),
                )
              )}
            </tbody>
          </table>
          <div className="inv-trg-closing">THANK YOU FOR YOUR BUSINESS!</div>
        </div>
      </TerangPageShell>

      {/* Page 3: Syarat dan Ketentuan */}
      <TerangPageShell
        title="SYARAT DAN KETENTUAN"
        pageNumber={3}
        totalPages={3}
        issueDate={model.issueDateFooter}
        issuerName={model.issuer.name}
        media={media}
        scale={scale}
      >
        <div className="inv-trg-terms">
          {TERANG_TERMS_SECTIONS.map((section) => (
            <div key={section.number} className="inv-trg-term-block">
              <div className="inv-trg-term-head">
                <span>{section.number}.</span>
                <strong>{section.title}</strong>
              </div>
              {section.items.map((line, i) => (
                <p
                  key={i}
                  className={`inv-trg-term-line${/^\d+\.\d+\./.test(line) ? " inv-trg-term-line-sub" : ""}`}
                >{line}</p>
              ))}
            </div>
          ))}
        </div>
      </TerangPageShell>
    </div>
  );
}

function ParataxisPreview({
  model,
  media,
  scale,
  onLogoResize,
  onFooterResize,
}: {
  model: InvoicePdfModel;
  media?: InvoicePreviewMedia;
  scale: number;
  onLogoResize?: (width: number, height: number) => void;
  onFooterResize?: (width: number, height: number) => void;
}) {
  const { t } = useLanguage();
  const [draggingLogo, setDraggingLogo] = useState(false);
  const [draggingFooter, setDraggingFooter] = useState(false);
  const paperRef = useRef<HTMLElement>(null);
  const [paperHeight, setPaperHeight] = useState(PAPER_MIN_HEIGHT);

  useEffect(() => {
    const paper = paperRef.current;
    if (!paper || typeof ResizeObserver === "undefined") return;
    const update = () => setPaperHeight(Math.max(PAPER_MIN_HEIGHT, paper.offsetHeight));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(paper);
    return () => ro.disconnect();
  }, []);

  const accent = model.issuer.accentColor || INVOICE_DEFAULT_ACCENT;
  const paper = model.issuer.paperColor || INVOICE_DEFAULT_PAPER;
  const showQty = model.sections.some((s) => s.rows.some((r) => r.quantity.trim() !== ""));
  const showUnit = model.sections.some((s) => s.rows.some((r) => r.unit.trim() !== ""));
  const showFreq = model.sections.some((s) => s.rows.some((r) => r.freq.trim() !== ""));
  const showPrice = model.pricingMode === "ITEM";

  function resizeBy(kind: "logo" | "footer", factor: number) {
    const cb = kind === "logo" ? onLogoResize : onFooterResize;
    if (!cb) return;
    const startW = kind === "logo" ? model.issuer.logoWidth : model.issuer.footerWidth;
    const startH = kind === "logo" ? model.issuer.logoHeight : model.issuer.footerHeight;
    const maxH = kind === "logo" ? 120 : 80;
    const minFactor = Math.max(40 / startW, 16 / startH);
    const maxFactor = Math.min(340 / startW, maxH / startH);
    const clamped = Math.min(maxFactor, Math.max(minFactor, factor));
    cb(
      Math.min(340, Math.max(40, Math.round(startW * clamped))),
      Math.min(maxH, Math.max(16, Math.round(startH * clamped))),
    );
  }

  function startDrag(kind: "logo" | "footer", event: ReactPointerEvent<HTMLButtonElement>, axis: "x" | "y") {
    const cb = kind === "logo" ? onLogoResize : onFooterResize;
    if (!cb) return;
    event.preventDefault();
    event.stopPropagation();
    const startW = kind === "logo" ? model.issuer.logoWidth : model.issuer.footerWidth;
    const startH = kind === "logo" ? model.issuer.logoHeight : model.issuer.footerHeight;
    const maxH = kind === "logo" ? 120 : 80;
    const startX = event.clientX;
    const startY = event.clientY;
    const minFactor = Math.max(40 / startW, 16 / startH);
    const maxFactor = Math.min(340 / startW, maxH / startH);
    if (kind === "logo") setDraggingLogo(true);
    else setDraggingFooter(true);
    const onMove = (moveEvent: PointerEvent) => {
      const dx = (moveEvent.clientX - startX) / scale;
      const dy = (moveEvent.clientY - startY) / scale;
      const raw = axis === "x" ? 1 + dx / startW : 1 + dy / startH;
      const factor = Math.min(maxFactor, Math.max(minFactor, raw));
      cb(
        Math.min(340, Math.max(40, Math.round(startW * factor))),
        Math.min(maxH, Math.max(16, Math.round(startH * factor))),
      );
    };
    const onUp = () => {
      if (kind === "logo") setDraggingLogo(false);
      else setDraggingFooter(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function handleKeyDown(kind: "logo" | "footer", event: KeyboardEvent<HTMLButtonElement>, axis: "x" | "y") {
    const grow = axis === "x" ? "ArrowRight" : "ArrowDown";
    const shrink = axis === "x" ? "ArrowLeft" : "ArrowUp";
    if (event.key === grow) {
      event.preventDefault();
      resizeBy(kind, 1.05);
    } else if (event.key === shrink) {
      event.preventDefault();
      resizeBy(kind, 0.95);
    }
  }

  return (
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
                      aria-label={t("Ubah lebar logo", "Resize logo width")}
                      onPointerDown={(e) => startDrag("logo", e, "x")}
                      onKeyDown={(e) => handleKeyDown("logo", e, "x")}
                    >
                      <span aria-hidden="true">↔</span>
                    </button>
                    <button
                      type="button"
                      className="inv-doc-resize-handle inv-doc-resize-handle-y"
                      aria-label={t("Ubah tinggi logo", "Resize logo height")}
                      onPointerDown={(e) => startDrag("logo", e, "y")}
                      onKeyDown={(e) => handleKeyDown("logo", e, "y")}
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

        <div className="inv-doc-title" aria-hidden="true">INVOICE /</div>

        <div className="inv-doc-parties">
          <div>
            <div className="inv-doc-label">Bill to</div>
            <div className="inv-doc-party-name">{model.billTo.name}</div>
            {model.billTo.contactName && <div className="inv-doc-party-detail">{model.billTo.contactName}</div>}
            {model.billTo.address && <div className="inv-doc-party-detail">{model.billTo.address}</div>}
            {model.billTo.phone && <div className="inv-doc-party-detail">{model.billTo.phone}</div>}
          </div>
          <div>
            <div className="inv-doc-label">Project</div>
            <div className="inv-doc-party-name">{model.project.name}</div>
            {model.project.detail && <div className="inv-doc-party-detail">{model.project.detail}</div>}
          </div>
        </div>

        <div className="inv-doc-table-wrap">
          <table className="inv-doc-table">
            <thead>
              <tr style={{ backgroundColor: accent }}>
                <th className="col-no">No</th>
                <th className="col-desc">Description</th>
                {showQty && <th className="col-qty">Qty</th>}
                {showUnit && <th className="col-unit">Unit</th>}
                {showFreq && <th className="col-qty">Freq</th>}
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
                  showFreq={showFreq}
                  showPrice={showPrice}
                />
              ))}
            </tbody>
          </table>
        </div>

        <div className="inv-doc-totals-band">
          <div className="inv-doc-totals">
            <div className="inv-doc-subtotal">
              <span>{model.pricingMode === "PACKAGE" ? "PACKAGE" : "SUBTOTAL"}</span>
              <strong>{model.subtotal}</strong>
            </div>
            {model.tax && <div className="inv-doc-subtotal"><span>{model.vatLabel}</span><strong>{model.tax}</strong></div>}
            {model.discount && (
              <div className="inv-doc-adj">
                <span>DISCOUNT</span>
                <span>- {model.discount}</span>
              </div>
            )}
            <div className="inv-doc-grand-row">
              <span className="inv-doc-total-label" style={{ backgroundColor: accent }}>TOTAL /</span>
              <strong className="inv-doc-total-value">{model.total}</strong>
            </div>
          </div>
        </div>

        {model.notes && (
          <div className="inv-doc-notes">
            <div className="inv-doc-notes-label">NOTES</div>
            <p>{model.notes}</p>
          </div>
        )}

        <div className="inv-doc-payment-row">
          <div className="inv-doc-payment">
            <div className="inv-doc-payment-title">PAYMENT INSTRUCTION /</div>
            <dl className="inv-doc-payment-list">
              <div><dt>Bank</dt><dd>{model.payment.bankName}</dd></div>
              <div><dt>Account No</dt><dd>{model.payment.accountNumber}</dd></div>
              <div><dt>Account Name</dt><dd>{model.payment.accountName}</dd></div>
              {model.payment.dueDate && <div><dt>Payment Due</dt><dd>{model.payment.dueDate}</dd></div>}
              {model.issuer.contactPhone && (
                <div className="inv-doc-payment-info"><dt>For Info</dt><dd>{model.issuer.contactPhone}</dd></div>
              )}
            </dl>
          </div>
          {media?.signatureMediaId && (
            <div className="inv-doc-signature">
              <MediaThumbnail id={media.signatureMediaId} alt={model.issuer.name} className="inv-doc-sig-img" />
            </div>
          )}
        </div>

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
                      aria-label={t("Ubah lebar footer", "Resize footer width")}
                      onPointerDown={(e) => startDrag("footer", e, "x")}
                      onKeyDown={(e) => handleKeyDown("footer", e, "x")}
                    >
                      <span aria-hidden="true">↔</span>
                    </button>
                    <button
                      type="button"
                      className="inv-doc-resize-handle inv-doc-resize-handle-y"
                      aria-label={t("Ubah tinggi footer", "Resize footer height")}
                      onPointerDown={(e) => startDrag("footer", e, "y")}
                      onKeyDown={(e) => handleKeyDown("footer", e, "y")}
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
  );
}

function SectionRows({
  section,
  showQty,
  showUnit,
  showFreq,
  showPrice,
}: {
  section: InvoicePdfModel["sections"][number];
  showQty: boolean;
  showUnit: boolean;
  showFreq: boolean;
  showPrice: boolean;
}) {
  const titleSpan = 2 + (showQty ? 1 : 0) + (showUnit ? 1 : 0) + (showFreq ? 1 : 0) + (showPrice ? 1 : 0);
  return (
    <>
      <tr className="inv-doc-section-row">
        <td className="col-no">{section.numberLabel}</td>
        <td colSpan={titleSpan - 1}>{section.title}</td>
        <td className="col-amount">{section.sectionAmount}</td>
      </tr>
      {section.rows.map((row, idx) => (
        <tr key={idx} className="inv-doc-item-row">
          <td className="col-no" />
          <td className="col-desc">{row.description}</td>
          {showQty && <td className="col-qty">{row.quantity}</td>}
          {showUnit && <td className="col-unit">{row.unit}</td>}
          {showFreq && <td className="col-qty">{[row.freq, row.freqUnit].filter(Boolean).join(" ")}</td>}
          {showPrice && <td className="col-price">{row.unitPrice}</td>}
          <td className="col-amount">{row.amount}</td>
        </tr>
      ))}
    </>
  );
}
