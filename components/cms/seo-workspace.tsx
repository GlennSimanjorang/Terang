"use client";
/* eslint-disable @next/next/no-img-element -- Managed previews preserve the original media URLs. */

import { useEffect, useState, type FormEventHandler, type ReactNode, type RefObject } from "react";
import { api, useLanguage, type Locale } from "./core";
import { SkeletonBlock } from "./skeleton";
import { fieldIssue, type Obj } from "./content-fields";
import { Icon, moduleIcons } from "./icons";
import { MediaPicker, type Media } from "./media";

const icons = {
  search: moduleIcons.seo,
  share: "M8 11l8-5m-8 7 8 5M8 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm14-7a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm0 14a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  desktop: "M3 4h18v13H3zm5 17h8m-4-4v4",
  mobile: "M8 2h8v20H8zm3 17h2",
  check: "m5 12 4 4L19 6",
  warn: "M12 8v5m0 3v.5M3 19h18L12 4z",
  dash: "M6 12h12",
};
const titleLength = 60;
const descriptionLength = 160;

function text(value: unknown) {
  return typeof value === "string" ? value : undefined;
}

function imageSource(value?: string) {
  if (value?.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) return value;
  try {
    if (value && ["https:", "http:"].includes(new URL(value).protocol)) return value;
  } catch { /* Invalid stored image URL. */ }
}

function SeoCard({ title, description, icon, actions, children }: {
  title: string; description?: string; icon?: string; actions?: ReactNode; children: ReactNode;
}) {
  return <section className="cms-seo-card">
    <header>
      {icon && <span className="cms-seo-card-icon"><Icon path={icon} size={17} /></span>}
      <div><h2>{title}</h2>{description && <p>{description}</p>}</div>
      {actions}
    </header>
    {children}
  </section>;
}

function SeoField({ name, label, value, change, error, multiline, limit, count, helper, placeholder, reset }: {
  name: string; label: string; value: string; change: (value: string) => void; error: unknown;
  multiline?: boolean; limit?: number; count?: boolean; helper?: string; placeholder?: string; reset?: () => void;
}) {
  const { t } = useLanguage();
  const issue = fieldIssue(error, "seo." + name);
  const id = "cms-seo-" + name;
  const length = value.length;
  const state = !length ? "empty" : !limit || length < limit * .9 ? "good" : length <= limit ? "near" : "over";
  const hint = state === "good" ? t("Dalam rekomendasi", "Within recommendation")
    : state === "near" ? t("Mendekati batas rekomendasi", "Approaching recommendation")
    : state === "over" ? t("Melebihi rekomendasi", "Exceeds recommendation") : t("Belum diisi", "Empty");
  const attributes = {
    id, name: "seo." + name, value, placeholder,
    "aria-invalid": issue ? true : undefined,
    "aria-describedby": [
      limit || count ? id + "-count" : "", helper ? id + "-help" : "", issue ? id + "-error" : "",
    ].filter(Boolean).join(" ") || undefined,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => change(event.target.value),
  };
  return <div className="cms-seo-field">
    <label htmlFor={id}>{label}</label>
    {multiline ? <textarea {...attributes} rows={3} /> : <input {...attributes} />}
    {limit && <progress className="cms-seo-meter" aria-hidden="true" data-state={state} value={Math.min(length, limit)} max={limit} />}
    {(limit || count) && <div className="cms-seo-length" id={id + "-count"} data-state={limit ? state : "empty"}>
      {limit && <span>{hint}</span>}<span>{limit ? `${length} / ${limit}` : t(`${length} karakter`, `${length} characters`)}</span>
    </div>}
    {helper && <small id={id + "-help"}>{helper}</small>}
    {reset && <button type="button" className="cms-seo-text-button" onClick={reset}>{t("Gunakan metadata SEO", "Use SEO metadata")}</button>}
    {issue && <small className="cms-field-issue" id={id + "-error"}>{t(issue.message, "Review this value.")}</small>}
  </div>;
}

