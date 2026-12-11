"use client";
/* eslint-disable @next/next/no-img-element -- managed image URLs are already resized independently of the CMS. */
import { useEffect, useRef, useState } from "react";
import { api, CmsError, Empty, Feedback, labels, LanguageTabs, Loading, Modal, Panel, responseData, useConfirm, useLanguage, useUnsaved } from "./core";
import type { Locale } from "./core";
import { mediaFacts, MediaField, MediaPicker, MediaThumbnail } from "./media";
import type { Media } from "./media";
import { Icon } from "./icons";
import { VisualCollectionCard } from "./visual-collection-card";

export type Collection = "services" | "projects" | "gallery" | "clients" | "testimonials";
type Fields = Record<string, string | string[]>;
type Item = {
  id: string; order: number; isPublished: boolean; isFeatured?: boolean; isPlaceholder?: boolean; isApproved?: boolean;
  translations?: Record<Locale, Fields>; mediaId?: string | null; media?: Pick<Media, "url"> & Partial<Media>; name?: string; alt?: string; width?: number;
  slug?: string; objectPosition?: string; quote?: string; clientName?: string; role?: string; projectName?: string;
};
type Field = [key: keyof Item | string, id: string, en: string, type?: "long" | "number" | "optional"];
const localFields: Partial<Record<Collection, Field[]>> = {
  services: [["title", "Judul", "Title"], ["descriptionDesktop", "Deskripsi desktop", "Desktop description", "long"], ["descriptionCompact", "Deskripsi ringkas", "Compact description", "long"], ["capabilities", "Kapabilitas (satu per baris)", "Capabilities (one per line)", "long"]],
  projects: [["title", "Judul", "Title"], ["category", "Kategori", "Category"], ["imageAlt", "Teks alternatif gambar", "Image alt text"], ["annotation", "Anotasi (opsional)", "Annotation (optional)", "optional"], ["description", "Deskripsi (opsional)", "Description (optional)", "optional"]],
  gallery: [["title", "Judul", "Title"], ["alt", "Teks alternatif", "Alternative text"], ["description", "Deskripsi (opsional)", "Description (optional)", "optional"]],
};
const sharedFields: Partial<Record<Collection, Field[]>> = {
  projects: [["slug", "Slug (otomatis bila kosong)", "Slug (automatic if blank)", "optional"]],
  gallery: [["objectPosition", "Posisi gambar", "Image position", "optional"]],
  clients: [["name", "Nama", "Name"], ["alt", "Teks alternatif", "Alternative text"], ["width", "Lebar logo", "Logo width", "number"]],
  testimonials: [["quote", "Kutipan", "Quote", "long"], ["clientName", "Nama klien", "Client name"], ["role", "Jabatan", "Role"], ["projectName", "Nama proyek", "Project name"]],
};

function displayTitle(item: Item, locale: Locale) {
  return String(item.name || item.clientName || item.translations?.[locale]?.title || item.id);
}

