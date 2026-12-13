"use client";

import { publicationLabels, useLanguage, type Locale } from "./core";
import { Icon } from "./icons";
import { MediaThumbnail } from "./media";

export type VisualItem = {
  id: string; mediaId?: string | null; isPublished: boolean; isFeatured?: boolean;
  translations?: Partial<Record<Locale, Record<string, string | string[]>>>;
};

export function VisualCollectionCard({ item, kind, index, busy, onEdit }: {
  item: VisualItem; kind: "services" | "projects"; index: number; busy: boolean; onEdit: () => void;
}) {
  const { t, locale } = useLanguage();
  const content = item.translations?.[locale] ?? item.translations?.id ?? {};
  const title = String(content.title ?? item.id);
  const description = kind === "services"
    ? String(content.descriptionCompact || content.descriptionDesktop || "")
    : String(content.description ?? "");
  const identifier = kind === "services" ? t("LAYANAN", "SERVICE") : t("PROYEK", "PROJECT");
  return <article className="cms-visual-card">
    <div className="cms-visual-card-image">{item.mediaId ? <MediaThumbnail id={item.mediaId} alt={title} /> : <span>{t("Gambar tidak tersedia", "Image unavailable")}</span>}</div>
    <div className="cms-visual-card-body">
      <div className="cms-visual-card-meta"><strong>{identifier} {String(index + 1).padStart(2, "0")}</strong><span data-published={item.isPublished}>{item.isPublished ? t(...publicationLabels.published) : t("Tersembunyi", "Unpublished")}</span></div>
      <h3>{title}</h3>{description && <p>{description}</p>}
      <footer>{kind === "projects" && <span className="cms-visual-featured" data-featured={item.isFeatured}>{item.isFeatured ? t("Unggulan", "Featured") : t("Tidak unggulan", "Not featured")}</span>}<button type="button" disabled={busy} onClick={onEdit}><Icon path="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L9 17l-4 1 1-4Z" size={16} />{t("Edit", "Edit")}</button></footer>
    </div>
  </article>;
}