function SearchPreview({ title, description, host, locale }: { title: string; description: string; host?: string; locale: Locale }) {
  const { t } = useLanguage();
  const [mobile, setMobile] = useState(false);
  const desktopLabel = t("Pratinjau desktop", "Desktop preview");
  const mobileLabel = t("Pratinjau seluler", "Mobile preview");
  return <SeoCard icon={icons.search} title={t("Pratinjau pencarian", "Search preview")} description="Google Search"
    actions={<div className="cms-section-devices cms-seo-devices" role="group" aria-label={t("Perangkat pratinjau", "Preview device")}>
      <button type="button" aria-pressed={!mobile} aria-label={desktopLabel} title={desktopLabel} onClick={() => setMobile(false)}><Icon path={icons.desktop} size={16} /></button>
      <button type="button" aria-pressed={mobile} aria-label={mobileLabel} title={mobileLabel} onClick={() => setMobile(true)}><Icon path={icons.mobile} size={16} /></button>
    </div>}>
    <div className="cms-seo-search-result" data-mobile={mobile}>
      <div className="cms-seo-search-site">
        <span className="cms-seo-favicon"><img src="/assets/branding/logo-icon.png" alt="" width="20" height="20" /></span>
        <div><strong>TERANG</strong><small>{host ?? t("Domain belum dikonfigurasi", "Domain unavailable")} <span aria-hidden="true">›</span> /{locale}</small></div>
      </div>
      <p className="cms-seo-search-title">{title || t("Judul halaman", "Page title")}</p>
      <p className="cms-seo-search-description">{description || t("Meta deskripsi", "Meta description")}</p>
    </div>
    <small>{t("Simulasi tampilan hasil pencarian. Tampilan sebenarnya dapat berbeda.", "Search result simulation. Actual appearance may vary.")}</small>
  </SeoCard>;
}

type PreviewImage = { src?: string; loading: boolean; unavailable: boolean };

function ImagePreview({ image, alt, fail }: { image: PreviewImage; alt: string; fail: (url: string) => void }) {
  const { t } = useLanguage();
  const src = image.src;
  return image.loading ? <SkeletonBlock className="cms-skel-fill" />
    : src && !image.unavailable ? <img src={src} alt={alt} onError={() => fail(src)} />
    : <span>{image.unavailable ? t("Gambar tidak tersedia", "Image unavailable") : t("Belum ada gambar", "No image selected")}</span>;
}

function SocialPreview({ data, host, image, fail }: { data: Obj; host?: string; image: PreviewImage; fail: (url: string) => void }) {
  const { t } = useLanguage();
  const title = text(data.ogTitle);
  const description = text(data.ogDescription);
  const useTitle = title === undefined;
  const useDescription = description === undefined;
  const fallback = useTitle && useDescription ? t("Judul dan deskripsi memakai metadata SEO.", "Title and description use SEO metadata.")
    : useTitle ? t("Judul memakai judul halaman.", "Title uses the page title.")
    : useDescription ? t("Deskripsi memakai meta deskripsi.", "Description uses the meta description.") : undefined;
  return <SeoCard icon={icons.share} title={t("Pratinjau berbagi sosial", "Social sharing preview")}>
    <div className="cms-seo-social-result">
      <div className="cms-seo-image cms-seo-social-image"><ImagePreview image={image} alt={text(data.ogImageAlt) ?? ""} fail={fail} /></div>
      <div className="cms-seo-social-text">
        <small>{host ?? t("Domain belum dikonfigurasi", "Domain unavailable")}</small>
        <p className="cms-seo-social-title">{(title ?? text(data.title)) || t("Judul belum diisi", "Title is empty")}</p>
        <p>{(description ?? text(data.description)) || t("Deskripsi belum diisi", "Description is empty")}</p>
      </div>
    </div>
    {fallback && <small>{fallback}</small>}
  </SeoCard>;
}

