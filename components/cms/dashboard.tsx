"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, CmsError, labels, publicationLabels, useLanguage, pageDescriptions } from "./core";
import { LoadingStatus, SkeletonBlock } from "./skeleton";
import { LoadError, retryableLoad } from "./workspace-state";
import { arrowRightIcon, externalIcon, Icon, moduleIcons } from "./icons";

const counts = ["services", "projects", "gallery", "media"] as const;
const languages = [
  { code: "id", name: ["Bahasa Indonesia", "Indonesian"] },
  { code: "en", name: ["Bahasa Inggris", "English"] },
] as const;

const siteSections = [
  ["hero", "Hero", "Hero"],
  ["introduction", "Pengantar", "Introduction"],
  ["capabilities", "Kapabilitas", "Capabilities"],
  ["contactCtaSection", "Kontak", "Contact CTA"],
  ["footer", "Footer", "Footer"],
] as const;

const actions = [
  { href: "/cms/content", icon: moduleIcons.content, title: ["Edit konten", "Edit page content"], description: ["Perbarui isi halaman.", "Update page content."], primary: true },
  { href: "/cms/projects?new=1", icon: "M3 6h7l2 3h9v11H3zM12 11v6m-3-3h6", title: ["Tambah proyek", "Add project"], description: ["Buat proyek baru.", "Create a new project."] },
  { href: "/cms/media?upload=1", icon: "M12 15V3M7 8l5-5 5 5M4 15v5h16v-5", title: ["Unggah media", "Upload media"], description: ["Tambahkan aset.", "Add an asset."] },
  { href: "/cms/gallery", icon: moduleIcons.gallery, title: ["Kelola galeri", "Manage gallery"], description: ["Atur foto proyek.", "Arrange project photos."] },
] as const;

type ContentStatus = {
  status: { publishedVersion: number; publishedAt: string | null; hasUnpublishedChanges: boolean };
};

