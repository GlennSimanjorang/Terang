"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useLanguage } from "./core";
import type { Locale } from "./core";

const ratioKey = "terang-content-form-ratio";
const defaultRatio = 40;
function watchRatio(change: () => void) {
  window.addEventListener("storage", change);
  return () => window.removeEventListener("storage", change);
}
function readRatio() {
  const value = Number(localStorage.getItem(ratioKey));
  return value >= 28 && value <= 64 ? value : defaultRatio;
}

type PreviewProps = { locale: Locale; revision: number; selector: string };

export function ContentWorkspace({ header, toolbar, notice, form, preview, previewProps }: {
  header: ReactNode; toolbar: ReactNode; notice: ReactNode; form: ReactNode;
  preview: (props: PreviewProps) => ReactNode; previewProps: PreviewProps;
}) {
  const { t } = useLanguage();
  const savedRatio = useSyncExternalStore(watchRatio, readRatio, () => defaultRatio);
  const [ratio, setRatio] = useState<number>();
  const [width, setWidth] = useState(0);
  const [view, setView] = useState<"form" | "preview">("form");
  const split = useRef<HTMLDivElement>(null);
  const dragging = useRef<number>(null);
  const usable = width - 16;
  const min = usable >= 834 ? Math.max(28, Math.ceil(320 / usable * 100)) : 28;
  const max = usable >= 834 ? Math.min(64, Math.floor(100 - 420 / usable * 100)) : 64;
  const current = Math.min(Math.max(ratio ?? savedRatio, min), max);

  useEffect(() => {
    const element = split.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  function resize(value: number, remember: boolean) {
    const next = Math.min(Math.max(value, min), max);
    setRatio(next);
    if (remember) localStorage.setItem(ratioKey, String(next));
  }

  return <div className="cms-content-scope">
    <div className="cms-content-workspace">
      {header}
      <div className="cms-content-toolbar">{toolbar}</div>
      <div className="cms-content-notices">{notice}</div>
      <div className="cms-content-view-switch" role="group" aria-label={t("Tampilan editor", "Editor view")}>
        <button type="button" aria-pressed={view === "form"} onClick={() => setView("form")}>{t("Konten", "Content")}</button>
        <button type="button" aria-pressed={view === "preview"} onClick={() => setView("preview")}>{t("Pratinjau", "Preview")}</button>
      </div>
      <div className="cms-content-split" data-view={view} ref={split}
        style={{
          "--content-form-track": current + "fr", "--content-preview-track": (100 - current) + "fr",
        } as CSSProperties}>
        <div className="cms-content-form-slot" id="cms-content-form-slot">{form}</div>
          <div className="cms-content-resizer" role="separator" aria-orientation="vertical" tabIndex={0}
            aria-label={t("Lebar panel konten", "Content panel width")} aria-controls="cms-section-form-panel"
            title={t("Geser untuk mengubah lebar. Klik ganda untuk kembali ke 40/60.", "Drag to resize. Double-click to restore 40/60.")}
            aria-valuemin={min} aria-valuemax={max} aria-valuenow={current} aria-valuetext={current + "%"} aria-describedby="cms-content-resize-help"
            onPointerDown={event => {
              if (event.button !== 0 || !event.isPrimary) return;
              event.preventDefault();
              event.currentTarget.focus();
              dragging.current = event.pointerId;
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={event => {
              const bounds = split.current?.getBoundingClientRect();
              if (dragging.current !== event.pointerId || !bounds) return;
              resize(Math.round((event.clientX - bounds.left - 8) / (bounds.width - 16) * 100), false);
            }}
            onLostPointerCapture={() => {
              if (dragging.current === null) return;
              localStorage.setItem(ratioKey, String(current));
              dragging.current = null;
            }}
            onDoubleClick={() => resize(defaultRatio, true)}
            onKeyDown={event => {
              if (!["ArrowLeft", "ArrowRight", "Home"].includes(event.key)) return;
              event.preventDefault();
              resize(event.key === "Home" ? defaultRatio : current + (event.key === "ArrowLeft" ? -2 : 2), true);
            }}
          ><span /><span id="cms-content-resize-help" hidden>{t("Gunakan tombol panah untuk mengubah lebar. Tekan Home untuk mengembalikan lebar awal.", "Use the arrow keys to resize. Press Home to restore the default width.")}</span></div>
          <div className="cms-content-preview-slot">{preview(previewProps)}</div>
      </div>
    </div>
  </div>;
}
