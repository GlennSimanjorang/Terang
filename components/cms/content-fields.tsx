"use client";

import { CmsError, useLanguage, type ConfirmDestructive } from "./core";
import { useState } from "react";
import type { ReactNode } from "react";
import type { Field } from "./content-sections";
import { Icon } from "./icons";

export type Obj = Record<string, unknown>;
const chevron = "m6 9 6 6 6-6";

function ItemDisclosure({ summary, children, startOpen }: { summary: ReactNode; children: ReactNode; startOpen: boolean }) {
  const [open, setOpen] = useState(startOpen);
  return <details open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{summary}</summary>
    {children}
  </details>;
}

const fieldLabels: Record<string, string> = {
  label: "Label", heading: "Judul", headingLine1: "Judul baris pertama", headingLine2: "Judul baris kedua", headingFirst: "Judul pertama", headingSecond: "Judul kedua", headingFirstLine: "Judul baris pertama", headingSecondLine: "Judul baris kedua",
  title: "Judul", description: "Deskripsi", bodyDesktop: "Isi desktop", bodyCompact: "Isi ringkas", bodyResponsive: "Isi responsif", bodyTablet: "Isi tablet", bodyMobile: "Isi seluler", eyebrow: "Label judul",
  openMenu: "Buka menu", closeMenu: "Tutup menu", menuHeading: "Judul menu", annotation: "Anotasi", imageAlt: "Teks alternatif gambar", imageCaption: "Keterangan gambar",
  captionDesktop: "Keterangan desktop", captionResponsive: "Keterangan responsif", annotationDesktop: "Anotasi desktop", annotationTablet: "Anotasi tablet", annotationMobile: "Anotasi seluler",
  ogTitle: "Judul Open Graph", ogDescription: "Deskripsi Open Graph", ogImageAlt: "Teks alternatif Open Graph", homeLabel: "Label beranda", headerCta: "Tombol header",
  items: "Item navigasi", stages: "Tahapan", columns: "Kolom", category: "Kategori", navigation: "Navigasi footer", detail: "Detail layanan", openDetails: "Buka detail", whatWeDo: "Yang kami kerjakan",
  mediaLabel: "Label media", navigationLabel: "Label navigasi", socialLabel: "Label media sosial", contactTitle: "Judul kontak", copyright: "Hak cipta", tagline: "Slogan", support: "Teks pendukung", closing: "Penutup",
  explore: "Jelajahi", viewAll: "Lihat semua", previous: "Sebelumnya", next: "Berikutnya", close: "Tutup", capabilities: "Kapabilitas", contactCta: "Tombol kontak", workCta: "Tombol proyek", scrollCue: "Ajakan gulir",
  logosLabel: "Label logo", note: "Catatan", introduction: "Pengantar", placeholder: "Teks pengganti", cta: "Tombol", switchTo: "Ganti bahasa",
};

export function record(value: unknown): Obj { return value && typeof value === "object" && !Array.isArray(value) ? value as Obj : {}; }

const englishLabels: Record<string, string> = {
  headingLine1: "Heading line 1", headingLine2: "Heading line 2",
  headingFirstLine: "Heading line 1", headingSecondLine: "Heading line 2",
  headingFirst: "First heading", headingSecond: "Second heading", imageAlt: "Image alternative text",
  imageCaption: "Image caption", support: "Supporting text", bodyResponsive: "Responsive body copy",
  workCta: "Projects button", contactCta: "Contact button", homeLabel: "Home label", headerCta: "Header button",
};
function issuePath(path?: string) {
  return path?.replace(/^content\./, "").replace(/\.(\d+)(?=\.|$)/g, "[$1]");
}

export function issuesWithin(error: unknown, path: string) {
  return error instanceof CmsError && error.details.some(detail => {
    const key = issuePath(detail.path);
    return key === path || key?.startsWith(path + ".") || key?.startsWith(path + "[");
  });
}

export function fieldIssue(error: unknown, path: string) {
  return error instanceof CmsError ? error.details.find(detail => issuePath(detail.path) === path) : undefined;
}

export function firstIssuePath(error: unknown) {
  return error instanceof CmsError ? issuePath(error.details[0]?.path) : undefined;
}

