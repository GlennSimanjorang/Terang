"use client";
/* eslint-disable @next/next/no-img-element -- CMS displays arbitrary managed image URLs at their actual aspect ratio. */
import { useEffect, useRef, useState } from "react";
import { api, Feedback, labels, Modal, Panel, PendingButton, responseData, useConfirm, useLanguage, useToast, type DestructivePrompt, type Locale } from "./core";
import { CollectionSkeleton, SkeletonBlock } from "./skeleton";
import { LoadError, NoResults, WorkspaceState, retryableLoad } from "./workspace-state";
import { Icon } from "./icons";

export type Media = { id: string; url: string; originalFilename?: string | null; width: number; height: number; mimeType: string; size: number; folder: string; createdAt: string };
const folders = ["hero", "introduction", "capabilities", "services", "projects", "gallery", "clients", "contact", "invoices"];
type Upload = { id: number; file: File; percent?: number; status: "running" | "done" | "failed"; error?: unknown };

export function mediaName(item: Media) {
  return item.originalFilename || item.url.split("/").at(-1) || item.id;
}

const folderLabels: Record<string, readonly [string, string]> = {
  hero: ["Hero", "Hero"], introduction: ["Pengantar", "Introduction"], capabilities: ["Kapabilitas", "Capabilities"],
  services: labels.services, projects: labels.projects, gallery: labels.gallery, clients: labels.clients, contact: ["Kontak", "Contact"],
  invoices: ["Invoice", "Invoices"],
};

export function folderName(folder: string, locale: Locale) {
  return folderLabels[folder]?.[locale === "id" ? 0 : 1] ?? (folder || "—");
}

export function mediaFacts({ width, height, mimeType }: Partial<Pick<Media, "width" | "height" | "mimeType">>) {
  const resolution = width && height && width > 0 && height > 0 ? `${width} × ${height}` : undefined;
  const format = mimeType?.split("/")[1]?.split("+")[0]?.toUpperCase() || undefined;
  return { resolution, format };
}

export function mediaDeletePrompt(item: Media, locale: Locale): DestructivePrompt {
  const id = locale === "id";
  const { resolution, format } = mediaFacts(item);
  return {
    title: id ? "Hapus media?" : "Delete media?",
    description: id ? "Media berikut akan dihapus secara permanen dari pustaka media TERANG."
      : "This asset will be permanently deleted from the TERANG Media Library.",
    label: id ? "Hapus media" : "Delete media",
    pendingLabel: id ? "Menghapus…" : "Deleting…",
    warning: id ? "Tindakan ini tidak dapat dibatalkan." : "This action cannot be undone.",
    record: {
      name: mediaName(item), image: { src: item.url }, collection: item.folder ? folderName(item.folder, locale) : undefined,
      metadata: [resolution, format].filter((value): value is string => Boolean(value)),
    },
  };
}

export function uploadMedia(file: File, folder: string, onProgress: (percent: number) => void) {
  const form = new FormData();
  form.set("folder", folder);
  form.set("file", file);
  return new Promise<Media>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/cms/admin/media");
    xhr.setRequestHeader("X-Terang-CMS", "1");
    xhr.timeout = 60_000;
    xhr.upload.onprogress = event => {
      if (event.lengthComputable && event.total > 0) onProgress(Math.round(event.loaded / event.total * 100));
    };
    xhr.onerror = xhr.ontimeout = () => reject(new Error("Upload failed"));
    xhr.onload = () => void responseData<Media>(xhr.responseText, xhr.status, xhr.getResponseHeader("Retry-After")).then(result => resolve(result.data), reject);
    xhr.send(form);
  });
}