function MetadataSummary({ data, image, assigned }: { data: Obj; image: PreviewImage; assigned: boolean }) {
  const { t } = useLanguage();
  const title = text(data.title) ?? "";
  const description = text(data.description) ?? "";
  const rows = [
    [t("Judul halaman tersedia", "Page title is present"), Boolean(title.trim())],
    [t("Panjang judul sesuai rekomendasi", "Title length meets recommendation"), title.trim() ? title.length <= titleLength : null],
    [t("Meta deskripsi tersedia", "Meta description is present"), Boolean(description.trim())],
    [t("Panjang deskripsi sesuai rekomendasi", "Description length meets recommendation"), description.trim() ? description.length <= descriptionLength : null],
    [t("Gambar Open Graph tersedia", "Open Graph image is available"), image.loading ? null : Boolean(image.src && !image.unavailable)],
    [t("Teks alternatif gambar tersedia", "Image alternative text is present"), assigned ? Boolean(text(data.ogImageAlt)?.trim()) : null],
  ] as const;
  return <SeoCard title={t("Ringkasan metadata", "Metadata summary")}>
    <ul className="cms-seo-checklist">{rows.map(([label, value]) => {
      const state = value === null ? "neutral" : value ? "good" : "warn";
      return <li key={label} data-state={state}>
        <Icon path={value === null ? icons.dash : value ? icons.check : icons.warn} size={16} />
        <span>{label}<span className="cms-seo-sr"> · {value === null ? t("Tidak berlaku", "Not applicable") : value ? t("Terpenuhi", "Complete") : t("Perlu ditinjau", "Needs review")}</span></span>
      </li>;
    })}</ul>
  </SeoCard>;
}

function SeoFields({ data, error, update, image, assigned, choose, fail }: {
  data: Obj; error: unknown; update: (fields: Obj) => void; image: PreviewImage; assigned: boolean;
  choose: () => void; fail: (url: string) => void;
}) {
  const { t } = useLanguage();
  const title = text(data.title) ?? "";
  const description = text(data.description) ?? "";
  const ogTitle = text(data.ogTitle);
  const ogDescription = text(data.ogDescription);
  const issue = fieldIssue(error, "seo.ogImageMediaId") ?? fieldIssue(error, "seo.ogImageUrl");
  return <>
    <SeoCard icon={icons.search} title="Metadata SEO" description={t("Informasi yang digunakan mesin pencari.", "Information used by search engines.")}>
      <SeoField name="title" label={t("Judul halaman", "Page title")} value={title} limit={titleLength}
        error={error} change={value => update({ title: value })} />
      <SeoField name="description" label={t("Meta deskripsi", "Meta description")} value={description} limit={descriptionLength}
        error={error} multiline change={value => update({ description: value })} />
    </SeoCard>
    <SeoCard icon={icons.share} title="Open Graph" description={t("Atur tampilan tautan ketika dibagikan.", "Set how links look when shared.")}>
      <SeoField name="ogTitle" label={t("Judul Open Graph", "Open Graph title")} value={ogTitle ?? ""} count error={error}
        placeholder={t("Gunakan judul halaman", "Use the page title")} change={value => update({ ogTitle: value || null })}
        helper={ogTitle === "" ? t("Nilai tersimpan saat ini kosong.", "The saved value is explicitly blank.")
          : t("Opsional. Jika tidak diatur, judul halaman akan digunakan.", "Optional. The page title is used when unset.")}
        reset={ogTitle === "" ? () => update({ ogTitle: null }) : undefined} />
      <SeoField name="ogDescription" label={t("Deskripsi Open Graph", "Open Graph description")} value={ogDescription ?? ""} limit={descriptionLength} error={error} multiline
        placeholder={t("Gunakan meta deskripsi", "Use the meta description")} change={value => update({ ogDescription: value || null })}
        helper={ogDescription === "" ? t("Nilai tersimpan saat ini kosong.", "The saved value is explicitly blank.")
          : t("Opsional. Jika tidak diatur, meta deskripsi akan digunakan.", "Optional. The meta description is used when unset.")}
        reset={ogDescription === "" ? () => update({ ogDescription: null }) : undefined} />
      <div className="cms-seo-field cms-seo-image-field" data-field-path="seo.ogImageMediaId" data-invalid={Boolean(issue)}>
        <strong>{t("Gambar Open Graph", "Open Graph image")}</strong>
        <div className="cms-seo-image cms-seo-edit-image"><ImagePreview image={image} alt={text(data.ogImageAlt) ?? ""} fail={fail} /></div>
        <small>{t("Ukuran rekomendasi: 1200 × 630 px", "Recommended size: 1200 × 630 px")}</small>
        <div className="cms-seo-image-actions">
          <button type="button" onClick={choose} aria-describedby={issue ? "cms-seo-image-error" : undefined}>
            {assigned ? t("Ganti gambar", "Replace image") : t("Pilih gambar", "Choose image")}
          </button>
          {assigned && <button type="button" className="cms-seo-destructive" onClick={() => update({ ogImageMediaId: null, ogImageUrl: null })}>
            {t("Lepas gambar", "Remove image")}
          </button>}
        </div>
        {issue && <small className="cms-field-issue" id="cms-seo-image-error">{t(issue.message, "Review the selected image.")}</small>}
      </div>
      <SeoField name="ogImageAlt" label={t("Teks alternatif gambar", "Image alternative text")} value={text(data.ogImageAlt) ?? ""}
        error={error} change={value => update({ ogImageAlt: value })}
        helper={t("Jelaskan isi gambar secara singkat untuk pengguna pembaca layar.", "Briefly describe the image for screen reader users.")} />
    </SeoCard>
  </>;
}