export function FormFields({ fields, data, set, path, error, confirmRemoval }: {
  fields: Field[]; data: Obj; set: (data: Obj) => void; path: string; error: unknown; confirmRemoval?: ConfirmDestructive;
}) {
  const { t } = useLanguage();
  return <>{fields.map(field => {
    const key = typeof field === "string" ? field : field.key;
    const current = path ? path + "." + key : key;
    const english = englishLabels[key] ?? key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, value => value.toUpperCase());
    const label = t(fieldLabels[key] || english, english);
    if (typeof field !== "string") {
      if (!field.array) return <fieldset key={key} className="cms-stack"><legend>{label}</legend>
        <FormFields fields={field.fields} data={record(data[key])} set={value => set({ ...data, [key]: value })} path={current} error={error} confirmRemoval={confirmRemoval} />
      </fieldset>;

      const rows = Array.isArray(data[key]) ? data[key].map(record) : [];
      const editableLength = key !== "items" && key !== "navigation";
      const issue = fieldIssue(error, current);
      return <div key={key} className="cms-content-items" data-field-path={current}>
        <h3>{label} <small>{rows.length}</small></h3>
        {issue && <small className="cms-field-issue">{t(issue.message, "Review these items.")}</small>}
        {rows.map((row, index) => {
          const number = String(index + 1).padStart(2, "0");
          const rowPath = current + "[" + index + "]";
          const title = [row.title, row.label, row.id].find(value => typeof value === "string" && value.trim()) as string | undefined;
          const issue = issuesWithin(error, rowPath);
          return <div className="cms-content-item" key={index} data-invalid={issue || undefined}>
            <ItemDisclosure startOpen={!title} summary={<><span className="cms-content-order">{number}</span><span className="cms-content-item-label">
                <strong>{title || t("Item baru", "New item")}</strong>
                {typeof row.description === "string" && row.description && <small>{row.description}</small>}
              </span><Icon path={chevron} size={15} /></>}>
              <div className="cms-content-item-fields"><FormFields fields={field.fields} data={row} path={rowPath} error={error} confirmRemoval={confirmRemoval}
                set={value => set({ ...data, [key]: rows.map((item, i) => i === index ? value : item) })} /></div>
            </ItemDisclosure>
            {editableLength && confirmRemoval && <button type="button" className="cms-content-icon-button cms-content-remove"
              aria-label={t("Hapus item " + number, "Remove item " + number)} title={t("Hapus item", "Remove item")}
              onClick={() => confirmRemoval({
                title: t("Hapus item dari draf?", "Remove item from draft?"),
                description: t("Item ini akan dihapus dari isian. Situs terbit tidak berubah hingga draf diterbitkan.", "This item will be removed from your edits. The published site changes only when the draft is published."),
                label: t("Hapus item", "Remove item"),
                record: title ? { name: title } : undefined,
              }, () => set({ ...data, [key]: rows.filter((_, i) => i !== index) }))}>
              <Icon path="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7" size={16} />
            </button>}
          </div>;
        })}
        {editableLength && <button type="button" className="cms-content-add" onClick={() => set({ ...data, [key]: [...rows, {}] })}>
          <Icon path="M12 5v14M5 12h14" size={16} />{t("Tambah item", "Add item")}
        </button>}
      </div>;
    }

    const value = typeof data[key] === "string" ? data[key] as string : "";
    const limit = current === "seo.title" ? 60 : /^seo\.(description|ogDescription)$/.test(current) ? 160 : /^hero.headingLine[12]$/.test(current) ? 16 : undefined;
    const issue = fieldIssue(error, current);
    const hint = "cms-field-" + current;
    const props = {
      value, name: current, maxLength: limit, "aria-invalid": Boolean(issue) || undefined,
      "aria-describedby": [limit ? hint + "-limit" : "", issue ? hint + "-error" : ""].filter(Boolean).join(" ") || undefined,
      readOnly: key === "id", onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set({ ...data, [key]: event.target.value }),
    };
    return <label key={key}>{label}
      {/body|description|annotation|support|introduction/i.test(key) ? <textarea {...props} /> : <input {...props} />}
      {limit && <small id={hint + "-limit"}>{value.length} / {limit}</small>}
      {issue && <small className="cms-field-issue" id={hint + "-error"}>{t(issue.message, "Review this value.")}</small>}
    </label>;
  })}</>;
}
