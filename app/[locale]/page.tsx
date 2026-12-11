import { Header } from "@/components/layout/Header";
import { Hero } from "@/sections/Hero";
import { Introduction } from "@/sections/Introduction";
import { Services } from "@/sections/Services";
import { SelectedProjects } from "@/sections/SelectedProjects";
import { Capabilities } from "@/sections/Capabilities";
import { WhyTerang } from "@/sections/WhyTerang";
import { ClientsTrust } from "@/sections/ClientsTrust";
import { ProjectGallery } from "@/sections/ProjectGallery";
import { ContactCta } from "@/sections/ContactCta";
import { Footer } from "@/sections/Footer";
import { landingContent, safeImageUrl } from "@/lib/server/landing";
import { isLocale } from "@/types/i18n";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { siteUrl } from "@/lib/server/mail";

type PageProps = Readonly<{
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ cmsPreview?: string }>;
}>;

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  if ((await searchParams).cmsPreview === "1") {
    return { title: "TERANG · Preview", robots: { index: false, follow: false }, referrer: "no-referrer" };
  }
  const { data } = await landingContent(locale, false);
  if (!data) return {};
  const seo = data.seo as Record<string, unknown>;
  const text = (name: string) => typeof seo[name] === "string" ? seo[name] as string : undefined;
  const title = text("title");
  const description = text("description");
  const image = safeImageUrl(seo.ogImageUrl);
  return {
    metadataBase: new URL(siteUrl()),
    title, description,
    openGraph: { title: text("ogTitle") ?? title, description: text("ogDescription") ?? description, locale: locale === "id" ? "id_ID" : "en_US", type: "website", images: image ? [{ url: image, alt: text("ogImageAlt") }] : undefined },
  };
}

export default async function HomePage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  const { dictionary, data, previewExpired } = await landingContent(locale, (await searchParams).cmsPreview === "1");
  if (previewExpired) return <main style={{ padding: 32 }} role="status">{locale === "id" ? "Otorisasi pratinjau berakhir. Muat ulang pratinjau dari CMS." : "Preview authorization expired. Refresh the preview from the CMS."}</main>;
  const footer = data?.footer as React.ComponentProps<typeof Footer>["settings"];
  const hero = data?.hero as Record<string, unknown> | undefined;

  return (
    <>
      <Header locale={locale} dictionary={dictionary} />
      <main id="main-content" className="navigation-stage">
        <Hero locale={locale} content={dictionary.hero} imageUrl={data ? safeImageUrl(data.hero.imageUrl) ?? null : undefined} heading={[hero?.headingLine1, hero?.headingLine2].map(value => typeof value === "string" ? value : undefined)} />
        <Introduction locale={locale} content={dictionary.introduction} imageUrl={data ? safeImageUrl(data.introduction.imageUrl) ?? null : undefined} />
        <Services locale={locale} content={dictionary.services} />
        <ProjectGallery locale={locale} content={dictionary.projectGallery} items={data?.projectGallery.items.flatMap(item => {
          const image = safeImageUrl(item.imageUrl);
          return image ? [{ ...item, image, description: item.description ?? undefined, placeholder: item.isPlaceholder }] : [];
        })} />
        <ClientsTrust locale={locale} content={dictionary.clientsTrust} logos={data?.clientsTrust.logos.map(logo => ({ ...logo, src: safeImageUrl(logo.logoUrl) }))} />
        <SelectedProjects locale={locale} content={dictionary.selectedProjects} images={data?.selectedProjects.items.map(item => safeImageUrl(item.imageUrl))} />
        <Capabilities locale={locale} content={dictionary.capabilities} imageUrl={data ? safeImageUrl(data.capabilities.imageUrl) ?? null : undefined} />
        <WhyTerang locale={locale} content={dictionary.whyTerang} />
        <ContactCta locale={locale} content={dictionary.contactCtaSection} buttonLabel={dictionary.hero.contactCta} imageUrl={data ? safeImageUrl(data.contactCtaSection.imageUrl) ?? null : undefined} ctaUrl={data?.contactCtaSection.ctaUrl} />
        {dictionary.navigation.items.filter((item) => item.id !== "services" && item.id !== "work" && item.id !== "about" && item.id !== "contact").map((item) => (
          <section
            key={item.id}
            id={item.id}
            className="section-placeholder"
            aria-label={item.label}
          />
        ))}
      </main>
      <Footer locale={locale} dictionary={dictionary} settings={footer} />


    </>
  );
}