export function Collections({ resource, admin, create }: { resource: Collection; admin: boolean; create: boolean }) {
  const { t, locale } = useLanguage();
  const [items, setItems] = useState<Item[]>();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [editing, setEditing] = useState<Partial<Item> | null>(create && resource !== "services" && resource !== "projects" ? {} : null);
  const [order, setOrder] = useState<string[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [success, setSuccess] = useState("");
  const [revision, revise] = useState(0);
  const { confirmDestructive, confirmation } = useConfirm();
  const path = "admin/" + resource;
  const grid = resource === "gallery" || resource === "clients";

  useEffect(() => {
    const controller = new AbortController();
    void api<Item[]>(path, "GET", undefined, controller.signal).then(result => setItems(result.data)).catch(reason => { if (!controller.signal.aborted) setError(reason); });
    return () => controller.abort();
  }, [path, revision]);

  async function mutate(url: string, method: string, input?: unknown) {
    setBusy(true); setError(undefined); setSuccess("");
    try {
      await api(url, method, input);
      revise(value => value + 1); setOrder(undefined); setSuccess(t("Perubahan disimpan.", "Changes saved."));
    } catch (reason) { setError(reason); } finally { setBusy(false); }
  }

  function deleteRecord(item: Item) {
    if (!admin || resource === "services" || resource === "projects") return;
    const gallery = resource === "gallery";
    const client = resource === "clients";
    const image = gallery || (client && (item.mediaId || item.media?.url)) ? { src: item.media?.url } : undefined;
    const label = gallery ? t("Hapus foto", "Delete photo") : client ? t("Hapus klien", "Delete client") : t("Hapus testimoni", "Delete testimonial");
    const description = gallery
      ? t("Foto ini akan dihapus dari galeri proyek. File di pustaka media tetap tersimpan.", "This photo will be removed from the project gallery. Its file will remain in the Media Library.")
      : client && image ? t("Klien ini akan dihapus dari daftar klien. File logo di pustaka media tetap tersimpan.", "This client will be removed from the client list. Its logo file will remain in the Media Library.")
      : client ? t("Klien ini akan dihapus dari daftar klien.", "This client will be removed from the client list.")
      : t("Testimoni ini akan dihapus dari CMS.", "This testimonial will be deleted from the CMS.");
    const { resolution, format } = mediaFacts(item.media ?? {});
    confirmDestructive({
      title: label + "?", label, description,
      warning: t("Tindakan ini tidak dapat dibatalkan.", "This action cannot be undone."),
      record: {
        name: displayTitle(item, locale), image,
        collection: t(labels[resource][0], labels[resource][1]),
        metadata: [resolution, format, item.projectName].filter((value): value is string => Boolean(value)),
      },
    }, async () => {
      await api(path + "/" + encodeURIComponent(item.id), "DELETE");
    }, () => {
      setError(undefined);
      setSuccess(t("Perubahan disimpan.", "Changes saved."));
      revise(value => value + 1);
    });
  }
  function move(from: number, to: number) {
    if (!order || from < 0 || to < 0 || to >= order.length) return;
    const next = [...order];
    const [selected] = next.splice(from, 1);
    next.splice(to, 0, selected);
    setOrder(next);
  }
  const filtered = items?.filter(item =>
    (!filter || (filter === "published" ? item.isPublished : filter === "hidden" ? !item.isPublished : filter === "featured" ? item.isFeatured : !item.isApproved)) &&
    (displayTitle(item, locale) + " " + displayTitle(item, locale === "id" ? "en" : "id")).toLowerCase().includes(search.trim().toLowerCase()),
  ) ?? [];
  if (resource === "gallery") return <><GalleryPage items={items} filtered={filtered} locale={locale} t={t} busy={busy} error={error} success={success} search={search} setSearch={setSearch} filter={filter} setFilter={setFilter} order={order} setOrder={setOrder} move={move} setEditing={setEditing} editing={editing} admin={admin} mutate={mutate} revise={revise} onDelete={deleteRecord} />{confirmation}</>;
  if (resource === "services") return <ServicesPage items={items} t={t} busy={busy} error={error} success={success}
    editing={editing} setEditing={setEditing} setError={setError} revise={revise} />;
  if (resource === "projects") return <ProjectsPage items={items} t={t} busy={busy} error={error} editing={editing} setEditing={setEditing} revise={revise} />;
  if (resource === "clients") return <><ClientsPage items={items} filtered={filtered} locale={locale} t={t} busy={busy} error={error} success={success}
    search={search} setSearch={setSearch} filter={filter} setFilter={setFilter} order={order} setOrder={setOrder} move={move} admin={admin}
    editing={editing} setEditing={setEditing} mutate={mutate} revise={revise} onDelete={deleteRecord} />{confirmation}</>;

  function actions(item: Item) {
    const url = path + "/" + encodeURIComponent(item.id);
    return <div className="cms-actions"><button disabled={busy} onClick={() => setEditing(item)}>{t("Edit", "Edit")}</button>
      <button disabled={busy} onClick={() => void mutate(url, "PUT", { isPublished: !item.isPublished })}>{item.isPublished ? t("Sembunyikan", "Unpublish") : t("Tampilkan", "Publish")}</button>
      {admin && <button disabled={busy} onClick={() => deleteRecord(item)}>{t("Hapus", "Delete")}</button>}</div>;
  }

  function status(item: Item) {
    return <div className="cms-actions"><span className="cms-badge" data-active={item.isPublished}>{item.isPublished ? t("Terbit", "Published") : t("Tersembunyi", "Unpublished")}</span>
      {item.isFeatured && <span className="cms-badge">{t("Unggulan", "Featured")}</span>}
      {item.isApproved !== undefined && <span className="cms-badge" data-active={item.isApproved}>{item.isApproved ? t("Disetujui", "Approved") : t("Menunggu persetujuan", "Awaiting approval")}</span>}</div>;
  }

  return <>
    <div className="cms-heading"><h1>{t(labels[resource][0], labels[resource][1])}</h1><button className="cms-primary" disabled={busy || !!order} onClick={() => setEditing({})}>{t("Tambah", "Add item")}</button></div>
    {resource === "testimonials" && <p className="cms-muted">{t("Testimoni dikelola di CMS dan tidak ditampilkan pada landing page.", "Testimonials are managed in the CMS and do not appear on the landing page.")}</p>}
    <Feedback error={error} success={success} />
    {error && <div><button onClick={() => { setError(undefined); revise(value => value + 1); }}>{t("Muat ulang", "Reload")}</button></div>}
    {!items && !error && <Loading />}
    {items && (order ? <Panel><h2>{t("Atur urutan", "Reorder items")}</h2><ol className="cms-stack">{order.map((id, index) => <li key={id} draggable={!busy} onDragStart={event => event.dataTransfer.setData("text/plain", id)} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); move(order.indexOf(event.dataTransfer.getData("text/plain")), index); }}><div className="cms-toolbar spread"><span><span aria-hidden="true">⠿ </span>{displayTitle(items.find(item => item.id === id)!, locale)}</span><div className="cms-actions"><button disabled={index === 0 || busy} onClick={() => move(index, index - 1)} aria-label={t("Pindah ke atas", "Move up")}>↑</button><button disabled={index === order.length - 1 || busy} onClick={() => move(index, index + 1)} aria-label={t("Pindah ke bawah", "Move down")}>↓</button></div></div></li>)}</ol><div className="cms-actions"><button disabled={busy} onClick={() => setOrder(undefined)}>{t("Batal", "Cancel")}</button><button disabled={busy} className="cms-primary" onClick={() => void mutate(path + "/reorder", "PATCH", { orderedIds: order })}>{t("Simpan urutan", "Save order")}</button></div></Panel> : <>
      <div className="cms-toolbar"><input className="cms-search" aria-label={t("Cari", "Search")} placeholder={t("Cari nama atau judul…", "Search names or titles…")} value={search} onChange={event => setSearch(event.target.value)} /><select aria-label={t("Filter status", "Filter by status")} value={filter} onChange={event => setFilter(event.target.value)}><option value="">{t("Semua status", "All statuses")}</option><option value="published">{t("Terbit", "Published")}</option><option value="hidden">{t("Tersembunyi", "Unpublished")}</option>{["clients", "testimonials"].includes(resource) && <option value="approval">{t("Menunggu persetujuan", "Awaiting approval")}</option>}</select><button disabled={items.length < 2 || busy} onClick={() => setOrder(items.map(item => item.id))}>{t("Atur urutan", "Reorder")}</button></div>
      {filtered.length === 0 ? <Empty /> : grid ? <div className="cms-grid">{filtered.map(item => <Panel key={item.id}>{item.media?.url && <img className="cms-image" src={item.media.url} alt="" loading="lazy" />}<h2>{displayTitle(item, locale)}</h2>{status(item)}{actions(item)}</Panel>)}</div> : <div className="cms-table"><table><thead><tr><th>{t("Nama", "Name")}</th><th>Status</th><th>{t("Urutan", "Order")}</th><th>{t("Aksi", "Actions")}</th></tr></thead><tbody>{filtered.map(item => <tr key={item.id}><td>{displayTitle(item, locale)}</td><td>{status(item)}</td><td>{item.order}</td><td>{actions(item)}</td></tr>)}</tbody></table></div>}
    </>)}
    {editing && <CollectionForm resource={resource} admin={admin} initial={editing} close={() => setEditing(null)} saved={() => { setEditing(null); revise(value => value + 1); setSuccess(t("Perubahan disimpan.", "Changes saved.")); }} />}
    {confirmation}
  </>;
}

