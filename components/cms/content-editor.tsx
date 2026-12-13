"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, CmsError, Feedback, LanguageTabs, Modal, PendingButton, publicationLabels, useConfirm, useLanguage, useToast, useUnsaved, pageDescriptions } from "./core";
import { EditorSkeleton, SeoSkeleton } from "./skeleton";
import { LoadError, retryableLoad, WorkspaceState } from "./workspace-state";
import type { Locale } from "./core";
import { MediaField } from "./media";
import { sectionSpecs, sectionDetails } from "./content-sections";
import { arrowRightIcon, Icon } from "./icons";
import { ContentWorkspace } from "./content-workspace";
import { SectionPreview } from "./section-preview";
import { SeoWorkspace } from "./seo-workspace";

import { FormFields, record, issuesWithin, fieldIssue, firstIssuePath } from "./content-fields";
import type { Obj } from "./content-fields";
export function ContentOverview() {
  const { t } = useLanguage();
  const sections = sectionSpecs.filter(section => section.key !== "seo");
  return <div className="cms-content-scope">
    <div className="cms-content-overview">
      <header className="cms-content-page-head">
        <div>
          {/* <p className="cms-content-eyebrow">{t("Manajemen konten", "Content management")}</p> */}
          <h1>{t("Konten halaman", "Page Content")}</h1>
          <p>{t(...pageDescriptions.content)}</p>
        </div>
      </header>
      <section aria-labelledby="cms-section-list">
        <div className="cms-content-list-head"><h2 id="cms-section-list">{t("Bagian website", "Website sections")}</h2>
          <span>{t(sections.length + " bagian dapat diedit", sections.length + " editable sections")}</span>
        </div>
        <ol className="cms-content-grid">{sections.map((section, index) => {
          const detail = sectionDetails[section.key];
          return <li key={section.key}><Link className="cms-content-card" href={"/cms/content?section=" + section.key} aria-labelledby={"cms-section-title-" + section.key}>
            <div className="cms-content-card-top"><span className="cms-content-glyph"><Icon path={detail.icon} size={19} /></span><span className="cms-content-order" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span></div>
            <div className="cms-content-card-copy"><div><h3 id={"cms-section-title-" + section.key}>{t(...section.label)}</h3><p>{t(...detail.description)}</p></div><Icon path={arrowRightIcon} size={17} /></div>
          </Link></li>;
        })}</ol>
      </section>
    </div>
  </div>;
}

