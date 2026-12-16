import { cookies } from "next/headers";
import type { Metadata } from "next";
import "../globals.css";
import "./cms.css";
import "./content-workspace.css";
import "./invoice-workspace.css";
import "./skeleton.css";
import "./workspace-state.css";
import { CmsLanguage } from "@/components/cms/core";

export const metadata: Metadata = { title: "TERANG CMS", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function Layout({ children }: { children: React.ReactNode }) {
  const locale = (await cookies()).get("terang-ui")?.value === "en" ? "en" : "id";
  return <html lang={locale} className="cms-document"><body><CmsLanguage initial={locale}>{children}</CmsLanguage></body></html>;
}