function ServicesPage({ items, t, busy, error, success, editing, setEditing, setError, revise }: {
  items?: Item[]; t: (id: string, en: string) => string; busy: boolean; error: unknown; success: string;
  editing: Partial<Item> | null; setEditing: (item: Partial<Item> | null) => void; setError: (error: unknown) => void; revise: (updater: (value: number) => number) => void;
}) {
  const ordered = [...(items ?? [])].sort((a, b) => a.order - b.order);
  return <>
    <header className="cms-service-page-head"><div><h1>{t("Layanan", "Services")}</h1><p>{t("Kelola konten layanan yang ditampilkan pada website TERANG.", "Manage the service content displayed on the TERANG website.")}</p></div></header>
    <Feedback error={error} success={success} />
    {error && <div><button type="button" onClick={() => { setError(undefined); revise(value => value + 1); }}>{t("Muat ulang", "Reload")}</button></div>}
    {!items && !error ? <Loading /> : <section className="cms-services-list" aria-labelledby="cms-services-list-title">
      <header><Icon path="M4 5h16M4 12h16M4 19h16M8 3v4m8 3v4m-8 3v4" size={18} /><h2 id="cms-services-list-title">{t("Daftar layanan", "Service list")}</h2><span>{String(ordered.length).padStart(2, "0")}</span></header>
      <div className="cms-visual-collection-grid">{ordered.map((item, index) => <VisualCollectionCard key={item.id} item={item} kind="services" index={index} busy={busy} onEdit={() => setEditing(item)} />)}</div>
    </section>}
    {editing && <CollectionForm resource="services" admin={false} initial={editing} close={() => setEditing(null)} saved={() => { setEditing(null); revise(value => value + 1); }} />}
  </>;
}

function ProjectsPage({ items, t, busy, error, editing, setEditing, revise }: {
  items?: Item[]; t: (id: string, en: string) => string; busy: boolean; error: unknown;
  editing: Partial<Item> | null; setEditing: (item: Partial<Item> | null) => void; revise: (updater: (value: number) => number) => void;
}) {
  const ordered = [...(items ?? [])].sort((a, b) => a.order - b.order);
  return <>
    <header className="cms-service-page-head"><div><h1>{t("Proyek pilihan", "Featured Projects")}</h1><p>{t("Kelola proyek unggulan yang ditampilkan pada website TERANG.", "Manage featured projects displayed on the TERANG website.")}</p></div></header>
    <Feedback error={error} />
    {error && <div><button type="button" onClick={() => revise(value => value + 1)}>{t("Muat ulang", "Reload")}</button></div>}
    {!items && !error ? <Loading /> : <section className="cms-services-list" aria-labelledby="cms-projects-list-title">
      <header><Icon path="M3 8h18v12H3zM7 8V4h10v4" size={18} /><h2 id="cms-projects-list-title">{t("Daftar proyek", "Project list")}</h2><span>{String(ordered.length).padStart(2, "0")}</span></header>
      <div className="cms-visual-collection-grid">{ordered.map((item, index) => <VisualCollectionCard key={item.id} item={item} kind="projects" index={index} busy={busy} onEdit={() => setEditing(item)} />)}</div>
    </section>}
    {editing && <CollectionForm resource="projects" admin={false} initial={editing} close={() => setEditing(null)} saved={() => { setEditing(null); revise(value => value + 1); }} />}
  </>;
}

function ClientsPage({ items, filtered, locale, t, busy, error, success, search, setSearch, filter, setFilter, order, setOrder, move, admin, editing, setEditing, mutate, revise, onDelete }: {
  items?: Item[]; filtered: Item[]; locale: Locale; t: (id: string, en: string) => string; busy: boolean; error: unknown; success: string;
  search: string; setSearch: (value: string) => void; filter: string; setFilter: (value: string) => void; order?: string[]; setOrder: (value?: string[]) => void;
  move: (from: number, to: number) => void; admin: boolean; editing: Partial<Item> | null; setEditing: (item: Partial<Item> | null) => void;
  mutate: (url: string, method: string, input?: unknown) => Promise<void>; revise: (updater: (value: number) => number) => void; onDelete: (item: Item) => void;
}) {
  const ordered = [...(items ?? [])].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const sequence = new Map(ordered.map((item, index) => [item.id, index + 1]));
  const editingSequence = editing?.id ? sequence.get(editing.id) : undefined;
  const path = "admin/clients";
  const add = () => setEditing({});
  return <>
    <header className="cms-gallery-page-head"><div><h1>{t("Klien & Kepercayaan", "Clients & Trust")}</h1><p>{t("Kelola logo klien dan mitra yang ditampilkan pada website TERANG.", "Manage client and partner logos displayed on the TERANG website.")}</p></div><button type="button" className="cms-primary cms-gallery-add" disabled={busy || !!order} onClick={add}><Icon path="M12 5v14m-7-7h14" size={17} />{t("Tambah klien", "Add client")}</button></header>
    <Feedback error={error} success={success} />
    {error && <button type="button" onClick={() => revise(value => value + 1)}>{t("Muat ulang", "Reload")}</button>}
    <div className="cms-gallery-toolbar"><div className="cms-gallery-toolbar-left"><label><Icon path="M20 20l-4.5-4.5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z" size={17} /><input aria-label={t("Cari klien", "Search clients")} placeholder={t("Cari klien...", "Search clients...")} value={search} onChange={event => setSearch(event.target.value)} /></label><select aria-label={t("Filter status", "Filter by status")} value={filter} onChange={event => setFilter(event.target.value)}><option value="">{t("Semua status", "All statuses")}</option><option value="published">{t("Terbit", "Published")}</option><option value="hidden">{t("Disembunyikan", "Hidden")}</option><option value="approval">{t("Menunggu persetujuan", "Awaiting approval")}</option></select></div><button type="button" className="cms-gallery-reorder" disabled={!items || items.length < 2 || busy} onClick={() => setOrder(order ? undefined : ordered.map(item => item.id))}><Icon path="M4 7h16M4 12h16M4 17h16M8 4v6m8-1v6m-8-1v6" size={16} />{t("Atur urutan", "Reorder")}</button></div>
    {items && <section className="cms-services-list cms-gallery-list" aria-labelledby="cms-clients-list-title"><header><div className="cms-gallery-heading-group"><Icon path="M4 21v-3c0-4 16-4 16 0v3M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8" size={18} /><h2 id="cms-clients-list-title">{t("Daftar klien", "Client list")}</h2><span>{ordered.length} {t("klien", "clients")}</span></div></header>
      {order ? <div className="cms-gallery-order"><ol>{order.map((id, index) => <li key={id}><span>{String(index + 1).padStart(2, "0")}</span><strong>{displayTitle(ordered.find(item => item.id === id)!, locale)}</strong><div><button type="button" disabled={index === 0 || busy} aria-label={t("Pindah ke atas", "Move up")} onClick={() => move(index, index - 1)}>↑</button><button type="button" disabled={index === order.length - 1 || busy} aria-label={t("Pindah ke bawah", "Move down")} onClick={() => move(index, index + 1)}>↓</button></div></li>)}</ol><div className="cms-gallery-order-actions"><button type="button" onClick={() => setOrder(undefined)} disabled={busy}>{t("Batal", "Cancel")}</button><button type="button" className="cms-primary" disabled={busy} onClick={() => void mutate(path + "/reorder", "PATCH", { orderedIds: order })}>{t("Simpan urutan", "Save order")}</button></div></div> : ordered.length === 0 ? <div className="cms-client-empty"><Icon path="M4 21v-3c0-4 16-4 16 0v3M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8" size={22} /><h3>{t("Belum ada klien", "No clients yet")}</h3><p>{t("Tambahkan logo klien dan mitra melalui CMS untuk menampilkannya di sini.", "Add client and partner logos through the CMS to display them here.")}</p><button type="button" className="cms-primary" onClick={add}><Icon path="M12 5v14m-7-7h14" size={16} />{t("Tambah klien", "Add client")}</button></div> : filtered.length === 0 ? <Empty>{t("Tidak ada klien yang cocok dengan pencarian atau filter.", "No clients match this search or filter.")}</Empty> : <div className="cms-gallery-grid">{filtered.map(item => <ClientCard key={item.id} item={item} sequence={sequence.get(item.id) ?? 0} locale={locale} t={t} busy={busy} edit={() => setEditing(item)} menuAction={action => {
        const url = path + "/" + encodeURIComponent(item.id);
        if (action === "delete") onDelete(item);
        else void mutate(url, "PUT", { isPublished: !item.isPublished });
      }} admin={admin} />)}</div>}
    </section>}
    {!items && !error && <Loading />}
    {editing && <CollectionForm resource="clients" admin={admin} initial={editing} sequence={editingSequence} close={() => setEditing(null)} saved={() => { setEditing(null); revise(value => value + 1); }} />}
  </>;
}

