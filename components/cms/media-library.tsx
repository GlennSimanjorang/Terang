"use client";
/* eslint-disable @next/next/no-img-element -- Managed URLs and temporary upload previews use their original sources. */

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AssetSkeleton, LoadingStatus, SkeletonBlock } from "./skeleton";
import { LoadError, NoResults, WorkspaceState, retryableLoad } from "./workspace-state";
import { api, CmsError, Feedback, Modal, PendingButton, labels, useConfirm, useLanguage, useToast, useUnsaved, type Envelope, type Locale, pageDescriptions } from "./core";
import { Icon, moduleIcons } from "./icons";
import { folderName, mediaDeletePrompt, mediaFacts, mediaName, uploadMedia, type Media } from "./media";

const icons = {
  upload: "M12 16V4m0 0L7 9m5-5 5 5M4 16v4h16v-4",
  search: moduleIcons.seo,
  folder: moduleIcons.projects,
  chevron: "m6 9 6 6 6-6",
  grid: moduleIcons.overview,
  list: "M8 5h13M8 12h13M8 19h13M3 5h1M3 12h1M3 19h1",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  close: "m6 6 12 12M18 6 6 18",
};
function fileSize(bytes: number, locale: Locale) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "—";
  const [divisor, unit] = bytes >= 1024 ** 2 ? [1024 ** 2, "MiB"] : bytes >= 1024 ? [1024, "KiB"] : [1, "B"];
  return (bytes / divisor).toLocaleString(locale, { maximumFractionDigits: 2 }) + " " + unit;
}

function fileFormat(mimeType: string) {
  return mediaFacts({ mimeType }).format ?? "—";
}

function useMediaFolderCounts(folders: readonly string[]) {
  const [counts, setCounts] = useState<Partial<Record<string, number | null>>>({});
  const pending = useRef(new Map<string, AbortController>());

  const loadCounts = useCallback((values: readonly string[]) => {
    for (const folder of values) {
      pending.current.get(folder)?.abort();
      const controller = new AbortController();
      pending.current.set(folder, controller);
      const query = new URLSearchParams({ limit: "1" });
      if (folder) query.set("folder", folder);

      function store(total: number | null) {
        if (controller.signal.aborted) return;
        pending.current.delete(folder);
        setCounts(current => ({ ...current, [folder]: total }));
      }

      void api<Media[]>("admin/media?" + query.toString(), "GET", undefined, controller.signal)
        .then(result => store(result.meta?.pagination?.total ?? null), () => store(null));
    }
  }, []);

  useEffect(() => {
    const requests = pending.current;
    loadCounts(["", ...folders]);
    return () => {
      requests.forEach(controller => controller.abort());
      requests.clear();
    };
  }, [folders, loadCounts]);

  return { counts, loadCounts };
}

function AssetPreview({ src, alt, lazy = false }: { src?: string; alt: string; lazy?: boolean }) {
  const { t } = useLanguage();
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  return <span className="cms-asset-preview" data-state={src ? status : "failed"}>
    {src && status !== "failed" && <img src={src} alt={alt} loading={lazy ? "lazy" : "eager"} decoding="async"
      onLoad={() => setStatus("ready")} onError={() => setStatus("failed")} />}
    {src && status === "loading" && <SkeletonBlock className="cms-skel-fill" />}
    {(!src || status === "failed") && <span className="cms-asset-image-fallback" title={t("Pratinjau tidak tersedia", "Preview unavailable")}>
      <Icon path={moduleIcons.gallery} size={20} /><span className="cms-client-file-input">{t("Pratinjau tidak tersedia", "Preview unavailable")}</span>
    </span>}
  </span>;
}

function IconButton({ label, path, onClick, pressed }: { label: string; path: string; onClick: () => void; pressed?: boolean }) {
  return <button type="button" className="cms-asset-icon" title={label} aria-label={label} aria-pressed={pressed} onClick={onClick}>
    <Icon path={path} size={16} />
  </button>;
}

