"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, PDFDocumentLoadingTask, RenderTask } from "pdfjs-dist";
import { Modal, useLanguage } from "./core";

type PreviewProps = {
  draft?: string;
  blocked?: boolean;
  partial?: boolean;
  waiting?: boolean;
  savedId?: string;
  revision?: number;
};

async function openPdf(bytes: ArrayBuffer) {
  // Load the prebuilt ES module directly so the bundler leaves PDF.js internals intact.
  const moduleUrl = new URL("pdfjs-dist/build/pdf.min.mjs", import.meta.url).href;
  const pdf: typeof import("pdfjs-dist") = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ moduleUrl);
  pdf.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).href;
  return pdf.getDocument({ data: bytes, isEvalSupported: false });
}

export function InvoicePreview({ draft, blocked, partial, waiting, savedId, revision }: PreviewProps) {
  const { t } = useLanguage();
  const scroller = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const active = useRef<PDFDocumentLoadingTask | null>(null);
  const [loadedDraft, setLoadedDraft] = useState<string>();
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const [page, setPage] = useState(1);
  type ZoomMode = "page" | "width" | number;
  const [inlineMode, setInlineMode] = useState<ZoomMode>("width");
  const [modalMode, setModalMode] = useState<ZoomMode>("page");
  const [zoom, setZoom] = useState(100);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const { width, height } = size;
  const scrollPosition = useRef({ left: 0, top: 0 });
  const expandButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const [retry, setRetry] = useState(0);
  const [status, setStatus] = useState<"loading" | "invalid" | "error" | "ready">("loading");
  const [renderState, setRenderState] = useState<"loading" | "error" | "ready">("loading");
  const [expanded, setExpanded] = useState(false);

  const mode = expanded ? modalMode : inlineMode;
  const setMode = expanded ? setModalMode : setInlineMode;
  const observe = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    scroller.current = node;
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.floor(entry.contentRect.width);
      const height = Math.floor(entry.contentRect.height);
      setSize(last => last.width === width && last.height === height ? last : { width, height });
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
      scroller.current = null;
    };
  }, []);

  useEffect(() => {
    if (!expanded && restoreFocus.current) {
      restoreFocus.current = false;
      expandButton.current?.focus({ preventScroll: true });
    }
  }, [expanded]);

  function expand() {
    const container = scroller.current;
    if (container) scrollPosition.current = { left: container.scrollLeft, top: container.scrollTop };
    setModalMode("page");
    setExpanded(true);
  }

  function close() {
    restoreFocus.current = true;
    setExpanded(false);
  }

  function fitWidth() {
    setMode("width");
    if (!expanded) scrollPosition.current = { left: 0, top: 0 };
    scroller.current?.scrollTo(0, 0);
  }

  useEffect(() => {
    return () => {
      void active.current?.destroy();
      active.current = null;
    };
  }, []);

  useEffect(() => {
    if (blocked || waiting) return;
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
        setLoadedDraft(draft);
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
    }, draft && active.current ? 900 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
      void pending?.destroy();
      pending = undefined;
    };
  }, [draft, blocked, waiting, savedId, revision, retry]);

  useEffect(() => {
    if (!pdf || !width || !height || !scroller.current) return;
    let cancelled = false;
    let task: RenderTask | undefined;
    async function draw(documentPdf: PDFDocumentProxy) {
      setRenderState("loading");
      try {
        const source = await documentPdf.getPage(page);
        if (cancelled) return;
        const natural = source.getViewport({ scale: 1 });
        const fitWidth = width / natural.width;
        const fitPage = Math.min(fitWidth, height / natural.height);
        const scale = mode === "page" ? fitPage : mode === "width" ? fitWidth : mode / 100;
        const dialog = scroller.current?.closest("dialog");
        if (dialog) {
          // The content box already excludes the toolbar, padding and scroll gutters.
          const chrome = dialog.offsetWidth - width;
          dialog.style.width = Math.ceil(height * natural.width / natural.height + chrome) + "px";
        }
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
        setZoom(Math.round(scale * 100));
        if (!expanded && scroller.current) scroller.current.scrollTo(scrollPosition.current);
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
  }, [pdf, page, width, height, mode, expanded]);

  function navigate(delta: number) {
    if (!expanded) scrollPosition.current = { left: 0, top: 0 };
    scroller.current?.scrollTo(0, 0);
    setPage(page + delta);
  }

  const failed = status === "error" || renderState === "error";
  const loading = draft !== loadedDraft || status === "loading" || renderState === "loading";
  const viewer = (
    <section className="cms-invoice-preview-pane" data-expanded={expanded}>
      <header className="cms-invoice-preview-head">
        <div className="cms-invoice-preview-title">
          <strong>{t("Pratinjau PDF", "PDF Preview")}</strong>
          <span role="status" className="cms-invoice-preview-meta">
            {waiting ? t("Memuat template...", "Loading template...")
              : blocked || status === "invalid" ? pdf
                ? t("Data tidak valid. PDF sebelumnya ditampilkan.", "Invalid input. Showing the previous PDF.")
                : t("Periksa input yang ditandai.", "Check the highlighted inputs.")
              : failed ? pdf ? t("Gagal memperbarui PDF. Versi sebelumnya ditampilkan.", "Update failed. Showing the previous PDF.")
                : t("PDF gagal dimuat.", "PDF could not be loaded.")
              : loading ? draft && pdf ? t("Memperbarui PDF sebelumnya...", "Updating the previous PDF...")
                : t("Memuat PDF...", "Loading PDF...")
              : partial ? t("Draf belum lengkap. Teks contoh.", "Incomplete draft. Sample text.")
              : draft ? t("Draf", "Draft") : t("PDF tersimpan", "Stored PDF")}
          </span>
        </div>
        <div className="cms-invoice-preview-controls">
          {failed && !blocked && !waiting && <button type="button" className="cms-button" onClick={() => setRetry(retry + 1)}>{t("Coba lagi", "Retry")}</button>}
          <button type="button" disabled={page <= 1} aria-label={t("Sebelumnya", "Previous page")} onClick={() => navigate(-1)}>‹</button>
          <span>{page} / {pdf?.numPages ?? "–"}</span>
          <button type="button" disabled={!pdf || page >= pdf.numPages} aria-label={t("Berikutnya", "Next page")} onClick={() => navigate(1)}>›</button>
          <button type="button" disabled={!pdf || zoom <= 10} aria-label={t("Perkecil", "Zoom out")} onClick={() => setMode(Math.max(10, zoom - 25))}>−</button>
          <span>{pdf ? zoom + "%" : "—"}</span>
          <button type="button" disabled={!pdf || zoom >= 400} aria-label={t("Perbesar", "Zoom in")} onClick={() => setMode(Math.min(400, zoom + 25))}>+</button>
          <button type="button" aria-pressed={mode === "width"} onClick={fitWidth}>{t("Pas lebar", "Fit Width")}</button>
          {!expanded && <button type="button" className="invoice-expand" ref={expandButton}
            onClick={expand} aria-haspopup="dialog">{t("Perluas", "Expand")}</button>}
        </div>
      </header>
      <div className="cms-pdf-scroll" tabIndex={0} ref={observe}>
        <div ref={sheet} role="img" aria-label={`PDF · ${page}`} />
      </div>
    </section>
  );

  return expanded ? (
    <Modal title={t("Pratinjau PDF", "PDF Preview")} className="invoice-document-dialog"
      compactHeader animated dismissOnBackdrop close={close}>
      {viewer}
    </Modal>
  ) : viewer;
}
