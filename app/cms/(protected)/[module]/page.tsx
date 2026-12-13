import { notFound, redirect } from "next/navigation";
import { ContentEditor, ContentOverview } from "@/components/cms/content-editor";
import { Account } from "@/components/cms/configuration";
import { Users } from "@/components/cms/users";
import { Settings } from "@/components/cms/site-settings";
import { Collections, type Collection } from "@/components/cms/collections";
import { MediaLibraryPage } from "@/components/cms/media-library";
import { requireCmsSession } from "@/lib/server/cms-session";
import { siteUrl } from "@/lib/server/mail";
import { maxUploadBytes, mediaUploadFormats } from "@/lib/server/media-image";
import { mediaFolders } from "@/lib/server/media-references";

export default async function Page({ params, searchParams }: { params: Promise<{ module: string }>; searchParams: Promise<{ section?: string; upload?: string; new?: string }> }) {
  const { user } = await requireCmsSession();
  const { module } = await params;
  const query = await searchParams;
  const admin = user.role === "admin";
  const identity = { id: user.id, name: user.name, email: user.email, role: user.role, status: user.status };
  if (!admin && (module === "settings" || module === "users")) redirect("/cms");
  if (module === "content") return query.section ? <ContentEditor key={query.section} initial={query.section} /> : <ContentOverview />;
  if (module === "seo") {
    const configured = process.env.SITE_URL ? URL.parse(siteUrl()) : null;
    const host = configured && ["http:", "https:"].includes(configured.protocol) ? configured.host : undefined;
    return <ContentEditor initial="seo" seo={{ host }} />;
  }
  if (module === "media") return <MediaLibraryPage
    admin={admin} autoUpload={query.upload === "1"} folders={mediaFolders}
    maxBytes={maxUploadBytes()} mimeTypes={Object.values(mediaUploadFormats).map(format => format.mimeType)}
  />;
  if (module === "account") return <Account user={identity} />;
  if (module === "settings") return <Settings />;
  if (module === "users") return <Users self={identity} />;
  if (["services", "projects", "gallery", "clients", "testimonials"].includes(module)) return <Collections key={module} resource={module as Collection} admin={admin} create={query.new === "1"} />;
  notFound();
}