function GalleryPage({ items, filtered, locale, t, busy, error, success, search, setSearch, filter, setFilter, order, setOrder, move, setEditing, editing, admin, mutate, revise, onDelete }: {
  items?: Item[]; filtered: Item[]; locale: Locale; t: (id: string, en: string) => string; busy: boolean; error: unknown; success: string;
  search: string; setSearch: (value: string) => void; filter: string; setFilter: (value: string) => void; order?: string[]; setOrder: (value?: string[]) => void;
  move: (from: number, to: number) => void; setEditing: (item: Partial<Item> | null) => void; editing: Partial<Item> | null; admin: boolean;
  mutate: (url: string, method: string, input?: unknown) => Promise<void>; revise: (updater: (value: number) => number) => void; onDelete: (item: Item) => void;
}) {
  const ordered = [...(items ?? [])].sort((a, b) => a.order - b.order);
  const sequence = new Map(ordered.map((item, index) => [item.id, index + 1]));
  const path = "admin/gallery";
  const add = () => setEditing({});
  return <>
    <header className="cms-gallery-page-head"><div><h1>{t("Galeri proyek", "Project Gallery")}</h1><p>{t("Kelola koleksi visual yang ditampilkan pada website TERANG.", "Manage the visual collection displayed on the TERANG website.")}</p></div><button className="cms-primary cms-gallery-add" disabled={busy || !!order} onClick={add}><Icon path="M12 5v14m-7-7h14" size={17} />{t("Tambah foto", "Add photo")}</button></header>
    <Feedback error={error} success={success} />
    {error && <button type="button" onClick={() => revise(value => value + 1)}>{t("Muat ulang", "Reload")}</button>}
    <div className="cms-gallery-toolbar"><div className="cms-gallery-toolbar-left"><label><Icon path="M20 20l-4.5-4.5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z" size={17} /><input aria-label={t("Cari foto", "Search photos")} placeholder={t("Cari foto...", "Search photos...")} value={search} onChange={event => setSearch(event.target.value)} /></label><select aria-label={t("Filter status", "Filter by status")} value={filter} onChange={event => setFilter(event.target.value)}><option value="">{t("Semua status", "All statuses")}</option><option value="published">{t("Terbit", "Published")}</option><option value="hidden">{t("Disembunyikan", "Hidden")}</option></select></div><button type="button" className="cms-gallery-reorder" disabled={!items || items.length < 2 || busy} onClick={() => setOrder(order ? undefined : ordered.map(item => item.id))}><Icon path="M4 7h16M4 12h16M4 17h16M8 4v6m8-1v6m-8-1v6" size={16} />{t("Atur urutan", "Reorder")}</button></div>
    <section className="cms-services-list cms-gallery-list" aria-labelledby="cms-gallery-list-title"><header><div className="cms-gallery-heading-group"><Icon path="M3 4h18v16H3zM3 15l5-5 4 4 3-3 6 5" size={18} /><h2 id="cms-gallery-list-title">{t("Koleksi galeri", "Gallery collection")}</h2><span>{ordered.length} {t("foto", "photos")}</span></div></header>
      {order ? <div className="cms-gallery-order"><ol>{order.map((id, index) => <li key={id}><span>{String(index + 1).padStart(2, "0")}</span><strong>{displayTitle(items!.find(item => item.id === id)!, locale)}</strong><div><button type="button" disabled={index === 0 || busy} aria-label={t("Pindah ke atas", "Move up")} onClick={() => move(index, index - 1)}>↑</button><button type="button" disabled={index === order.length - 1 || busy} aria-label={t("Pindah ke bawah", "Move down")} onClick={() => move(index, index + 1)}>↓</button></div></li>)}</ol><div className="cms-gallery-order-actions"><button type="button" onClick={() => setOrder(undefined)} disabled={busy}>{t("Batal", "Cancel")}</button><button type="button" className="cms-primary" disabled={busy} onClick={() => void mutate(path + "/reorder", "PATCH", { orderedIds: order })}>{t("Simpan urutan", "Save order")}</button></div></div> : <div className="cms-gallery-grid">{filtered.map(item => <GalleryCard key={item.id} item={item} sequence={sequence.get(item.id) ?? 0} locale={locale} t={t} busy={busy} edit={() => setEditing(item)} menuAction={action => {
        const url = path + "/" + encodeURIComponent(item.id);
        if (action === "delete") onDelete(item);
        else void mutate(url, "PUT", { isPublished: !item.isPublished });
      }} admin={admin} />)}</div>}
    </section>
    {editing && <CollectionForm resource="gallery" admin={admin} initial={editing} close={() => setEditing(null)} saved={() => { setEditing(null); revise(value => value + 1); }} />}
  </>;
}