export function SeoWorkspace({ data, locale, host, error, busy, panel, update, submit, status, actions }: {
  data: Obj; locale: Locale; host?: string; error: unknown; busy: boolean; panel: RefObject<HTMLElement | null>;
  update: (data: Obj) => void; submit: FormEventHandler<HTMLFormElement>; status: string; actions: ReactNode;
}) {
  const { t } = useLanguage();
  const [picker, setPicker] = useState(false);
  const [media, setMedia] = useState<{ id: string; url?: string }>();
  const [failedUrl, setFailedUrl] = useState<string>();
  const id = text(data.ogImageMediaId);
  const storedUrl = text(data.ogImageUrl);
  const resolved = media?.id === id;
  const assigned = Boolean(id || storedUrl);
  const src = imageSource(id ? resolved ? media?.url : undefined : storedUrl);
  const loading = Boolean(id && !resolved);
  const image = { src, loading, unavailable: assigned && !loading && (!src || failedUrl === src) };

  useEffect(() => {
    if (!id || resolved) return;
    const controller = new AbortController();
    void api<Media>("admin/media/" + encodeURIComponent(id), "GET", undefined, controller.signal)
      .then(({ data }) => { if (!controller.signal.aborted) setMedia({ id, url: data.url }); },
        () => { if (!controller.signal.aborted) setMedia({ id }); });
    return () => controller.abort();
  }, [id, resolved]);

  function setFields(fields: Obj) {
    if ("ogImageMediaId" in fields) setFailedUrl(undefined);
    update({ ...data, ...fields });
  }

  return <>
    <div className="cms-seo-workspace">
      <section ref={panel} className="cms-seo-column">
        <form id="cms-content-form" noValidate onSubmit={submit}>
          <fieldset disabled={busy}>
            <SeoFields data={data} error={error} update={setFields} image={image} assigned={assigned} choose={() => setPicker(true)} fail={setFailedUrl} />
          </fieldset>
        </form>
      </section>
      <div className="cms-seo-column">
        <SearchPreview title={text(data.title) ?? ""} description={text(data.description) ?? ""} host={host} locale={locale} />
        <SocialPreview data={data} host={host} image={image} fail={setFailedUrl} />
        <MetadataSummary data={data} image={image} assigned={assigned} />
      </div>
    </div>
    <div className="cms-seo-actions"><span role="status">{status}</span><div>{actions}</div></div>
    {picker && <MediaPicker title={t("Pilih gambar", "Choose image")} folder="" close={() => setPicker(false)}
      onSelect={item => { setMedia({ id: item.id, url: item.url }); setFields({ ogImageMediaId: item.id, ogImageUrl: null }); }} />}
  </>;
}
