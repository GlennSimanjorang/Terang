"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, PDFDocumentLoadingTask, RenderTask } from "pdfjs-dist";
import { useLanguage } from "./core";

type PreviewProps = {
  draft?: string;
  savedId?: string;
  revision?: number;
  onHidePreview?: () => void;
};

async function openPdf(bytes: ArrayBuffer) {
  // Load the prebuilt ES module directly so the bundler leaves PDF.js internals intact.
  const moduleUrl = new URL("pdfjs-dist/build/pdf.min.mjs", import.meta.url).href;
  const pdf: typeof import("pdfjs-dist") = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ moduleUrl);
  pdf.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).href;
  return pdf.getDocument({ data: bytes, isEvalSupported: false });
}

export function InvoicePreview({ draft, savedId, revision, onHidePreview }: PreviewProps) {
  const { t } = useLanguage();
  const scroller = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const active = useRef<PDFDocumentLoadingTask | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [width, setWidth] = useState(0);
  const [retry, setRetry] = useState(0);
  const [status, setStatus] = useState<"loading" | "invalid" | "error" | "ready">("loading");
  const [renderState, setRenderState] = useState<"loading" | "error" | "ready">("loading");
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      setWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(scroller.current!);
    return () => {
      observer.disconnect();
      void active.current?.destroy();
      active.current = null;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let pending: PDFDocumentLoadingTask | undefined;
    async function load() {
      try {
        const response = await fetch(savedId
          ? `/api/cms/admin/invoices/${encodeURIComponent(savedId)}/pdf`
          : "/api/cms/admin/invoices/preview", {
          signal,
          cache: "no-store",
          headers: { "X-Terang-CMS": "1", "Content-Type": "application/json" },
          ...(draft && { method: "POST", body: draft }),
        });
        if (signal.aborted) return;
        if (draft && response.status === 422) {
          setStatus("invalid");
          return;
        }
        if (!response.ok || !response.headers.get("Content-Type")?.startsWith("application/pdf")) {
          throw new Error("PDF unavailable");
        }
        const bytes = await response.arrayBuffer();
        if (signal.aborted) return;
        pending = await openPdf(bytes);
        if (signal.aborted) return;
        const next = await pending.promise;
        if (signal.aborted) return;
        const previous = active.current;
        active.current = pending;
        pending = undefined;
        setPage(current => Math.min(current, next.numPages));
        setPdf(next);
        setStatus("ready");
        void previous?.destroy();
      } catch {
        if (!signal.aborted) setStatus("error");
      } finally {
        void pending?.destroy();
        pending = undefined;
      }
    }
    const timer = window.setTimeout(() => {
      setStatus("loading");
      void load();
    }, draft ? 900 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
      void pending?.destroy();
      pending = undefined;
    };
  }, [draft, savedId, revision, retry]);

  useEffect(() => {
    if (!pdf || !width) return;
    let cancelled = false;
    let task: RenderTask | undefined;
    async function draw(documentPdf: PDFDocumentProxy) {
      setRenderState("loading");
      try {
        const source = await documentPdf.getPage(page);
        if (cancelled) return;
        const scale = width / source.getViewport({ scale: 1 }).width * zoom / 100;
        const viewport = source.getViewport({ scale });
        const ratio = Math.min(window.devicePixelRatio, 2, Math.sqrt(12_000_000 / (viewport.width * viewport.height)));
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width * ratio);
        canvas.height = Math.ceil(viewport.height * ratio);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;
        task = source.render({ canvas, viewport, transform: [ratio, 0, 0, ratio, 0, 0] });
        await task.promise;
        if (cancelled) return;
        sheet.current?.replaceChildren(canvas);
        setRenderState("ready");
      } catch {
        if (!cancelled) setRenderState("error");
      }
    }
    void draw(pdf);
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [pdf, page, width, zoom]);

  function navigate(delta: number) {
    scroller.current?.scrollTo(0, 0);
    setPage(page + delta);
  }

  const failed = status === "error" || renderState === "error";
  const loading = status === "loading" || renderState === "loading";
  return (
    <section className="cms-invoice-preview-pane" data-expanded={expanded}>
      <header className="cms-invoice-preview-head">
        <div className="cms-invoice-preview-title">
          <strong>{t("Pratinjau PDF", "PDF Preview")}</strong>
          <span role="status" className="cms-invoice-preview-meta">
            {status === "invalid" ? t("Lengkapi atau periksa formulir.", "Complete or check the form.")
              : failed ? t("Gagal memuat PDF.", "Unable to display PDF.")
              : loading ? t("Memuat PDF…", "Loading PDF…")
              : draft ? t("Draf", "Draft") : t("PDF tersimpan", "Stored PDF")}
          </span>
        </div>
        {failed && <button type="button" className="cms-button" onClick={() => setRetry(retry + 1)}>{t("Coba lagi", "Retry")}</button>}
        <div className="cms-invoice-preview-controls">
          <button type="button" disabled={page <= 1} aria-label={t("Sebelumnya", "Previous page")} onClick={() => navigate(-1)}>‹</button>
          <span>{page} / {pdf?.numPages ?? "–"}</span>
          <button type="button" disabled={!pdf || page >= pdf.numPages} aria-label={t("Berikutnya", "Next page")} onClick={() => navigate(1)}>›</button>
          <button type="button" disabled={zoom <= 50} aria-label={t("Perkecil", "Zoom out")} onClick={() => setZoom(zoom - 25)}>−</button>
          <span>{zoom}%</span>
          <button type="button" disabled={zoom >= 300} aria-label={t("Perbesar", "Zoom in")} onClick={() => setZoom(zoom + 25)}>+</button>
          <button type="button" onClick={() => { setZoom(100); scroller.current?.scrollTo(0, 0); }}>{t("Pas lebar", "Fit width")}</button>
          <button type="button" className="invoice-expand" onClick={() => setExpanded(!expanded)}>{expanded ? t("Kecilkan", "Collapse") : t("Perluas", "Expand")}</button>
          {onHidePreview && <button type="button" onClick={onHidePreview}>{t("Tutup", "Hide")}</button>}
        </div>
      </header>
      <div className="cms-pdf-scroll" tabIndex={0} ref={scroller}>
        <div ref={sheet} role="img" aria-label={`PDF · ${page}`} />
      </div>
    </section>
  );
}