function GalleryCard({ item, sequence, locale, t, busy, edit, menuAction, admin }: { item: Item; sequence: number; locale: Locale; t: (id: string, en: string) => string; busy: boolean; edit: () => void; menuAction: (action: "toggle" | "delete") => void; admin: boolean }) {
  const [open, setOpen] = useState(false);
  const { t: translate } = useLanguage();
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => { if (event.target instanceof Element && !event.target.closest(".cms-gallery-menu-wrap")) setOpen(false); };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", close); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", key); };
  }, [open]);
  const title = displayTitle(item, locale);
  return <article className="cms-gallery-card"><div className="cms-gallery-card-image">{item.mediaId ? <MediaThumbnail id={item.mediaId} alt={title} className="cms-gallery-thumb" style={{objectPosition:item.objectPosition || "50% 50%"}} /> : <span>{translate("Gambar tidak tersedia", "Image unavailable")}</span>}</div><div className="cms-gallery-card-content"><h3 title={title}>{title}</h3><div className="cms-gallery-status"><i data-published={item.isPublished} />{item.isPublished ? t("Terbit", "Published") : t("Disembunyikan", "Hidden")}</div><footer><span>{String(sequence).padStart(2, "0")}</span><button className="cms-gallery-icon" type="button" disabled={busy} aria-label={t("Edit foto " + title, "Edit photo " + title)} title={t("Edit", "Edit")} onClick={edit}><Icon path="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L9 17l-4 1 1-4Z" size={16} /></button><div className="cms-gallery-menu-wrap"><button className="cms-gallery-icon cms-gallery-more-trigger" type="button" aria-haspopup="menu" aria-expanded={open} aria-label={t("Aksi foto " + title, "Photo actions " + title)} title={t("Aksi lainnya", "More actions")} onClick={() => setOpen(value => !value)}><svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><circle cx="3" cy="8" r="1.25" /><circle cx="8" cy="8" r="1.25" /><circle cx="13" cy="8" r="1.25" /></svg></button>{open && <div className="cms-gallery-menu" role="menu"><button type="button" role="menuitem" onClick={() => { setOpen(false); menuAction("toggle"); }}>{item.isPublished ? t("Sembunyikan", "Hide") : t("Terbitkan", "Publish")}</button>{admin && <button className="is-destructive" disabled={busy} type="button" role="menuitem" onClick={event => { event.currentTarget.closest(".cms-gallery-menu-wrap")?.querySelector("button")?.focus(); setOpen(false); menuAction("delete"); }}>{t("Hapus foto", "Delete photo")}</button>}</div>}</div></footer></div></article>;
}

function ClientCard({ item, sequence, locale, t, busy, edit, menuAction, admin }: { item: Item; sequence: number; locale: Locale; t: (id: string, en: string) => string; busy: boolean; edit: () => void; menuAction: (action: "toggle" | "delete") => void; admin: boolean }) {
  const [open, setOpen] = useState(false);
  const { t: translate } = useLanguage();
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => { if (event.target instanceof Element && !event.target.closest(".cms-gallery-menu-wrap")) setOpen(false); };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", close); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", key); };
  }, [open]);
  const title = displayTitle(item, locale);
  return <article className="cms-gallery-card cms-client-card"><div className="cms-gallery-card-image cms-client-card-image">{item.mediaId ? <MediaThumbnail id={item.mediaId} alt={title} className="cms-client-logo" /> : <span>{translate("Logo tidak tersedia", "Logo unavailable")}</span>}</div><div className="cms-gallery-card-content"><h3 title={title}>{title}</h3><div className="cms-gallery-status"><i data-published={item.isPublished} />{item.isPublished ? t("Terbit", "Published") : t("Disembunyikan", "Hidden")}</div><footer><span>{String(sequence).padStart(2, "0")}</span><button className="cms-gallery-icon" type="button" disabled={busy} aria-label={t("Edit klien " + title, "Edit client " + title)} title={t("Edit", "Edit")} onClick={edit}><Icon path="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L9 17l-4 1 1-4Z" size={16} /></button><div className="cms-gallery-menu-wrap"><button className="cms-gallery-icon cms-gallery-more-trigger" type="button" aria-haspopup="menu" aria-expanded={open} aria-label={t("Aksi klien " + title, "Client actions " + title)} title={t("Aksi lainnya", "More actions")} onClick={() => setOpen(value => !value)}><svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><circle cx="3" cy="8" r="1.25" /><circle cx="8" cy="8" r="1.25" /><circle cx="13" cy="8" r="1.25" /></svg></button>{open && <div className="cms-gallery-menu" role="menu"><button type="button" role="menuitem" disabled={busy} onClick={() => { setOpen(false); menuAction("toggle"); }}>{item.isPublished ? t("Sembunyikan", "Hide") : t("Terbitkan", "Publish")}</button>{admin && <button className="is-destructive" type="button" role="menuitem" disabled={busy} onClick={event => { event.currentTarget.closest(".cms-gallery-menu-wrap")?.querySelector("button")?.focus(); setOpen(false); menuAction("delete"); }}>{t("Hapus klien", "Delete client")}</button>}</div>}</div></footer></div></article>;
}

