"use client";

import { useEffect, useRef, useState } from "react";
import { api, Modal, useLanguage } from "./core";
import { LoadingStatus, PreviewSkeleton } from "./skeleton";
import { LoadError, retryableLoad, WorkspaceState } from "./workspace-state";
import type { Locale } from "./core";
import { Icon } from "./icons";

const devices = [
  { width: 1440, label: ["Desktop", "Desktop"], icon: "M3 4h18v13H3zm5 17h8m-4-4v4" },
  { width: 768, label: ["Tablet", "Tablet"], icon: "M5 2h14v20H5zm6 17h2" },
  { width: 390, label: ["Seluler", "Mobile"], icon: "M8 2h8v20H8zm3 17h2" },
] as const;
const refreshIcon = "M19 8a8 8 0 1 0 1 7m-1-12v5h-5";
const expandIcon = "M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6";

type SavedPosition = { locale: Locale; selector: string; width: number; y: number };

function scrollFrame(frame: HTMLIFrameElement | null, selector: string, position?: number) {
  const doc = frame?.contentDocument;
  const win = doc?.defaultView;
  const header = doc?.querySelector(".site-header");
  const target = doc?.querySelector(selector);
  if (!win || !target || !header) return;
  const sectionTop = selector === ".site-header" || selector === ".hero" ? 0
    : Math.max(0, win.scrollY + target.getBoundingClientRect().top - header.getBoundingClientRect().height);
  win.scrollTo({ top: position ?? sectionTop, behavior: "instant" });
}

