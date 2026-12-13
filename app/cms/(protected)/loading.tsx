"use client";

import { Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { labels, pageDescriptions, useLanguage } from "@/components/cms/core";
import { sectionDetails, sectionSpecs } from "@/components/cms/content-sections";
import { AccountSkeleton, AssetSkeleton, CollectionSkeleton, ContentOverviewSkeleton, DashboardSkeleton, RouteEditorSkeleton, SeoSkeleton, SettingsSkeleton, SkeletonBlock, UserSummarySkeleton, UsersSkeleton } from "@/components/cms/skeleton";

function ToolbarSkeleton() {
  return <div className="cms-skel-route-toolbar" aria-hidden="true">
    <SkeletonBlock width="min(52%, 350px)" height={40} /><SkeletonBlock width="min(40%, 160px)" height={40} />
  </div>;
}

function ContentRoute({ section }: { section?: string }) {
  const { t } = useLanguage();
  const key = section && Object.hasOwn(sectionDetails, section) ? section : "hero";
  const spec = section ? sectionSpecs.find(item => item.key === key) : undefined;
  const copy = spec ? sectionDetails[spec.key].description : pageDescriptions.content;
  return <div className="cms-skel-route cms-content-scope">
    <header className="cms-content-page-head"><div><h1>{spec ? t(...spec.label) : t(...labels.content)}</h1>
      <p>{t(copy[0], copy[1])}</p></div></header>
    {spec ? <><ToolbarSkeleton /><RouteEditorSkeleton /></> : <ContentOverviewSkeleton />}
  </div>;
}

function ContentLoading() {
  return <ContentRoute section={useSearchParams().get("section") ?? undefined} />;
}

function isProtectedPage(segment: string): segment is keyof typeof pageDescriptions {
  return Object.hasOwn(pageDescriptions, segment);
}

export default function ProtectedLoading() {
  const { t } = useLanguage();
  const segment = usePathname()?.split("/")[2] || "overview";
  if (!isProtectedPage(segment)) return null;
  if (segment === "content") return <Suspense fallback={<ContentRoute />}><ContentLoading /></Suspense>;
  const description = pageDescriptions[segment];
  const collections = segment === "gallery" || segment === "clients" || segment === "services" || segment === "projects";
  const title = segment === "users" ? t("Pengguna", "Users")
    : segment === "account" ? t("Akun saya", "My account")
    : t(labels[segment][0], labels[segment][1]);
  const layout = segment === "account" ? "cms-account-workspace"
    : segment === "settings" ? "cms-settings"
    : segment === "media" ? "cms-assets"
    : segment === "seo" ? "cms-seo" : "";
  return <div className={"cms-skel-route " + layout}>
    <header className="cms-gallery-page-head"><div><h1>{title}</h1><p>{t(description[0], description[1])}</p></div></header>
    {segment === "overview" && <DashboardSkeleton />}
    {collections && <>
      {(segment === "gallery" || segment === "clients") && <ToolbarSkeleton />}
      <CollectionSkeleton kind={segment} />
    </>}
    {segment === "media" && <>
      <div className="cms-asset-folders" aria-hidden="true">
        {[111, 96, 125, 91, 104, 76].map(width => <SkeletonBlock key={width} width={width} height={34} />)}
      </div>
      <ToolbarSkeleton /><AssetSkeleton />
    </>}
    {segment === "seo" && <><ToolbarSkeleton /><SeoSkeleton /></>}
    {segment === "settings" && <SettingsSkeleton />}
    {segment === "users" && <><UserSummarySkeleton /><ToolbarSkeleton /><UsersSkeleton /></>}
    {segment === "account" && <AccountSkeleton />}
  </div>;
}