function CollectionImageUpload({ variant, value, mediaUrl, alt, disabled, onChange, onUploadingChange }: {
  variant: "clients" | "gallery"; value?: string | null; mediaUrl?: string; alt: string; disabled: boolean; onChange: (media: Media) => void; onUploadingChange: (uploading: boolean) => void;
}) {
  const { t } = useLanguage();
  const galleryUpload = variant === "gallery";
  const folder = variant;
  const uploadTitle = galleryUpload ? t("Unggah foto galeri", "Upload gallery photo") : t("Unggah logo klien", "Upload client logo");
  const input = useRef<HTMLInputElement>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string>();
  const [retryFile, setRetryFile] = useState<File>();
  const [failedPreview, setFailedPreview] = useState(false);

  async function upload(file: File) {
    if (disabled || uploading) return;
    setUploading(true); onUploadingChange(true); setProgress(0); setUploadError(undefined); setRetryFile(undefined); setFailedPreview(false);
    const form = new FormData();
    form.set("folder", folder);
    form.set("file", file);
    try {
      const media = await new Promise<Media>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/cms/admin/media");
        xhr.setRequestHeader("X-Terang-CMS", "1");
        xhr.timeout = 60_000;
        xhr.upload.onprogress = event => { if (event.lengthComputable) setProgress(Math.round(event.loaded / event.total * 100)); };
        xhr.onerror = xhr.ontimeout = () => reject(new Error(t("Unggahan gagal. Periksa koneksi lalu coba lagi.", "Upload failed. Check your connection and try again.")));
        xhr.onload = () => void responseData<Media>(xhr.responseText, xhr.status, xhr.getResponseHeader("Retry-After"))
          .then(result => resolve(result.data), reject);
        xhr.send(form);
      });
      setProgress(100);
      onChange(media);
      setRetryFile(undefined);
    } catch (reason) {
      setRetryFile(file);
      setUploadError(reason instanceof Error && reason.message ? reason.message : t("Unggahan gagal. Coba lagi.", "Upload failed. Try again."));
    } finally {
      setUploading(false); onUploadingChange(false);
    }
  }

  function chooseFile() { if (!disabled && !uploading) input.current?.click(); }
  function selectFile(file?: File) { if (file) void upload(file); }
  const accept = "image/jpeg,image/png,image/webp,image/avif,image/gif";

  const previewAlt = alt || (galleryUpload ? t("Pratinjau foto galeri", "Gallery photo preview") : t("Pratinjau logo klien", "Client logo preview"));
  return <div className={`cms-client-logo-uploader${galleryUpload ? " cms-gallery-photo-uploader" : ""}`}>
    <input ref={input} className="cms-client-file-input" type="file" accept={accept} aria-label={uploadTitle} disabled={disabled || uploading} onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; selectFile(file); }} />
    {value ? <>
      <div className={`cms-client-selected-logo${galleryUpload ? " cms-gallery-selected-photo" : ""}`}>
        {mediaUrl && !failedPreview ? <img src={mediaUrl} alt={previewAlt} onError={() => setFailedPreview(true)} /> : !failedPreview ? <MediaThumbnail id={value} alt={previewAlt} className="cms-client-logo-preview-image" /> : <span className="cms-image-unavailable">{galleryUpload ? t("Foto tidak dapat dimuat.", "Photo could not be loaded.") : t("Logo tidak dapat dimuat.", "Logo could not be loaded.")}</span>}
      </div>
      <div className="cms-client-logo-selected-status" role="status"><span aria-hidden="true">✓</span>{galleryUpload ? t("Foto siap digunakan", "Photo ready to use") : t("Logo siap digunakan", "Logo ready to use")}</div>
      {uploading && <div className="cms-client-upload-progress"><progress aria-label={galleryUpload ? t("Progres unggahan foto", "Photo upload progress") : t("Progres unggahan logo", "Logo upload progress")} value={progress} max={100} /><small>{progress >= 100 ? t("Memvalidasi…", "Validating…") : `${progress}%`}</small></div>}
      <div className="cms-client-logo-actions"><button type="button" disabled={disabled || uploading} onClick={chooseFile}>{galleryUpload ? t("Ganti foto", "Replace photo") : t("Ganti logo", "Replace logo")}</button><button type="button" disabled={disabled || uploading} onClick={() => setPickerOpen(true)}>{t("Pilih dari pustaka media", "Choose from Media Library")}</button></div>
    </> : <>
      <div className={`cms-client-upload-dropzone${galleryUpload ? " cms-gallery-upload-dropzone" : ""}`} onDragOver={event => { event.preventDefault(); if (!disabled && !uploading) event.dataTransfer.dropEffect = "copy"; }} onDrop={event => { event.preventDefault(); if (!disabled && !uploading) selectFile(event.dataTransfer.files[0]); }}>
        <Icon path="M12 16V4m0 0L7 9m5-5 5 5M4 16v4h16v-4" size={24} />
        <strong>{galleryUpload ? t("Tarik dan lepas foto di sini", "Drag and drop a photo here") : t("Tarik dan lepas logo di sini", "Drag and drop a logo here")}</strong>
        <small>{t("JPEG, PNG, WebP, AVIF, GIF · Maksimal 10 MiB", "JPEG, PNG, WebP, AVIF, GIF · Up to 10 MiB")}</small>
        <button type="button" className="cms-primary" disabled={disabled || uploading} onClick={chooseFile}>{uploading ? t("Mengunggah…", "Uploading…") : galleryUpload ? t("Unggah foto", "Upload photo") : t("Unggah logo", "Upload logo")}</button>
      </div>
      <div className="cms-client-upload-or"><span>{t("atau", "or")}</span></div>
      <button className="cms-client-library-button" type="button" disabled={disabled || uploading} onClick={() => setPickerOpen(true)}>{t("Pilih dari pustaka media", "Choose from Media Library")}</button>
      {uploading && <div className="cms-client-upload-progress"><progress aria-label={galleryUpload ? t("Progres unggahan foto", "Photo upload progress") : t("Progres unggahan logo", "Logo upload progress")} value={progress} max={100} /><small>{progress >= 100 ? t("Memvalidasi…", "Validating…") : `${progress}%`}</small></div>}
    </>}
    {uploadError && <div className="cms-client-upload-error" role="alert"><span>{uploadError}</span>{retryFile && <button type="button" disabled={disabled || uploading} onClick={() => void upload(retryFile)}>{t("Coba lagi", "Retry")}</button>}</div>}
    {pickerOpen && <MediaPicker title={galleryUpload ? t("Pilih foto", "Choose a photo") : t("Pilih logo", "Choose a logo")} close={() => setPickerOpen(false)} folder={folder} onSelect={media => { onChange(media); setFailedPreview(false); }} />}
  </div>;
}