export function SectionPreview({ locale, revision, selector }: {
  locale: Locale; revision: number; section?: string; selector: string; dirty?: boolean;
}) {
  const { t } = useLanguage();
  const [device, setDevice] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [authorization, setAuthorization] = useState<{ key: string; locale: Locale; expires: number }>();
  const [visibleDocument, setVisibleDocument] = useState("");
  const [expired, setExpired] = useState(false);
  const [failure, setFailure] = useState<{ key: string; error: unknown }>();
  const [full, setFull] = useState(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const frame = useRef<HTMLIFrameElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const savedPosition = useRef<SavedPosition>(null);
  const requestKey = [locale, revision, attempt].join("-");
  const documentKey = authorization?.key + (full ? "-fullscreen" : "-inline");
  const selectedDevice = devices[device];
  const valid = authorization?.locale === locale;
  const loading = authorization?.key !== requestKey && failure?.key !== requestKey;
  const error = failure?.key === requestKey ? failure.error : undefined;

  function rememberPosition() {
    const doc = frame.current?.contentDocument;
    if (!doc?.querySelector(".site-header") || !doc.defaultView) return;
    savedPosition.current = { locale, selector, width: selectedDevice.width, y: doc.defaultView.scrollY };
  }
  const rememberRef = useRef(rememberPosition);
  useEffect(() => { rememberRef.current = rememberPosition; });

  useEffect(() => {
    const controller = new AbortController();
    void api<{ expiresAt: string }>("preview", "POST", { locale }, controller.signal).then(({ data }) => {
      if (controller.signal.aborted) return;
      rememberRef.current();
      setAuthorization({ key: requestKey, locale, expires: Date.parse(data.expiresAt) });
      setExpired(false);
    }).catch(reason => {
      if (!controller.signal.aborted) setFailure({ key: requestKey, error: reason });
    });
    return () => controller.abort();
  }, [locale, requestKey]);

  useEffect(() => {
    if (!authorization) return;
    const timer = window.setTimeout(() => setExpired(true), Math.max(0, authorization.expires - Date.now()));
    return () => window.clearTimeout(timer);
  }, [authorization]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width && entry.contentRect.height) {
        setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [full]);

  async function positionPreview(documentId: string) {
    const element = frame.current;
    const doc = element?.contentDocument;
    if (!doc) return;
    await doc.fonts.ready;
    await new Promise<void>(resolve => window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve())));
    if (!element.isConnected || element.contentDocument !== doc) return;
    // The user may switch sections while the iframe is still loading.
    const target = element.dataset.previewTarget ?? selector;
    const stored = savedPosition.current;
    const canRestore = stored?.locale === locale && stored.selector === target && stored.width === Number(element.width);
    savedPosition.current = null;
    scrollFrame(element, target, canRestore ? stored.y : undefined);
    setVisibleDocument(documentId);
  }

  useEffect(() => {
    savedPosition.current = null;
    const id = window.requestAnimationFrame(() => scrollFrame(frame.current, selector));
    return () => window.cancelAnimationFrame(id);
  }, [selector, selectedDevice.width]);

  const scale = Math.min(1, (size.width || selectedDevice.width) / selectedDevice.width);
  const scaledWidth = selectedDevice.width * scale;
  function toggleFullscreen(next: boolean) {
    rememberPosition();
    setVisibleDocument("");
    setFull(next);
  }
  function renderPreview(inDialog: boolean) {
    const active = inDialog === full;
    const usable = valid && !expired && (!error || retryableLoad(error));
    const visible = usable && visibleDocument === documentKey;
    const updating = active && loading && visible;
    const failed = error ? <LoadError error={error} title={t("Pratinjau gagal dimuat", "Couldn’t load preview")} compact retained={visible}
      refreshTitle={t("Pratinjau gagal diperbarui", "Could not refresh preview")}
      retry={() => setAttempt(value => value + 1)} /> : null;
    return <section className="cms-section-preview" aria-label={t("Pratinjau website", "Website preview")}>
    <header className="cms-section-preview-head">
      <div><h2>{t("Pratinjau", "Preview")}</h2><p>{locale.toUpperCase()} · {t("Draf tersimpan", "Saved draft")}</p>
        {updating && <LoadingStatus visible id="Memperbarui pratinjau…" en="Updating preview…" />}</div>
      <div className="cms-section-preview-actions">
        <button className="cms-content-icon-button" type="button" disabled={loading} aria-label={t("Muat ulang pratinjau", "Refresh preview")} title={t("Muat ulang pratinjau", "Refresh preview")} onClick={() => setAttempt(value => value + 1)}><Icon path={refreshIcon} size={18} /></button>
        {!inDialog && <button className="cms-content-icon-button" type="button" disabled={!valid || expired} aria-label={t("Pratinjau layar penuh", "Fullscreen preview")} title={t("Pratinjau layar penuh", "Fullscreen preview")} onClick={() => toggleFullscreen(true)}><Icon path={expandIcon} size={18} /></button>}
      </div>
    </header>
    <div className="cms-section-device-bar">
      <div className="cms-section-devices" role="group" aria-label={t("Perangkat pratinjau", "Preview device")}>
        {devices.map((option, index) => <button type="button" key={option.width} aria-pressed={index === device}
          onClick={() => setDevice(index)}><Icon path={option.icon} size={15} /><span>{t(option.label[0], option.label[1])}</span></button>)}
      </div>
      <span className="cms-section-width">{selectedDevice.width} px</span>
    </div>
    {active && visible && failed}
    <div className="cms-section-preview-canvas" ref={active ? canvas : undefined}>
      {active && usable && <div className="cms-section-viewport" style={{ width: scaledWidth, visibility: visibleDocument === documentKey ? "visible" : "hidden" }}>
        <iframe ref={frame} onLoad={() => { void positionPreview(documentKey); }} data-preview-target={selector}
          src={"/" + locale + "?cmsPreview=1&revision=" + encodeURIComponent(authorization.key)}
          title={t("Pratinjau situs TERANG", "TERANG website preview")} width={selectedDevice.width}
          height={Math.ceil((size.height || 360) / scale)} style={{ transform: "scale(" + scale + ")" }} />
      </div>}
      {active && !visible && <div className="cms-section-preview-feedback">
        {failed ? failed
          : expired && !loading ? <WorkspaceState kind="error" compact title={t("Otorisasi pratinjau berakhir", "Preview authorization expired")}
            action={{ label: t("Muat ulang pratinjau", "Refresh preview"), run: () => setAttempt(value => value + 1) }} /> : <PreviewSkeleton />}
      </div>}
    </div>
    </section>;
  }

  return <>{renderPreview(false)}{full && <Modal fullscreen title={t("Pratinjau draf", "Draft preview")} close={() => toggleFullscreen(false)}>
    <div className="cms-section-preview-full">{renderPreview(true)}</div>
  </Modal>}</>;
}