function AssetActions({ item, admin, detail, copy, remove }: {
  item: Media; admin: boolean; detail: () => void; copy: () => void; remove: () => void;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  function choose(action: () => void) {
    trigger.current?.focus();
    setOpen(false);
    action();
  }

  return <div className="cms-asset-actions">
    <IconButton label={t("Pratinjau " + mediaName(item), "Preview " + mediaName(item))} path={icons.eye} onClick={detail} />
    <div className="cms-asset-menu-anchor" ref={container}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
      onKeyDown={event => { if (open && event.key === "Escape") { event.stopPropagation(); choose(() => {}); } }}>
      <button ref={trigger} type="button" className="cms-asset-icon" aria-expanded={open}
        aria-label={t("Aksi " + mediaName(item), "Actions for " + mediaName(item))} title={t("Aksi lainnya", "More actions")}
        onClick={() => setOpen(value => !value)}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="1.65" /><circle cx="12" cy="12" r="1.65" /><circle cx="19" cy="12" r="1.65" />
        </svg>
      </button>
      {open && <div className="cms-asset-menu" role="group" aria-label={t("Aksi media", "Media actions")}>
        <button type="button" onClick={() => choose(detail)}>{t("Detail media", "Media details")}</button>
        <button type="button" onClick={() => choose(copy)}>{t("Salin URL", "Copy URL")}</button>
        {admin && <button type="button" className="cms-asset-delete" onClick={() => choose(remove)}>{t("Hapus media", "Delete media")}</button>}
      </div>}
    </div>
  </div>;
}

function AssetCard({ item, list, ...actions }: { item: Media; list: boolean } & Omit<Parameters<typeof AssetActions>[0], "item">) {
  const { t, locale } = useLanguage();
  const name = mediaName(item);
  return <article className="cms-asset-card">
    <button type="button" className="cms-asset-cover" aria-label={t("Buka detail " + name, "Open details for " + name)} onClick={actions.detail}>
      <AssetPreview key={item.url} src={item.url} alt="" lazy />
    </button>
    <div className="cms-asset-name">
      <h3 title={name}>{name}</h3>
      <p>{mediaFacts(item).resolution ?? "—"} <span aria-hidden="true">·</span> {fileFormat(item.mimeType)}
        {list && item.size > 0 && <> <span aria-hidden="true">·</span> {fileSize(item.size, locale)}</>}
      </p>
    </div>
    <footer className="cms-asset-card-foot">
      <span className="cms-asset-folder" title={folderName(item.folder, locale)}><Icon path={icons.folder} size={14} /><span>{folderName(item.folder, locale)}</span></span>
      <AssetActions item={item} {...actions} />
    </footer>
  </article>;
}

type Dismiss = (afterExit?: () => void) => void;

function AssetDrawer({ title, description, close, onRequestClose, children }: {
  title: string; description: string; close: () => void; onRequestClose: (dismiss: Dismiss) => void;
  children: (dismiss: Dismiss) => ReactNode;
}) {
  const { t } = useLanguage();
  return <Modal title={title} drawer className="cms-service-drawer cms-asset-drawer" close={close} onRequestClose={onRequestClose}>
    {dismiss => <>
      <header className="cms-service-drawer-head">
        <div><small>{t("PUSTAKA MEDIA", "MEDIA LIBRARY")}</small><h2>{title}</h2><p>{description}</p></div>
        <button type="button" aria-label={t("Tutup", "Close")} onClick={() => onRequestClose(dismiss)}>×</button>
      </header>
      {children(dismiss)}
    </>}
  </Modal>;
}

function usageLabel(path: string, locale: Locale) {
  const collection = /^(\w+)( \(\d+\))$/.exec(path);
  if (collection) return folderName(collection[1], locale) + collection[2];
  const content = /^content:(id|en)(?::v(\d+))?$/.exec(path);
  if (content) return `${labels.content[locale === "id" ? 0 : 1]} · ${content[1].toUpperCase()}${content[2] ? " · v" + content[2] : ""}`;
  return path;
}

function MediaDetail({ item, admin, references, close, copy, remove, removed }: {
  item: Media; admin: boolean; references?: string[]; close: () => void;
  copy: () => Promise<void>; remove: () => Promise<void>; removed: () => void;
}) {
  const { t, locale } = useLanguage();
  const [error, setError] = useState<unknown>();
  const [copying, setCopying] = useState(false);
  const copyLock = useRef(false);
  const { confirmDestructive, confirmation } = useConfirm();
  const date = new Date(item.createdAt);
  const metadata = [
    [t("Nama file", "Filename"), mediaName(item)],
    [t("Format", "Format"), fileFormat(item.mimeType)],
    [t("Resolusi", "Resolution"), mediaFacts(item).resolution ?? "—"],
    [t("Ukuran file", "File size"), fileSize(item.size, locale)],
    [t("Folder", "Folder"), folderName(item.folder, locale)],
    [t("Tanggal unggah", "Uploaded"), !item.createdAt || Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString(locale, { dateStyle: "medium" })],
  ];
  const title = t("Detail media", "Media details");
  return <AssetDrawer title={title} description={t("Informasi dan penggunaan aset visual.", "Information and usage for this visual asset.")}
    close={close} onRequestClose={dismiss => dismiss()}>
    {dismiss => <>
      <div className="cms-asset-drawer-body">
        <div className="cms-asset-detail-preview"><AssetPreview src={item.url} alt={mediaName(item)} /></div>
        <section className="cms-asset-detail-section">
          <h3>{t("Informasi file", "File information")}</h3>
          <dl>{metadata.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        </section>
        <section className="cms-asset-detail-section">
          <h3>{t("Penggunaan aset", "Asset usage")}</h3>
          {references?.length ? <>
            <p>{t("Aset ini direferensikan oleh:", "This asset is referenced by:")}</p>
            <ul>{references.map(path => <li key={path}>{usageLabel(path, locale)}</li>)}</ul>
          </> : <p>{references ? t("Aset ini masih digunakan.", "This asset is in use.") :
            t("Penggunaan aset belum diketahui.", "Asset usage could not be determined.")}</p>}
        </section>
        <Feedback error={error} />
      </div>
      <div className="cms-service-form-actions cms-asset-drawer-foot">
        {admin && <button type="button" className="cms-asset-delete" aria-disabled={Boolean(references)}
          onClick={() => { if (!references) confirmDestructive(mediaDeletePrompt(item, locale), remove, () => dismiss(removed)); }}>{t("Hapus media", "Delete media")}</button>}
        <button type="button" onClick={() => dismiss()}>{t("Tutup", "Close")}</button>
        <PendingButton type="button" className="cms-primary" pending={copying} pendingLabel={t("Menyalin…", "Copying…")} onClick={async () => {
          if (copyLock.current) return;
          copyLock.current = true;
          setCopying(true);
          setError(undefined);
          try { await copy(); } catch (reason) { setError(reason); }
          finally { copyLock.current = false; setCopying(false); }
        }}>{t("Salin URL", "Copy URL")}</PendingButton>
      </div>
      {confirmation}
    </>}
  </AssetDrawer>;
}

type UploadStatus = "ready" | "uploading" | "done" | "failed";
type QueuedImage = {
  id: number; file: File; url?: string; status: UploadStatus; percent?: number;
  invalid?: "format" | "size"; error?: unknown; folder?: string;
};

type UploadOptions = { folders: readonly string[]; mimeTypes: readonly string[]; maxBytes: number };

function UploadDrawer({ folders, mimeTypes, maxBytes, activeFolder, close, uploaded }: UploadOptions & {
  activeFolder: string; close: () => void; uploaded: (folders: string[]) => void;
}) {
  const { t, locale } = useLanguage();
  const [folder, setFolder] = useState(() => folders.includes(activeFolder) ? activeFolder : "gallery");
  const [queue, setQueue] = useState<QueuedImage[]>([]);
  const [busy, setBusy] = useState(false);
  const [retrying, setRetrying] = useState<number>();
  const [batchLabel, setBatchLabel] = useState<string>();
  const notify = useToast();
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const nextId = useRef(0);
  const active = useRef(false);
  const urls = useRef(new Set<string>());
  const { confirmDestructive, confirmation } = useConfirm();
  const ready = queue.filter(item => item.status === "ready");
  const failures = queue.filter(item => item.status === "failed").length;
  const successes = queue.filter(item => item.status === "done").length;
  const pending = queue.some(item => !item.invalid && (item.status === "ready" || item.status === "failed"));
  const limit = fileSize(maxBytes, locale);
  const formats = mimeTypes.map(fileFormat).join(", ");
  useUnsaved(pending || busy);

  useEffect(() => {
    const previews = urls.current;
    return () => previews.forEach(url => URL.revokeObjectURL(url));
  }, []);

  function enqueue(files: FileList | File[]) {
    if (active.current) return;
    const batch = Array.from(files, (file): QueuedImage => {
      const invalid = !mimeTypes.includes(file.type) ? "format" : file.size > maxBytes || file.size === 0 ? "size" : undefined;
      const url = invalid ? undefined : URL.createObjectURL(file);
      if (url) urls.current.add(url);
      return { id: nextId.current++, file, url, invalid, status: invalid ? "failed" : "ready" };
    });
    setQueue(current => [...current, ...batch]);
  }

  function remove(item: QueuedImage) {
    if (item.url) {
      URL.revokeObjectURL(item.url);
      urls.current.delete(item.url);
    }
    setQueue(current => current.filter(entry => entry.id !== item.id));
  }

  async function submit(items: QueuedImage[]) {
    if (active.current || !items.length) return;
    active.current = true;
    setBusy(true);
    setBatchLabel(uploadLabel);
    const retryItem = items.length === 1 && items[0].status === "failed" ? items[0].id : undefined;
    setRetrying(retryItem);
    let count = 0;
    const destinations = new Set<string>();
    try {
      for (const item of items) {
        const destination = item.folder ?? folder;
        const update = (patch: Partial<QueuedImage>) => setQueue(current => current.map(entry => entry.id === item.id ? { ...entry, ...patch } : entry));
        update({ status: "uploading", percent: undefined, error: undefined, folder: destination });
        try {
          await uploadMedia(item.file, destination, percent => update({ percent }));
          update({ status: "done", percent: 100 });
          count++;
          destinations.add(destination);
        } catch (error) {
          update({ status: "failed", error });
        }
      }
    } finally {
      active.current = false;
      setBusy(false);
      setRetrying(undefined);
      setBatchLabel(undefined);
      if (count) {
        uploaded([...destinations]);
        const failed = items.length - count;
        notify(t(`${count} gambar diunggah.`, `${count} ${count === 1 ? "image uploaded" : "images uploaded"}.`),
          failed ? "warning" : "success",
          failed ? t("Ulangi file yang gagal dari antrean.", "Retry the failed files in the queue.") : undefined, true);
      }
    }
  }

  function requestClose(dismiss: Dismiss) {
    if (active.current) return;
    if (pending) confirmDestructive({
      title: t("Buang antrean unggahan yang tersisa?", "Discard the remaining upload queue?"),
      description: t("File yang masih menunggu akan dikeluarkan dari antrean. File yang sudah terunggah tetap tersimpan.", "Pending files will be removed from the queue. Uploaded files will remain in the Media Library."),
      label: t("Buang antrean", "Discard queue"),
    }, undefined, () => dismiss());
    else dismiss();
  }

  const statusLabels = {
    ready: t("Siap diunggah", "Ready to upload"),
    uploading: t("Mengunggah…", "Uploading…"),
    done: t("Berhasil diunggah", "Uploaded"),
    failed: t("Gagal diunggah", "Upload failed"),
  };
  const uploadLabel = ready.length > 1
    ? t(`Unggah ${ready.length} gambar`, `Upload ${ready.length} images`)
    : t("Unggah gambar", "Upload images");

  return <AssetDrawer title={t("Unggah gambar", "Upload images")}
    description={t("Tambahkan aset visual ke pustaka media TERANG.", "Add visual assets to the TERANG Media Library.")}
    close={close} onRequestClose={requestClose}>
    {dismiss => <>
      <form className="cms-asset-upload-form" onSubmit={event => { event.preventDefault(); void submit(ready); }}>
      <div className="cms-asset-drawer-body">
        <label>{t("Folder unggahan", "Upload folder")}
          <select disabled={busy} value={folder} onChange={event => setFolder(event.target.value)}>
            {folders.map(value => <option key={value} value={value}>{folderName(value, locale)}</option>)}
          </select>
        </label>
        <input ref={input} className="cms-client-file-input" type="file" multiple accept={mimeTypes.join(",")}
          aria-label={t("File gambar", "Image files")} disabled={busy} tabIndex={-1}
          onChange={event => { if (event.target.files) enqueue(event.target.files); event.target.value = ""; }} />
        <div className="cms-client-upload-dropzone cms-asset-dropzone" data-dragging={dragging}
          onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = busy ? "none" : "copy"; setDragging(!busy); }}
          onDragLeave={event => { if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
          onDrop={event => { event.preventDefault(); setDragging(false); enqueue(event.dataTransfer.files); }}>
          <Icon path={icons.upload} size={24} />
          <strong>{t("Tarik dan lepas gambar di sini", "Drag and drop images here")}</strong>
          <small>{formats} · {t("Maksimal " + limit + " per file", "Up to " + limit + " per file")}</small>
          <button type="button" className="cms-primary" disabled={busy} onClick={() => input.current?.click()}>{t("Pilih gambar", "Choose images")}</button>
        </div>
        {queue.length > 0 && <section className="cms-asset-detail-section">
          <h3>{t("Antrean unggahan", "Upload queue")}</h3>
          {!busy && (successes > 0 || failures > 0) && <p role={successes ? undefined : "status"}>
            {t(`${successes} berhasil, ${failures} gagal`, `${successes} uploaded, ${failures} failed`)}
          </p>}
          <ul className="cms-asset-upload-queue">{queue.map(item => <li key={item.id}>
            <AssetPreview src={item.url} alt="" />
            <div className="cms-asset-upload-info">
              <strong title={item.file.name}>{item.file.name}</strong>
              <small data-status={item.status}>{fileSize(item.file.size, locale)} · {statusLabels[item.status]}</small>
              {item.status === "uploading" && <progress max={100} value={item.percent} aria-label={item.file.name} />}
              {item.invalid === "format" && <small>{t("Format file tidak didukung.", "Unsupported file format.")}</small>}
              {item.invalid === "size" && <small>{t("File kosong atau melebihi batas ukuran.", "This file is empty or exceeds the size limit.")}</small>}
              <Feedback error={item.error} />
            </div>
            <div className="cms-asset-queue-actions">
              {(item.status === "failed" || retrying === item.id) && !item.invalid && <PendingButton type="button" className="cms-asset-retry" disabled={busy}
                pending={retrying === item.id} spinnerOnly pendingLabel={t("Mengulang unggahan…", "Retrying upload…")}
                onClick={() => void submit([item])}>{t("Ulangi", "Retry")}</PendingButton>}
              {(item.status === "ready" || item.status === "failed") && <button type="button" className="cms-asset-icon" disabled={busy}
                title={t("Keluarkan dari antrean", "Remove from queue")} aria-label={t("Keluarkan " + item.file.name, "Remove " + item.file.name)}
                onClick={() => remove(item)}><Icon path={icons.close} size={16} /></button>}
            </div>
          </li>)}</ul>
        </section>}
      </div>
      <div className="cms-service-form-actions cms-asset-drawer-foot">
        <button type="button" disabled={busy} onClick={() => requestClose(dismiss)}>{pending ? t("Batal", "Cancel") : t("Tutup", "Close")}</button>
        <PendingButton type="submit" className="cms-primary" disabled={busy || !ready.length} pending={busy && retrying === undefined}
          pendingLabel={t("Mengunggah…", "Uploading…")}>{batchLabel ?? uploadLabel}</PendingButton>
      </div>
      </form>
      {confirmation}
    </>}
  </AssetDrawer>;
}

export function MediaLibraryPage({ admin, autoUpload, folders, mimeTypes, maxBytes }: UploadOptions & { admin: boolean; autoUpload: boolean }) {
  const { t, locale } = useLanguage();
  const [term, setTerm] = useState("");
  const [filter, setFilter] = useState({ folder: "", search: "", page: 1 });
  const [list, setList] = useState(false);
  const [revision, refresh] = useState(0);
  const [result, setResult] = useState<{ path: string; revision: number; data?: Envelope<Media[]>; error?: unknown }>();
  const { counts, loadCounts } = useMediaFolderCounts(folders);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [detail, setDetail] = useState<Media>();
  const [references, setReferences] = useState<Record<string, string[]>>({});
  const notify = useToast();
  const [actionError, setActionError] = useState<unknown>();
  const { confirmDestructive, confirmation } = useConfirm();
  const uploadButton = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const { folder, search, page } = filter;
  const query = new URLSearchParams({ page: String(page) });
  if (folder) query.set("folder", folder);
  if (search) query.set("search", search);
  const path = "admin/media?" + query.toString();
  const matching = result?.path === path ? result : undefined;
  const current = matching?.revision === revision ? matching : undefined;
  const pending = !current || term.trim() !== search;
  const data = pending ? matching?.data?.data.length ? matching.data : undefined : current?.data;
  const pagination = data?.meta?.pagination;
  const items = data?.data ?? [];

  useEffect(() => {
    if (!autoUpload) return;
    const frame = requestAnimationFrame(() => {
      uploadButton.current?.focus({ preventScroll: true });
      setUploadOpen(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [autoUpload]);

  useEffect(() => {
    const value = term.trim();
    if (value === search) return;
    const timer = window.setTimeout(() => setFilter(current => ({ ...current, search: value, page: 1 })), 300);
    return () => window.clearTimeout(timer);
  }, [term, search]);

  useEffect(() => {
    const controller = new AbortController();
    void api<Media[]>(path, "GET", undefined, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      const pagination = data.meta?.pagination;
      const lastPage = Math.max(1, pagination?.totalPages ?? 1);
      if (pagination && page > lastPage) {
        setFilter(current => ({ ...current, page: lastPage }));
        return;
      }
      setResult({ path, revision, data });
    }, error => {
      if (controller.signal.aborted) return;
      setResult(previous => ({ path, revision, error,
        data: previous?.path === path && previous.data?.data.length && retryableLoad(error) ? previous.data : undefined }));
    });
    return () => controller.abort();
  }, [path, revision, page]);

  async function copy(item: Media, inDialog = false) {
    await navigator.clipboard.writeText(new URL(item.url, window.location.origin).href);
    notify(t("URL disalin.", "URL copied."), "info", undefined, inDialog);
  }

  async function remove(item: Media) {
    try {
      await api("admin/media/" + encodeURIComponent(item.id), "DELETE");
      loadCounts(folders.includes(item.folder) ? ["", item.folder] : [""]);
    } catch (reason) {
      if (reason instanceof CmsError && reason.code === "MEDIA_IN_USE") {
        const paths = reason.details.flatMap(detail => detail.path ? [detail.path] : []);
        setReferences(current => ({ ...current, [item.id]: paths }));
      }
      throw reason;
    }
  }

  function removed() {
    setDetail(undefined);
    notify(t("Media dihapus.", "Media deleted."));
    refresh(value => value + 1);
    requestAnimationFrame(() => uploadButton.current?.focus());
  }

  function changeFolder(value: string) {
    const search = term.trim();
    setFilter(current => current.folder === value && current.search === search ? current : { folder: value, search, page: 1 });
  }

  function clearSearch() {
    setTerm("");
    setFilter(current => current.search ? { ...current, search: "", page: 1 } : current);
    searchInput.current?.focus();
  }

  function uploadFinished(destinations: string[]) {
    setFilter(current => ({ ...current, page: 1 }));
    refresh(value => value + 1);
    loadCounts(["", ...destinations]);
  }

  const heading = folder ? folderName(folder, locale) : t("Semua aset", "All assets");
  const uploadLabel = t("Unggah gambar", "Upload images");
  const folderLabel = t("Folder media", "Media folders");
  const folderOptions = ["", ...folders].map(value => {
    const count = counts[value];
    return {
      value,
      name: value ? folderName(value, locale) : t("Semua media", "All media"),
      count: count === null ? "—" : count?.toLocaleString(locale),
      countTitle: count === null ? t("Jumlah aset tidak tersedia", "Asset count unavailable") : count?.toLocaleString(locale),
    };
  });
  const selectedFolder = folderOptions.find(option => option.value === folder) ?? folderOptions[0];
  const retainedError = term.trim() === search && data ? matching?.error : undefined;
  const failedRead = pending ? retainedError : current?.error;
  const loadFailure = failedRead ? <LoadError error={failedRead} retained={!!data} compact={!!data} pending={pending}
    title={t("Pustaka media gagal dimuat", "Couldn’t load media")}
    refreshTitle={t("Pustaka media gagal diperbarui", "Could not refresh media")} retry={() => refresh(value => value + 1)} /> : null;
  const clearFilters = () => { setTerm(""); setFilter({ folder: "", search: "", page: 1 }); searchInput.current?.focus(); };

  return <div className="cms-assets">
    <header className="cms-gallery-page-head cms-asset-page-head">
      <div><h1>{t("Pustaka media", "Media Library")}</h1>
        <p>{t(...pageDescriptions.media)}</p></div>
      <button ref={uploadButton} type="button" className="cms-primary cms-gallery-add" onClick={() => setUploadOpen(true)}>
        <Icon path={icons.upload} size={18} />{uploadLabel}
      </button>
    </header>

    <div className="cms-asset-folders" role="group" aria-label={folderLabel}>
      {folderOptions.map(option => <button key={option.value} type="button" aria-pressed={folder === option.value} onClick={() => changeFolder(option.value)}>
        <Icon path={icons.folder} size={15} />{option.name}
        <span className="cms-asset-folder-count" data-loading={option.count === undefined} title={option.countTitle}>{option.count}</span>
      </button>)}
    </div>
    <div className="cms-asset-folder-select">
      <div className="cms-asset-folder-value" aria-hidden="true">
        <Icon path={icons.folder} size={17} />
        <span>{selectedFolder.name}</span>
        <span className="cms-asset-folder-count" data-loading={selectedFolder.count === undefined}>{selectedFolder.count}</span>
        <Icon path={icons.chevron} size={16} />
      </div>
      <select aria-label={folderLabel} value={folder} onChange={event => changeFolder(event.target.value)}>
        {folderOptions.map(option => <option key={option.value} value={option.value}>
          {option.count === undefined ? option.name : `${option.name} · ${option.count}`}
        </option>)}
      </select>
    </div>

    <div className="cms-asset-toolbar">
      <div className="cms-asset-search cms-composite-field">
        <Icon path={icons.search} size={17} />
        <input ref={searchInput} type="text" maxLength={120} value={term} aria-label={t("Cari media", "Search media")}
          placeholder={t("Cari nama file...", "Search filenames...")} onChange={event => setTerm(event.target.value)} />
        {term && <IconButton path={icons.close} label={t("Hapus pencarian", "Clear search")} onClick={clearSearch} />}
      </div>
      <div className="cms-asset-views" role="group" aria-label={t("Tampilan aset", "Asset view")}>
        <IconButton path={icons.grid} label={t("Tampilan kisi", "Grid view")} pressed={!list} onClick={() => setList(false)} />
        <IconButton path={icons.list} label={t("Tampilan daftar", "List view")} pressed={list} onClick={() => setList(true)} />
      </div>
    </div>

    <section className="cms-asset-collection" aria-labelledby="cms-asset-heading">
      <header className="cms-gallery-heading-group">
        <Icon path={moduleIcons.media} size={17} /><h2 id="cms-asset-heading">{heading}</h2>
        {pending && data && !loadFailure ? <LoadingStatus visible id="Memperbarui aset…" en="Updating assets…" />
          : pagination && <span>{pagination.total.toLocaleString(locale)} {t("aset", pagination.total === 1 ? "asset" : "assets")}</span>}
      </header>
      <Feedback error={actionError} />
      {loadFailure}
      {!data ? !loadFailure && <AssetSkeleton list={list} /> : items.length === 0 ? search
        ? <NoResults title={t("Tidak ada aset yang cocok dengan pencarian.", "No assets match your search.")} clear={clearFilters} />
        : <WorkspaceState kind={folder ? "folder" : "empty"}
          title={folder ? t("Folder ini kosong", "This folder is empty") : t("Belum ada media", "No media yet")}
          description={t("Unggah gambar untuk digunakan pada website TERANG.", "Upload images to use on the TERANG website.")}
          action={{ label: uploadLabel, run: () => setUploadOpen(true), primary: true }} />
        : <div className="cms-asset-grid" data-list={list} aria-busy={pending} inert={pending || !!loadFailure}>{items.map(item => <AssetCard key={item.id} item={item} list={list}
          admin={admin && !references[item.id]}
          detail={() => setDetail(item)}
          copy={() => { setActionError(undefined); void copy(item).catch(setActionError); }}
          remove={() => {
            setActionError(undefined);
            confirmDestructive(mediaDeletePrompt(item, locale), () => remove(item), removed);
          }} />)}</div>}
      {pagination && pagination.totalPages > 1 && <nav className="cms-asset-pagination" aria-label={t("Halaman media", "Media pages")}>
        <button type="button" disabled={pending || !!loadFailure || page <= 1} onClick={() => setFilter(current => ({ ...current, page: current.page - 1 }))}>{t("Sebelumnya", "Previous")}</button>
        <span>{page.toLocaleString(locale)} / {pagination.totalPages.toLocaleString(locale)}</span>
        <button type="button" disabled={pending || !!loadFailure || page >= pagination.totalPages} onClick={() => setFilter(current => ({ ...current, page: current.page + 1 }))}>{t("Berikutnya", "Next")}</button>
      </nav>}
    </section>

    {uploadOpen && <UploadDrawer folders={folders} mimeTypes={mimeTypes} maxBytes={maxBytes} activeFolder={folder}
      close={() => setUploadOpen(false)} uploaded={uploadFinished} />}
    {detail && <MediaDetail item={detail} admin={admin} references={references[detail.id]}
      close={() => setDetail(undefined)} copy={() => copy(detail, true)} remove={() => remove(detail)} removed={removed} />}
    {confirmation}
  </div>;
}