function CollectionForm({ initial, resource, admin, sequence, close, saved }: { initial: Partial<Item>; resource: Collection; admin: boolean; sequence?: number; close: () => void; saved: () => void }) {
  const { t } = useLanguage();
  const [locale, setLocale] = useState<Locale>("id");
  const [item, setItem] = useState(initial);
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const dirty = item !== initial;
  const { confirmDestructive, confirmation } = useConfirm();
  useUnsaved(dirty);
  const localized = localFields[resource];
  const shared = sharedFields[resource];
  const mediaRequired = resource === "gallery" || resource === "clients";
  const approval = admin && (resource === "clients" || resource === "testimonials");
  const needsMedia = resource !== "testimonials";
  const client = resource === "clients";

  function requestClose(dismiss: () => void) {
    if (busy || uploading) return;
    if (dirty) confirmDestructive({
      title: t("Buang perubahan yang belum disimpan?", "Discard unsaved changes?"),
      description: t("Perubahan sejak penyimpanan terakhir akan hilang.", "Changes since the last save will be lost."),
      label: t("Buang perubahan", "Discard changes"),
    }, undefined, dismiss);
    else dismiss();
  }

  function field([key, id, en, type]: Field, local: boolean) {
    const source = local ? item.translations?.[locale] : item as Record<string, unknown>;
    const raw = source?.[key];
    const value = Array.isArray(raw) ? raw.join("\n") : String(raw ?? (key === "width" ? 120 : ""));
    const set = (text: string) => {
      if (local) setItem(current => ({ ...current, translations: { id: current.translations?.id ?? {}, en: current.translations?.en ?? {}, [locale]: { ...current.translations?.[locale], [key]: text } } }));
      else setItem(current => ({ ...current, [key]: type === "number" && text !== "" ? Number(text) : text }));
    };
    const invalid = !!error && typeof error === "object" && "details" in error && (error.details as { path?: string }[]).some(issue => issue.path === (local ? "translations." + locale + "." + key : key));
    const props = { value, "aria-invalid": invalid || undefined, onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(event.target.value), required: type !== "optional" };
    return <label key={key}>{t(id, en)}{type === "long" || key === "description" ? <textarea {...props} /> : <input {...props} type={type === "number" ? "number" : "text"} min={type === "number" ? 1 : undefined} pattern={key === "slug" ? "[a-z0-9]+(?:\\-[a-z0-9]+)*" : undefined} />}{client && key === "alt" && <small className="cms-field-help">{t("Teks ini membantu teknologi pembaca layar menjelaskan logo.", "This text helps screen readers describe the logo.")}</small>}{gallery && key === "alt" && <small className="cms-field-help">{t("Teks alternatif membantu pembaca layar memahami isi foto.", "Alternative text helps screen readers understand the photo.")}</small>}{gallery && key === "objectPosition" && <small className="cms-field-help">{t("Menentukan titik fokus foto saat ditampilkan pada galeri.", "Sets the photo's focal point when displayed in the gallery.")}</small>}</label>;
  }
  const toggle = (key: "isPublished" | "isFeatured" | "isPlaceholder" | "isApproved", label: string) => <label className="cms-check"><input type="checkbox" checked={item[key] ?? key === "isPublished"} onChange={event => setItem(current => ({ ...current, [key]: event.target.checked }))} />{label}</label>;
  const service = resource === "services";
  const project = resource === "projects";
  const gallery = resource === "gallery";
  const visualEditor = service || project || gallery || client;
  const visualLabel = client ? t("KLIEN & KEPERCAYAAN", "CLIENTS & TRUST") : gallery ? t("GALERI PROYEK", "PROJECT GALLERY") : service ? t("LAYANAN", "SERVICE") : project ? t("PROYEK", "PROJECT") : t("GALERI", "GALLERY");
  const drawerTitle = client ? initial.id ? t("Edit klien", "Edit client") : t("Tambah klien", "Add client") : gallery ? initial.id ? t("Edit foto", "Edit photo") : t("Tambah foto", "Add photo") : service ? t("Edit layanan", "Edit service") : project ? t("Edit proyek", "Edit project") : t("Edit proyek", "Edit project");
  const drawerDescription = client ? initial.id ? t("Perbarui informasi klien.", "Update client information.") : t("Tambahkan klien baru ke website TERANG.", "Add a new client to the TERANG website.") : gallery ? initial.id ? t("Perbarui informasi foto galeri.", "Update gallery photo information.") : t("Tambahkan foto baru ke galeri proyek TERANG.", "Add a new photo to the TERANG project gallery.") : service ? t("Perbarui konten layanan studio.", "Update the studio service content.") : t("Perbarui konten proyek pilihan.", "Update the featured project content.");
  return <Modal drawer className={visualEditor ? "cms-service-drawer" : undefined} title={visualEditor ? drawerTitle : initial.id ? t("Edit item", "Edit item") : t("Tambah item", "Add item")} close={close} onRequestClose={requestClose}>
    {dismiss => <>
    {visualEditor && <header className="cms-service-drawer-head"><div><small>{client ? visualLabel : initial.id ? `${visualLabel} ${String(sequence ?? (initial.order ? Math.round(initial.order / 10) : 1)).padStart(2, "0")}` : visualLabel}</small><h2>{drawerTitle}</h2><p>{drawerDescription}</p></div><button type="button" aria-label={t("Tutup", "Close")} disabled={busy || uploading} onClick={() => requestClose(dismiss)}>×</button></header>}
    <Feedback error={error} />
    <form className={visualEditor ? "cms-service-form" : undefined} onSubmit={async event => {
      event.preventDefault();
      if (busy || uploading) return;
      const payload: Record<string, unknown> = { isPublished: item.isPublished ?? true };
      if (resource === "projects") payload.isFeatured = item.isFeatured ?? false;
      if (resource === "gallery") payload.isPlaceholder = item.isPlaceholder ?? false;
      if (approval) payload.isApproved = item.isApproved ?? false;
      if (needsMedia && (item.mediaId != null || !mediaRequired)) payload.mediaId = item.mediaId ?? null;
      if (mediaRequired && !item.mediaId) { setError(new CmsError(422, "VALIDATION_ERROR", "", [{ path: t(client ? "Logo klien" : gallery ? "Foto galeri" : "Gambar", client ? "Client logo" : gallery ? "Gallery photo" : "Image"), message: client ? t("Pilih logo klien.", "Choose a client logo.") : gallery ? t("Pilih foto galeri.", "Choose a gallery photo.") : "Pilih gambar." }])); return; }
      for (const [key, , , type] of shared ?? []) {
        const value = (item as Record<string, unknown>)[key];
        if (value !== undefined && (type !== "optional" || value !== "")) payload[key] = value;
      }
      if (localized) {
        const translations = { id: { ...item.translations?.id }, en: { ...item.translations?.en } };
        for (const language of ["id", "en"] as const) {
          const content = translations[language];
          const missing = localized.find(([key, , , type]) => type !== "optional" && !String(content[key] ?? "").trim());
          if (missing) { setLocale(language); setError(new CmsError(422, "VALIDATION_ERROR", "", [{ path: "translations." + language + "." + missing[0], message: "Wajib diisi." }])); return; }
          if (resource === "services" && typeof content.capabilities === "string") content.capabilities = content.capabilities.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
        }
        payload.translations = translations;
      }
      setBusy(true); setError(undefined);
      try { await api("admin/" + resource + (initial.id ? "/" + encodeURIComponent(initial.id) : ""), initial.id ? "PUT" : "POST", payload); dismiss(saved); }
      catch (reason) { setError(reason); setBusy(false); }
    }}>
      {(gallery || client) && (client ? <section className="cms-service-image-field cms-client-logo-field"><div className="cms-service-image-heading"><strong>{t("Logo klien", "Client logo")}</strong><small>{t("Logo yang akan ditampilkan pada website TERANG.", "Logo that will be displayed on the TERANG website.")}</small></div><CollectionImageUpload variant="clients" value={item.mediaId} mediaUrl={item.media?.url} alt={String(item.alt ?? "")} disabled={busy} onUploadingChange={setUploading} onChange={media => setItem(current => ({ ...current, mediaId: media.id, media: { url: media.url } }))} /></section> : <section className="cms-service-image-field cms-gallery-image-field cms-gallery-photo-field"><div className="cms-service-image-heading"><strong>{t("Foto galeri", "Gallery photo")}</strong><small>{t("Foto yang ditampilkan pada galeri website TERANG.", "Photo displayed in the TERANG website gallery.")}</small></div><CollectionImageUpload variant="gallery" value={item.mediaId} mediaUrl={item.media?.url} alt={String(item.translations?.[locale]?.alt ?? "")} disabled={busy} onUploadingChange={setUploading} onChange={media => setItem(current => ({ ...current, mediaId: media.id, media: { url: media.url } }))} /></section>)}
      {visualEditor && !client && !gallery && <div className="cms-service-language"><LanguageTabs value={locale} onChange={setLocale} /></div>}
      {localized && (service ? <><section className="cms-service-form-group"><h3>{t("Informasi utama", "Main information")}</h3>{localized.filter(([key]) => key !== "capabilities").map(spec => field(spec, true))}</section><section className="cms-service-form-group"><h3>{t("Kapabilitas", "Capabilities")}</h3>{field(localized.find(([key]) => key === "capabilities")!, true)}</section></> : project ? <><section className="cms-service-form-group"><h3>{t("Informasi utama", "Main information")}</h3>{localized.filter(([key]) => ["title", "category"].includes(String(key))).map(spec => field(spec, true))}</section><section className="cms-service-form-group"><h3>{t("Detail proyek", "Project details")}</h3>{localized.filter(([key]) => !["title", "category"].includes(String(key))).map(spec => field(spec, true))}{shared?.map(spec => field(spec, false))}</section></> : gallery ? <><section className="cms-service-form-group cms-gallery-info"><h3>{t("Informasi foto", "Photo information")}</h3><div className="cms-service-language cms-gallery-language"><LanguageTabs value={locale} onChange={setLocale} /></div>{localized.map(spec => field(spec, true))}{shared?.filter(([key]) => key !== "objectPosition").map(spec => field(spec, false))}</section><details className="cms-client-appearance cms-gallery-appearance"><summary>{t("Pengaturan tampilan foto", "Photo appearance settings")}</summary><div className="cms-client-appearance-body">{shared?.filter(([key]) => key === "objectPosition").map(spec => field(spec, false))}</div></details></> : <>{localized.map(spec => field(spec, true))}</>)}
      {!project && !gallery && !client && shared?.map(spec => field(spec, false))}
      {client && <><section className="cms-service-form-group cms-client-information"><h3>{t("Informasi klien", "Client information")}</h3>{shared?.filter(([key]) => key !== "width").map(spec => field(spec, false))}</section><details className="cms-client-appearance"><summary>{t("Pengaturan tampilan logo", "Logo appearance settings")}</summary><div className="cms-client-appearance-body"><label>{t("Lebar logo", "Logo width")}<div className="cms-client-width-control"><input aria-label={t("Lebar logo dalam piksel", "Logo width in pixels")} type="range" min="0" max="1000" value={Math.round(Math.log(Math.max(1, Number(item.width ?? 120))) / Math.log(2_147_483_647) * 1000)} onChange={event => setItem(current => ({ ...current, width: Math.max(1, Math.round(Math.exp(Number(event.target.value) / 1000 * Math.log(2_147_483_647)))) }))} /><output>{Number(item.width ?? 120)} px</output></div></label><div className="cms-client-width-preview" aria-label={t("Pratinjau ukuran logo", "Logo size preview")}>{item.mediaId ? item.media?.url ? <img src={item.media.url} alt="" style={{ width: `min(${Number(item.width ?? 120)}px, 100%)` }} /> : <MediaThumbnail id={item.mediaId} alt="" className="cms-client-width-preview-image" style={{ width: `min(${Number(item.width ?? 120)}px, 100%)` }} /> : <span>{t("Pilih logo untuk melihat pratinjau.", "Choose a logo to see its preview.")}</span>}</div></div></details></>}
      {needsMedia && !gallery && !client && <MediaField label={visualEditor ? service ? t("Gambar layanan", "Service image") : t("Gambar proyek", "Project image") : t("Gambar", "Image")} value={item.mediaId} folder={resource} allowClear={!mediaRequired} className={visualEditor ? "cms-service-image-field" : undefined} buttonLabel={visualEditor ? t(item.mediaId ? "Ganti gambar" : "Pilih gambar", item.mediaId ? "Replace image" : "Choose image") : undefined} change={media => setItem(current => ({ ...current, mediaId: media?.id ?? null }))} />}
      {visualEditor ? <><label className="cms-service-publication"><span><strong>{t("Publikasi", "Publication")}</strong><small>{client ? t("Logo hanya terlihat setelah disetujui.", "The logo is visible only after approval.") : gallery ? t("Tampilkan foto pada galeri website TERANG.", "Show the photo in the TERANG website gallery.") : t("Tampilkan di website", "Show on website")}</small></span><input type="checkbox" checked={item.isPublished ?? true} onChange={event => setItem(current => ({ ...current, isPublished: event.target.checked }))} /></label>{project && <label className="cms-service-publication"><span><strong>{t("Proyek unggulan", "Featured project")}</strong><small>{t("Tampilkan sebagai proyek pilihan", "Show as a featured project")}</small></span><input type="checkbox" checked={item.isFeatured ?? false} onChange={event => setItem(current => ({ ...current, isFeatured: event.target.checked }))} /></label>}{client && approval && <label className="cms-service-publication"><span><strong>{t("Persetujuan", "Approval")}</strong><small>{t("Persetujuan diperlukan sebelum logo dapat ditampilkan.", "Approval is required before the logo can be displayed.")}</small></span><input type="checkbox" checked={item.isApproved ?? false} onChange={event => setItem(current => ({ ...current, isApproved: event.target.checked }))} /></label>}</> : <>{toggle("isPublished", t("Terbit", "Published"))}{approval && toggle("isApproved", t("Disetujui", "Approved"))}</>}
      {visualEditor && <div className="cms-service-form-actions"><button type="button" disabled={busy || uploading} onClick={() => requestClose(dismiss)}>{t("Batal", "Cancel")}</button><button className="cms-primary" type="submit" disabled={busy || uploading}>{uploading ? t("Mengunggah…", "Uploading…") : busy ? t("Menyimpan…", "Saving…") : client && !initial.id ? t("Tambah klien", "Add client") : gallery && !initial.id ? t("Tambah foto", "Add photo") : t("Simpan perubahan", "Save changes")}</button></div>}
      {!visualEditor && <button className="cms-primary" type="submit" disabled={busy}>{busy ? t("Menyimpan…", "Saving…") : t("Simpan", "Save")}</button>}
    </form>
    {confirmation}
    </>}
  </Modal>;
}