export function MediaThumbnail({ id, fallback, alt, className, style }: { id?: string | null; fallback?: string; alt: string; className?: string; style?: React.CSSProperties }) {
  const [lookup, setLookup] = useState<{ id: string; media?: Media; unavailable?: boolean }>();
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    void api<Media>("admin/media/" + encodeURIComponent(id), "GET", undefined, controller.signal)
      .then(result => setLookup({ id, media: result.data })).catch(() => { if (!controller.signal.aborted) setLookup({ id, unavailable: true }); });
    return () => controller.abort();
  }, [id]);
  const current = id && lookup?.id === id ? lookup : undefined;
  const src = id ? current?.media?.id === id ? current.media.url : undefined : fallback;
  if (current?.unavailable) return <span className="cms-image-unavailable" role="status">{alt}</span>;
  if (!src) return id && !current ? <SkeletonBlock className="cms-skel-thumb" /> : null;
  return <img className={className ?? "cms-image"} src={src} alt={alt} style={style} onError={() => id && setLookup({ id, unavailable: true })} />;
}

export function MediaLibrary({ admin, autoUpload = false, picker, folder: initialFolder = "", onSelect, onUploadingChange }: {
  admin?: boolean; autoUpload?: boolean; picker?: boolean; folder?: string; onSelect?: (item: Media) => void; onUploadingChange?: (uploading: boolean) => void;
}) {
  const { t, locale } = useLanguage();
  const [term, setTerm] = useState("");
  const [search, setSearch] = useState("");
  const [folder, setFolder] = useState(initialFolder);
  const [uploadFolder, setUploadFolder] = useState(initialFolder || "gallery");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [items, setItems] = useState<Media[]>();
  const [pending, setPending] = useState(true);
  const [loadError, setLoadError] = useState<unknown>();
  const loadedQuery = useRef<string>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [revision, revise] = useState(0);
  const [error, setError] = useState<unknown>();
  const notify = useToast();
  const uploadSequence = useRef(0);
  const activeUploads = useRef(new Set<number>());
  const [uploadOpen, setUploadOpen] = useState(autoUpload);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [selected, setSelected] = useState<Media>();
  const [detail, setDetail] = useState<Media>();
  const { confirmDestructive, confirmation } = useConfirm();
  const uploading = uploads.some(item => item.status === "running");

  useEffect(() => { onUploadingChange?.(uploading); }, [onUploadingChange, uploading]);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ page: String(page) });
    if (search) query.set("search", search);
    if (folder) query.set("folder", folder);
    void api<Media[]>("admin/media?" + query, "GET", undefined, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      loadedQuery.current = query.toString();
      setItems(result.data); setLoadError(undefined);
      setPages(result.meta?.pagination?.totalPages ?? 0);
    }).catch(reason => {
      if (controller.signal.aborted) return;
      setLoadError(reason);
      if (loadedQuery.current !== query.toString() || !retryableLoad(reason)) { setItems(undefined); setPages(0); }
    }).finally(() => { if (!controller.signal.aborted) setPending(false); });
    return () => controller.abort();
  }, [search, folder, page, revision]);

  function refresh() { setPending(true); setLoadError(undefined); revise(value => value + 1); }

  function clearFilters() { setTerm(""); setSearch(""); setFolder(""); setPage(1); refresh(); searchInput.current?.focus(); }

  async function upload(item: Upload) {
    if (activeUploads.current.has(item.id)) return;
    activeUploads.current.add(item.id);
    const update = (fields: Partial<Upload>) => setUploads(list => list.map(row => row.id === item.id ? { ...row, ...fields } : row));
    update({ status: "running", percent: undefined, error: undefined });
    try {
      await uploadMedia(item.file, uploadFolder, percent => update({ percent }));
      update({ status: "done", percent: 100 });
      setPage(1); refresh();
    } catch (reason) { update({ status: "failed", error: reason }); }
    finally { activeUploads.current.delete(item.id); }
  }

  return <div className="cms-stack">
    {!picker && <div className="cms-heading"><h1>{t("Pustaka media", "Media Library")}</h1><button className="cms-primary" onClick={() => setUploadOpen(!uploadOpen)}>{t("Unggah gambar", "Upload images")}</button></div>}
    {picker && <div><button onClick={() => setUploadOpen(!uploadOpen)}>{t("Unggah gambar", "Upload images")}</button></div>}
    {uploadOpen && <Panel><div className="cms-stack"><label>{t("Folder unggahan", "Upload folder")}<select value={uploadFolder} onChange={event => setUploadFolder(event.target.value)}>{folders.map(value => <option key={value}>{value}</option>)}</select></label>
      <label>{t("Pilih gambar", "Choose images")}<input type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif,image/gif" onChange={event => {
        const batch = Array.from(event.target.files ?? []).map((file): Upload => ({ id: ++uploadSequence.current, file, status: "running" }));
        event.target.value = "";
        setUploads(list => [...list, ...batch]); batch.forEach(item => void upload(item));
      }} /></label><small>JPEG, PNG, WebP, AVIF, GIF · 10 MiB</small></div></Panel>}
    {uploads.map(item => <Panel key={item.id}><strong>{item.file.name}</strong>{item.status === "running" && <div><progress aria-label={item.file.name} value={item.percent} max={100} /> <small>{item.percent === undefined ? t("Mengunggah…", "Uploading…") : item.percent === 100 ? t("Memvalidasi…", "Validating…") : item.percent + "%"}</small></div>}{item.status === "done" && <p className="cms-success">{t("Terunggah", "Uploaded")}</p>}{item.status === "failed" && <><Feedback error={item.error} /><button onClick={() => void upload(item)}>{t("Ulangi unggahan", "Retry upload")}</button></>}</Panel>)}
    <div className="cms-toolbar"><form className="cms-inline-form" onSubmit={event => {
      event.preventDefault();
      if (pending) return;
      setSearch(term.trim()); setPage(1); refresh();
    }}><input ref={searchInput} aria-label={t("Cari media", "Search media")} placeholder={t("Cari nama, ID atau jenis…", "Search name, ID or type…")} maxLength={120} value={term} onChange={event => setTerm(event.target.value)} />
      <PendingButton type="submit" disabled={pending} pending={pending && items !== undefined}
        pendingLabel={t("Memuat…", "Loading…")}>{t("Cari", "Search")}</PendingButton></form>
      <select aria-label={t("Filter folder", "Filter by folder")} value={folder} onChange={event => { setFolder(event.target.value); setPage(1); refresh(); }}><option value="">{t("Semua folder", "All folders")}</option>{folders.map(value => <option key={value}>{value}</option>)}</select></div>
    {!detail && <Feedback error={error} />}
    {Boolean(loadError) && <LoadError error={loadError} compact retained={!!items?.length}
      title={t("Gambar gagal dimuat", "Could not load images")}
      refreshTitle={t("Daftar gambar gagal diperbarui", "Could not refresh images")} retry={refresh} />}
    {pending ? <CollectionSkeleton kind="picker" /> : !items?.length ? !loadError && (search
      ? <NoResults title={t("Tidak ada gambar yang cocok.", "No matching images.")} clear={clearFilters} compact />
      : <WorkspaceState kind={folder ? "folder" : "empty"} compact
        title={folder ? t("Folder ini kosong", "This folder is empty") : t("Belum ada gambar", "No images yet")}
        description={t("Unggah gambar untuk digunakan di sini.", "Upload an image to use here.")}
        action={{ label: t("Unggah gambar", "Upload images"), run: () => setUploadOpen(true), primary: true }} />)
      : <div className="cms-grid" inert={!!loadError}>{items.map(item => <button key={item.id} type="button" aria-pressed={picker ? selected?.id === item.id : undefined} className="cms-media-card" onClick={() => picker ? setSelected(item) : setDetail(item)}><img className="cms-image" src={item.url} alt="" loading="lazy" /><strong>{mediaName(item)}</strong><small>{item.width} × {item.height}</small></button>)}</div>}
    <div className="cms-toolbar spread"><div className="cms-actions">{pages > 1 && <><button disabled={pending || !!loadError || page <= 1} onClick={() => { setPage(page - 1); setPending(true); }}>{t("Sebelumnya", "Previous")}</button><span>{page} / {pages}</span><button disabled={pending || !!loadError || page >= pages} onClick={() => { setPage(page + 1); setPending(true); }}>{t("Berikutnya", "Next")}</button></>}</div>
    {picker && <button type="button" className="cms-primary" disabled={!selected || uploading || (!!loadError && !retryableLoad(loadError))} onClick={() => selected && onSelect?.(selected)}>{t("Gunakan gambar", "Use image")}</button>}</div>
    {detail && <Modal title={mediaName(detail)} close={() => setDetail(undefined)}><div className="cms-stack"><img className="cms-image" src={detail.url} alt={mediaName(detail)} /><div>{detail.mimeType} · {Math.ceil(detail.size / 1024)} KiB · {detail.width} × {detail.height} · {detail.folder} · {new Date(detail.createdAt).toLocaleDateString(locale)}</div><a href={detail.url} target="_blank" rel="noreferrer">{detail.url}</a><Feedback error={error} /><div className="cms-actions">
      <button onClick={async () => { setError(undefined); try { await navigator.clipboard.writeText(new URL(detail.url, location.origin).href); notify(t("URL disalin.", "URL copied."), "info", undefined, true); } catch (reason) { setError(reason); } }}>{t("Salin URL", "Copy URL")}</button>
      {admin && <button onClick={() => confirmDestructive(mediaDeletePrompt(detail, locale), async () => {
        await api("admin/media/" + encodeURIComponent(detail.id), "DELETE");
      }, () => { setDetail(undefined); setPage(1); refresh(); notify(t("Gambar dihapus.", "Image deleted.")); })}>{t("Hapus", "Delete")}</button>}
    </div></div></Modal>}
    {confirmation}
  </div>;
}