type Content = { draft: Obj; status: { draftVersion: number; publishedVersion: number; publishedAt?: string; hasUnpublishedChanges: boolean } };
type Version = { version: number; publishedAt: string };
export function ContentEditor({ initial, seo }: { initial: string; seo?: { host?: string } }) {
  const { t, locale: uiLocale } = useLanguage();
  const [locale, setLocale] = useState<Locale>("id");
  const [section, setSection] = useState(sectionDetails[initial] ? initial : "hero");
  const [snapshots, setSnapshots] = useState<Partial<Record<Locale, Content>>>({});
  const [edits, setEdits] = useState<Partial<Record<Locale, Obj>>>({});
  const [error, setError] = useState<unknown>();
  const [loadError, setLoadError] = useState<unknown>();
  const notify = useToast();
  const [refreshErrors, setRefreshErrors] = useState<Partial<Record<Locale, { reason: unknown }>>>({});
  const [refreshing, setRefreshing] = useState(false);
  const refreshLock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [operation, setOperation] = useState<"save" | "publish" | "discard" | "restore">();
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<unknown>();
  const [retry, setRetry] = useState(0);
  const [history, setHistory] = useState<Version[]>();
  const [revision, setRevision] = useState(0);
  const formPanel = useRef<HTMLElement>(null);
  const focusedError = useRef<unknown>(null);
  const operationLock = useRef(false);
  const historyRequest = useRef<AbortController>(null);
  const historyLauncher = useRef<HTMLButtonElement>(null);
  const { confirm, confirmDestructive, confirmation } = useConfirm();
  const snapshot = snapshots[locale];
  const refreshError = refreshErrors[locale];
  const available = snapshot && (!refreshError || retryableLoad(refreshError.reason));
  const editsForLocale = edits[locale];
  const draft = { ...snapshot?.draft, ...editsForLocale };
  const path = "admin/content/" + locale;
  const spec = sectionSpecs.find(item => item.key === (seo ? "seo" : section))!;
  const dirty = Object.values(edits).some(value => Object.keys(value).length > 0);
  useUnsaved(dirty);

  useEffect(() => {
    if (snapshot) return;
    const controller = new AbortController();
    void api<Content>(path, "GET", undefined, controller.signal).then(result => {
      if (!controller.signal.aborted) setSnapshots(value => ({ ...value, [locale]: result.data }));
    }).catch(reason => { if (!controller.signal.aborted) setLoadError(reason); });
    return () => controller.abort();
  }, [locale, path, retry, snapshot]);

  useEffect(() => () => historyRequest.current?.abort(), []);

  useEffect(() => {
    formPanel.current?.querySelector("form")?.scrollTo({ top: 0 });
  }, [section, locale]);

  useEffect(() => {
    if (busy || !error || focusedError.current === error || !formPanel.current) return;
    const issue = firstIssuePath(error);
    if (!issue) return;
    const target = [...formPanel.current.querySelectorAll<HTMLElement>("[name], [data-field-path]")]
      .find(element => (element.getAttribute("name") ?? element.dataset.fieldPath) === (seo && issue === "seo.ogImageUrl" ? "seo.ogImageMediaId" : issue));
    if (!target) return;
    focusedError.current = error;
    for (let group = target.closest("details"); group; group = group.parentElement?.closest("details") ?? null) group.open = true;
    const control = target.matches("input, textarea, select") ? target : target.querySelector<HTMLElement>("button, summary");
    control?.focus({ preventScroll: true });
    control?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [busy, error, section, seo]);

  function update(key: string, value: unknown) { setEdits(previous => ({ ...previous, [locale]: { ...previous[locale], [key]: value } })); }
  async function load() {
    const result = await api<Content>(path, "GET", undefined, AbortSignal.timeout(30_000));
    setSnapshots(previous => ({ ...previous, [locale]: result.data }));
  }
  async function refresh() {
    if (refreshLock.current) return;
    refreshLock.current = true;
    setRefreshing(true);
    try {
      await load();
      setRefreshErrors(previous => ({ ...previous, [locale]: undefined }));
    } catch (reason) {
      setRefreshErrors(previous => ({ ...previous, [locale]: { reason } }));
    } finally {
      refreshLock.current = false;
      setRefreshing(false);
    }
  }
  async function action(kind: "save" | "publish" | "discard" | "restore", version?: number) {
    if (!snapshot || operationLock.current || refreshLock.current || refreshError) return;
    operationLock.current = true;
    setOperation(kind); setBusy(true); setError(undefined);
    const baseVersion = snapshot.status.draftVersion;
    try {
      if (kind === "save") await api(path, "PATCH", { baseVersion, content: editsForLocale });
      if (kind === "publish") await api(path + "/publish", "POST", { baseVersion });
      if (kind === "discard") {
        await api(path + "/draft?baseVersion=" + baseVersion, "DELETE");
      }
      if (kind === "restore") await api(path + "/versions/" + version + "/restore", "POST", { baseVersion });
      if (kind !== "publish") setEdits(previous => ({ ...previous, [locale]: {} }));
      setRevision(value => value + 1);
      setHistory(undefined);
      notify(kind === "publish" ? t(...publicationLabels.success) : t("Draf diperbarui.", "Draft updated."));
      void refresh();
    } catch (reason) {
      if (kind === "save" || (reason instanceof CmsError && reason.code === "VERSION_CONFLICT")) setError(reason);
      const field = firstIssuePath(reason)?.split(/[.[]/)[0];
      if (!seo && field) {
        const owner = ["language", "homeLabel", "headerCta"].includes(field) ? "navigation" : field;
        if (sectionDetails[owner]) setSection(owner);
      }
      if (kind !== "save") throw reason;
    } finally { setBusy(false); setOperation(undefined); operationLock.current = false; }
  }

  function changeLocale(value: Locale) {
    if (busy || refreshing || locale === value) return;
    historyRequest.current?.abort();
    historyRequest.current = null;
    setHistoryLoading(false); setHistoryError(undefined); setLocale(value); setHistory(undefined); setError(undefined); setLoadError(undefined);
  }

  async function openHistory(launcher?: HTMLButtonElement) {
    if (historyRequest.current) return;
    if (launcher) historyLauncher.current = launcher;
    const controller = new AbortController();
    historyRequest.current = controller;
    setHistoryLoading(true);
    setHistoryError(undefined);
    try {
      const result = await api<Version[]>(path + "/versions", "GET", undefined, controller.signal);
      if (!controller.signal.aborted) setHistory(result.data);
    } catch (reason) {
      if (!controller.signal.aborted) setHistoryError(reason);
    } finally {
      if (historyRequest.current === controller) { setHistoryLoading(false); historyRequest.current = null; }
    }
  }

  const localDirty = Boolean(editsForLocale && Object.keys(editsForLocale).length);
  const selected = record(draft[spec.key]);
  const conflict = error instanceof CmsError && error.code === "VERSION_CONFLICT";
  const editorLocked = busy || refreshing || !!refreshError;
  const saveDisabled = !localDirty || editorLocked || conflict;
  const publishDisabled = !snapshot || localDirty || editorLocked || !snapshot.status.hasUnpublishedChanges || conflict;
  const localeCode = locale.toUpperCase();
  const languageName = locale === "id" ? t("Bahasa Indonesia", "Indonesian") : t("Bahasa Inggris", "English");

  function publish() {
    confirm(t("Terbitkan seluruh konten " + localeCode + "?", "Publish all " + localeCode + " content?"), () => action("publish"), t(...publicationLabels.publishing));
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!saveDisabled) void action("save");
  }

  const discard = localDirty
    ? <button type="button" className={seo ? "cms-seo-destructive" : undefined} disabled={busy} onClick={() => confirmDestructive({
      title: t("Buang isian yang belum disimpan?", "Discard unsaved input?"),
      description: t("Perubahan sejak penyimpanan terakhir akan hilang. Draf tersimpan tetap tersedia.", "Changes since the last save will be lost. The saved draft will still be available."),
      label: t("Buang isian", "Discard edits"), record: { name: languageName },
    }, () => {
      setEdits(previous => ({ ...previous, [locale]: {} }));
      setError(undefined);
    })}>{t("Buang isian", "Discard edits")}</button>
    : <button type="button" className={seo ? "cms-seo-destructive" : undefined} disabled={editorLocked || conflict || !snapshot?.status.hasUnpublishedChanges}
      onClick={() => confirmDestructive({
        title: t("Buang draf?", "Discard draft?"),
        description: t("Perubahan tersimpan yang belum terbit akan hilang. Draf bahasa ini akan dikembalikan ke versi terbit.", "Saved unpublished changes will be lost. This language’s draft will return to the published version."),
        label: t("Buang draf", "Discard draft"), pendingLabel: t("Membuang…", "Discarding…"), record: { name: languageName },
      }, () => action("discard"))}>{t("Buang draf", "Discard draft")}</button>;

  const historyName = t("Riwayat versi", "Version history");
  const historyButton = <PendingButton type="button" pending={historyLoading} pendingLabel={t("Memuat…", "Loading…")} disabled={!available || busy} onClick={event => void openHistory(event.currentTarget)}>
    <Icon path="M3 11a9 9 0 1 1 2 7m-2-7V5m0 6h6m3-4v5l3 2" size={17} />
    {historyName}
  </PendingButton>;

  const historyDialog = history && <Modal title={historyName} returnFocus={historyLauncher} close={() => setHistory(undefined)}>
    <div className="cms-content-history">
      <p>{languageName} · {t("Pulihkan versi terbit sebagai draf baru.", "Restore a published version as a new draft.")}</p>
      <Feedback error={error} />
    </div>
    {history.length === 0 && <WorkspaceState kind="empty" compact title={t("Belum ada riwayat versi", "No version history yet")} />}
    {history.map(version => <div className="cms-content-history-row" key={version.version}>
      <span><strong>v{version.version}</strong> · <time dateTime={version.publishedAt}>{new Date(version.publishedAt).toLocaleString(uiLocale)}</time></span>
      <button type="button" disabled={localDirty || editorLocked || conflict} onClick={() => confirm(t("Pulihkan versi " + version.version + " ke draf?", "Restore version " + version.version + " to draft?"), () => action("restore", version.version), t("Memulihkan…", "Restoring…"))}>{t("Pulihkan", "Restore")}</button>
    </div>)}
  </Modal>;

  const notices = <>
    <Feedback error={error} />
    {refreshError && <LoadError error={refreshError.reason} retained={!!available} compact={!!available} pending={refreshing}
      title={t("Konten gagal dimuat", "Could not load content")}
      refreshTitle={t("Konten gagal diperbarui", "Could not refresh content")} retry={() => void refresh()} />}
    {Boolean(historyError) && <LoadError error={historyError} compact
      title={t("Riwayat versi gagal dimuat", "Could not load version history")} retry={() => void openHistory()} />}
    {conflict && <button type="button" disabled={busy} onClick={() => confirm(t("Muat versi terbaru? Isian Anda tetap tersedia. Periksa bagian yang berubah sebelum menyimpan lagi.", "Load the latest version? Your edits stay available. Review changed sections before saving again."), async () => {
      const { data: latest } = await api<Content>(path, "GET", undefined, AbortSignal.timeout(30_000));
      const next: Obj = {};
      for (const [key, local] of Object.entries(editsForLocale ?? {})) next[key] = mergeLocalChanges(snapshot?.draft[key], local, latest.draft[key]);
      setEdits(previous => ({ ...previous, [locale]: next }));
      setSnapshots(previous => ({ ...previous, [locale]: latest }));
      setError(undefined);
    }, t("Memuat…", "Loading…"))}>{t("Muat versi terbaru", "Load latest version")}</button>}
  </>;

  const unavailable = refreshError ? null : loadError ? <LoadError error={loadError} compact={!seo}
    title={seo ? t("SEO gagal dimuat", "Couldn’t load SEO") : t("Konten gagal dimuat", "Couldn’t load content")}
    retry={() => { setLoadError(undefined); setRetry(value => value + 1); }} />
    : seo ? <SeoSkeleton /> : <EditorSkeleton groupCount={sectionDetails[section].groups.length} />;
  const mediaIssue = fieldIssue(error, spec.key + ".imageMediaId");
  const mediaField = spec.media !== undefined && <div data-field-path={spec.key + ".imageMediaId"}>
    <MediaField label={t("Gambar", "Image")} value={selected.imageMediaId as string | null} folder={spec.media}
      change={value => update(spec.key, { ...selected, imageMediaId: value?.id ?? null, imageUrl: null })} />
    {mediaIssue && <p className="cms-field-issue">{t(mediaIssue.message, "Review the selected image.")}</p>}
  </div>;

  const detail = sectionDetails[section];
  const title = t(...spec.label);
  const status = operation === "save" ? t("Menyimpan draf…", "Saving draft…")
    : operation === "publish" ? t(...publicationLabels.publishing)
    : operation ? t("Memperbarui draf…", "Updating draft…")
    : refreshing ? t("Memuat konten terbaru…", "Loading the latest content…")
    : error ? t("Perlu ditinjau", "Needs attention")
    : localDirty ? t("Belum tersimpan", "Unsaved")
    : snapshot?.status.hasUnpublishedChanges ? t(...publicationLabels.draft)
    : snapshot?.status.publishedAt ? t(...publicationLabels.published) : t("Belum terbit", "Unpublished");

  if (seo) return <div className="cms-seo">
    <header className="cms-gallery-page-head"><div><h1>SEO</h1>
      <p>{t(...pageDescriptions.seo)}</p></div>
    </header>
    <div className="cms-content-toolbar cms-seo-toolbar">
      <fieldset className="cms-content-language" disabled={busy}><LanguageTabs value={locale} onChange={changeLocale} /></fieldset>
      {available && <div className="cms-content-toolbar-status">
        <span className="cms-content-draft" data-attention={snapshot.status.hasUnpublishedChanges}>{snapshot.status.hasUnpublishedChanges
          ? t(...publicationLabels.draft) : t(...publicationLabels.published)}</span>
        <small>{t(...publicationLabels.draft)} v{snapshot.status.draftVersion} · {t(...publicationLabels.published)} v{snapshot.status.publishedVersion}</small>
      </div>}
      {historyButton}
    </div>
    <div className="cms-content-notices">{notices}</div>
    {available ? <SeoWorkspace data={selected} locale={locale} host={seo.host} error={error} busy={editorLocked} panel={formPanel} submit={submit} status={status}
      update={value => {
        if (JSON.stringify(value) !== JSON.stringify(record(snapshot.draft.seo))) update("seo", value);
        else setEdits(previous => {
          const remaining = { ...previous[locale] };
          delete remaining.seo;
          return { ...previous, [locale]: remaining };
        });
      }}
      actions={<>
        {discard}
        <PendingButton type="submit" form="cms-content-form" disabled={saveDisabled} pending={operation === "save"} pendingLabel={t("Menyimpan…", "Saving…")}>{t("Simpan draf", "Save draft")}</PendingButton>
        <PendingButton type="button" className="cms-primary" disabled={publishDisabled} pending={operation === "publish"} pendingLabel={t(...publicationLabels.publishing)} onClick={publish}>{t(...publicationLabels.publish)}</PendingButton>
      </>} /> : unavailable}
    {historyDialog}
    {confirmation}
  </div>;

  const header = <header className="cms-content-editor-head">
    <Link className="cms-content-back" href="/cms/content"><Icon path="M20 12H5m6-6-6 6 6 6" size={17} />{t("Kembali ke konten halaman", "Back to page content")}</Link>
    <div className="cms-content-page-head"><div><h1>{title}</h1><p>{t(...detail.description)}</p></div>{historyButton}</div>
  </header>;

  const toolbar = <>
    <div className="cms-content-toolbar-controls">
      <select aria-label={t("Bagian", "Section")} value={section} disabled={busy} onChange={event => setSection(event.target.value)}>
        {sectionSpecs.filter(item => item.key !== "seo").map(item => <option key={item.key} value={item.key}>{t(...item.label)}</option>)}
      </select>
      <fieldset className="cms-content-language" disabled={busy}><LanguageTabs value={locale} onChange={changeLocale} /></fieldset>
    </div>
    <div className="cms-content-toolbar-status" aria-live="polite">
      {available && <><span className="cms-content-draft" data-attention={Boolean(error || localDirty || snapshot.status.hasUnpublishedChanges)}>
        {status}
      </span><small>{t(...publicationLabels.draft)} v{snapshot.status.draftVersion} · {t(...publicationLabels.published)} v{snapshot.status.publishedVersion}</small></>}
    </div>
    <div className="cms-content-toolbar-actions">
      <PendingButton type="submit" form="cms-content-form" disabled={saveDisabled} pending={operation === "save"} pendingLabel={t("Menyimpan…", "Saving…")}>{t("Simpan draf", "Save draft")}</PendingButton>
      <PendingButton type="button" className="cms-primary" disabled={publishDisabled} pending={operation === "publish"} pendingLabel={t(...publicationLabels.publishing)} onClick={publish}>{t(...publicationLabels.publish)}</PendingButton>
      <small>{t("Publikasi mencakup semua bagian " + localeCode + ".", "Publishes all " + localeCode + " sections.")}</small>
    </div>
  </>;

  const form = available ? <section className="cms-content-form" id="cms-section-form-panel" ref={formPanel} aria-labelledby="cms-section-form-title">
    <header><h2 id="cms-section-form-title">{t("Konten bagian", "Section content")}</h2><p>{languageName}</p></header>
    <form id="cms-content-form" onSubmit={submit} noValidate>
      <fieldset className="cms-content-groups" disabled={editorLocked} key={section + "-" + locale}>
        {detail.groups.map((group, index) => {
          const fields = group.source ? group.keys : spec.fields.filter(field => group.keys.includes(typeof field === "string" ? field : field.key));
          const source = group.source === "root" ? draft : group.source === "language" ? record(draft.language) : selected;
          const prefix = group.source === "root" ? "" : group.source === "language" ? "language" : spec.key;
          const invalid = group.keys.some(key => issuesWithin(error, prefix ? prefix + "." + key : key)) || Boolean(group.media && mediaIssue);
          const groupTitle = t(...group.title);
          return <details key={group.title[1]} className="cms-content-group" data-invalid={invalid || undefined} open={index === 0 ? true : undefined}>
            <summary><span className="cms-content-group-icon"><Icon path={group.icon} size={17} /></span><span>{groupTitle}</span>
              {invalid && <small>{t("Perlu ditinjau", "Review")}</small>}<Icon path="m6 9 6 6 6-6" size={16} />
            </summary>
            <div className="cms-content-group-fields">
              <FormFields fields={fields} data={source} path={prefix} error={error} confirmRemoval={confirmDestructive} set={value => {
                if (group.source === "root") {
                  for (const key of group.keys) if (value[key] !== draft[key]) update(key, value[key]);
                } else update(prefix, value);
              }} />
              {group.media && mediaField}
            </div>
          </details>;
        })}
      </fieldset>
      <div className="cms-content-draft-actions">{discard}</div>
    </form>
  </section> : unavailable;

  return <>
    <ContentWorkspace header={header} toolbar={toolbar} notice={notices} form={form}
      preview={SectionPreview} previewProps={{ locale, revision, selector: detail.selector }} />
    {historyDialog}
    {confirmation}
  </>;
}

function mergeLocalChanges(base: unknown, local: unknown, latest: unknown): unknown {
  if (JSON.stringify(base) === JSON.stringify(local)) return latest;
  if (!local || typeof local !== "object" || Array.isArray(local)) return local;
  const a = record(base), b = record(local), c = record(latest);
  const result: Obj = { ...c };
  for (const key of Object.keys(b)) result[key] = mergeLocalChanges(a[key], b[key], c[key]);
  return result;
}