export function Dashboard() {
  const { t, locale } = useLanguage();
  const [metrics, setMetrics] = useState<(PromiseSettledResult<number> | undefined)[]>([]);
  const [statuses, setStatuses] = useState<(PromiseSettledResult<ContentStatus> | undefined)[]>([]);
  const [retryScope, setRetryScope] = useState<{ metrics: number[]; statuses: number[] }>();

  useEffect(() => {
    const controller = new AbortController();
    function store<T>(promise: Promise<T>, index: number, update: React.Dispatch<React.SetStateAction<(PromiseSettledResult<T> | undefined)[]>>) {
      void promise.then(
        value => record({ status: "fulfilled", value }),
        reason => record({ status: "rejected", reason }),
      );
      function record(result: PromiseSettledResult<T>) {
        if (controller.signal.aborted) return;
        update(previous => {
          const next = [...previous];
          next[index] = result;
          return next;
        });
      }
    }
    counts.forEach((key, index) => {
      if (retryScope && !retryScope.metrics.includes(index)) return;
      const result = api<unknown[]>("admin/" + key + (key === "media" ? "?limit=1" : ""), "GET", undefined, controller.signal);
      store(result.then(value => value.meta?.pagination?.total ?? value.data.length), index, setMetrics);
    });
    languages.forEach(({ code }, index) => {
      if (retryScope && !retryScope.statuses.includes(index)) return;
      const result = api<ContentStatus>("admin/content/" + code, "GET", undefined, controller.signal);
      store(result.then(value => value.data), index, setStatuses);
    });
    return () => controller.abort();
  }, [retryScope]);

  const failures = [...metrics, ...statuses].flatMap(item => item?.status === "rejected" ? [item.reason] : []);
  const pending = metrics.filter(Boolean).length < counts.length || statuses.filter(Boolean).length < languages.length;
  const recoverable = failures.find(retryableLoad);
  const failure = failures.find(reason => reason instanceof CmsError && reason.status === 401) ?? recoverable ?? failures[0];
  function retry() {
    const next = {
      metrics: metrics.flatMap((item, index) => item?.status === "rejected" && retryableLoad(item.reason) ? [index] : []),
      statuses: statuses.flatMap((item, index) => item?.status === "rejected" && retryableLoad(item.reason) ? [index] : []),
    };
    setMetrics(previous => previous.map((item, index) => next.metrics.includes(index) ? undefined : item));
    setStatuses(previous => previous.map((item, index) => next.statuses.includes(index) ? undefined : item));
    setRetryScope(next);
  }
  return <div className="cms-overview">
    <header className="cms-overview-header">
      <div>
        <p className="cms-overview-eyebrow">{t("Ringkasan ruang kerja", "Workspace overview")}</p>
        <h1>{t(...labels.overview)}</h1>
        <p>{t(...pageDescriptions.overview)}</p>
      </div>
      <a className="cms-button cms-overview-website" href={"/" + locale} target="_blank" rel="noreferrer">
        {t("Buka situs", "View website")}<Icon path={externalIcon} size={16} />
      </a>
    </header>

    {pending && <LoadingStatus />}
    <div className="cms-overview-grid" aria-label={t("Ringkasan konten", "Content summary")} role="group">
      {counts.map((key, index) => {
        const result = metrics[index];
        const label = t(labels[key][0], labels[key][1]);
        return <Link key={key} href={"/cms/" + key} className="cms-overview-card cms-overview-metric"
          aria-labelledby={"cms-metric-label-" + key} aria-describedby={"cms-metric-value-" + key}>
          <div className="cms-overview-metric-head"><h2 id={"cms-metric-label-" + key}>{label}</h2><span className="cms-overview-icon"><Icon path={moduleIcons[key]} size={18} /></span></div>
          <div className="cms-overview-metric-value" id={"cms-metric-value-" + key} aria-busy={!result}>
            {!result ? <SkeletonBlock width={54} height={40} /> : result.status === "fulfilled" ? <span className="cms-count">{result.value.toLocaleString(locale)}</span> : <small>{t("Jumlah tidak tersedia", "Count unavailable")}</small>}
          </div>
          <span className="cms-overview-more">{t("Lihat semua", "View all")}<Icon path={arrowRightIcon} size={14} /></span>
        </Link>;
      })}
    </div>

    <div className="cms-overview-middle">
      <section className="cms-overview-card cms-overview-panel" aria-labelledby="cms-publication-title">
        <header className="cms-overview-section-head">
          <h2 id="cms-publication-title">{t("Status publikasi", "Publication status")}</h2>
          <p>{t("Pantau versi konten website.", "Track website content versions.")}</p>
        </header>
        <ul className="cms-publication-list">
          {languages.map(({ code, name }, index) => {
            const result = statuses[index];
            const state = result?.status === "fulfilled" ? result.value.status : undefined;
            const status = state?.hasUnpublishedChanges ? "draft" : state?.publishedAt ? "published" : "unpublished";
            return <li className="cms-publication-row" key={code}>
              <span className="cms-publication-code" aria-hidden="true">{code.toUpperCase()}</span>
              <div className="cms-publication-language">
                <strong>{t(name[0], name[1])}</strong>
                {!result && <SkeletonBlock width={72} />}
                {state?.publishedAt && <small>{t("Versi terbit", "Published version")} v{state.publishedVersion}</small>}
              </div>
              <div className="cms-publication-result" aria-busy={!result}>
                {!result ? <SkeletonBlock className="cms-skel-publication" width={70} height={18} /> : result.status === "rejected" ? <small>{t("Status tidak tersedia", "Status unavailable")}</small> :
                  <span className="cms-publication-status" data-status={status}>
                    {status === "draft" ? t(...publicationLabels.draft) : status === "published" ? t(...publicationLabels.published) : t("Belum terbit", "Unpublished")}
                  </span>}
              </div>
            </li>;
          })}
        </ul>
      </section>

      <section className="cms-overview-card cms-overview-panel" aria-labelledby="cms-site-sections-title">
        <header className="cms-overview-section-head">
          <h2 id="cms-site-sections-title">{t("Bagian situs", "Website sections")}</h2>
          <p>{t("Akses langsung ke editor halaman.", "Open a section in the page editor.")}</p>
        </header>
        <ul className="cms-overview-sections">
          {siteSections.map(([key, id, en]) => <li key={key}>
            <Link href={"/cms/content?section=" + key}>{t(id, en)}<Icon path={arrowRightIcon} size={16} /></Link>
          </li>)}
        </ul>
      </section>
    </div>

    {failures.length > 0 && <LoadError error={failure} compact
      retained={!!retryScope && [...metrics, ...statuses].some(item => item?.status === "fulfilled")}
      title={t("Sebagian ringkasan gagal dimuat", "Some dashboard data couldn’t load")}
      refreshTitle={t("Sebagian ringkasan gagal diperbarui", "Could not refresh some dashboard data")}
      retry={!pending && recoverable ? retry : undefined} />}

    <section className="cms-overview-quick" aria-labelledby="cms-quick-actions-title">
      <header className="cms-overview-section-head">
        <h2 id="cms-quick-actions-title">{t("Aksi cepat", "Quick actions")}</h2>
        <p>{t("Mulai mengelola konten website.", "Start managing website content.")}</p>
      </header>
      <div className="cms-overview-grid">
        {actions.map(action => <Link className="cms-overview-card cms-overview-action" key={action.href} href={action.href} data-primary={"primary" in action}>
          <div className="cms-overview-action-head"><span className="cms-overview-icon"><Icon path={action.icon} size={18} /></span><Icon path={arrowRightIcon} size={16} /></div>
          <strong>{t(action.title[0], action.title[1])}</strong>
          <span>{t(action.description[0], action.description[1])}</span>
        </Link>)}
      </div>
    </section>
  </div>;
}