export function MediaPicker({ title, folder, close, onSelect }: {
  title: string; folder: string; close: () => void; onSelect: (item: Media) => void;
}) {
  const [uploading, setUploading] = useState(false);
  return <Modal title={title} close={close} drawer onRequestClose={dismiss => { if (!uploading) dismiss(); }}>
    {dismiss => <MediaLibrary picker folder={folder} onUploadingChange={setUploading} onSelect={item => { onSelect(item); dismiss(); }} />}
  </Modal>;
}

export function MediaField({ label, value, folder, change, allowClear = true, className, buttonLabel, supportingText, disabled, validation, validationMessage }: {
  label: string; value?: string | null; folder: string; change: (item: Media | null) => void; allowClear?: boolean; className?: string; buttonLabel?: string; supportingText?: string; disabled?: boolean;
  validation?: { name: string; "aria-invalid"?: true; "aria-describedby"?: string };
  validationMessage?: React.ReactNode;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const content = <><MediaThumbnail id={value} alt={label} className={className ? "cms-image cms-service-image" : undefined} /><div className="cms-actions"><button {...validation} type="button" disabled={disabled} onClick={() => setOpen(true)}>{className && value && <Icon path="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L9 17l-4 1 1-4Z" size={16} />}{buttonLabel ?? (value ? t("Ganti gambar", "Replace image") : t("Pilih gambar", "Choose image"))}</button>{value && allowClear && <button className={className ? "cms-service-clear-image" : undefined} type="button" disabled={disabled} onClick={() => change(null)}>{t("Lepas gambar", "Clear image")}</button>}</div>
    {validationMessage}
    {open && <MediaPicker title={t("Pilih gambar", "Choose image")} close={() => setOpen(false)} folder={folder} onSelect={change} />}</>;
  return className ? <div className={["cms-stack", className].join(" ")}><div className="cms-service-image-heading"><strong>{label}</strong><small>{supportingText ?? t("Gambar yang ditampilkan pada website.", "Image displayed on the website.")}</small></div>{content}</div> : <fieldset className="cms-stack"><legend>{label}</legend>{content}</fieldset>;
}
