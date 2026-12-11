import type {
  Client,
  GalleryItem,
  Project,
  Service,
  Testimonial,
} from "@prisma/client";
import { prisma } from "@/lib/server/db";
import { defaultStaticContent, withHeroHeading } from "@/lib/server/defaults";
import { buildWhatsappCta, getSettings, buildPublicSettings } from "@/lib/server/settings";
import type { Locale } from "@/types/i18n";

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function translationOf(translations: unknown, locale: Locale): JsonObject {
  if (!isObject(translations)) return {};
  const value = translations[locale];
  return isObject(value) ? value : {};
}

export async function getStaticContent(locale: Locale, preview: boolean) {
  const row = await prisma.staticContent.findUnique({ where: { locale } });
  const fallback = defaultStaticContent(locale);
  if (!row) {
    return { content: fallback, row: null };
  }
  return {
    content: withHeroHeading(structuredClone(preview ? row.draft : row.published)),
    row,
  };
}

async function mediaUrls(ids: Array<string | null | undefined>) {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (unique.length === 0) return new Map<string, string>();
  const rows = await prisma.media.findMany({
    where: { id: { in: unique } },
    select: { id: true, url: true },
  });
  return new Map(rows.map((row) => [row.id, row.url]));
}

function withStaticImage<T extends JsonObject>(value: T, media: Map<string, string>) {
  const { imageMediaId, imageUrl, ...rest } = value;
  return {
    ...rest,
    imageUrl:
      typeof imageMediaId === "string"
        ? media.get(imageMediaId) ?? null
        : typeof imageUrl === "string"
          ? imageUrl
          : null,
  };
}

function projectItem(project: Project, locale: Locale, media: Map<string, string>) {
  const translation = translationOf(project.translations, locale);
  return {
    id: project.id,
    slug: project.slug,
    order: project.order,
    title: String(translation.title ?? ""),
    category: String(translation.category ?? ""),
    annotation: String(translation.annotation ?? ""),
    imageUrl: project.mediaId ? media.get(project.mediaId) ?? null : null,
    imageAlt: String(translation.imageAlt ?? ""),
    isFeatured: project.isFeatured,
  };
}

function galleryItem(item: GalleryItem, locale: Locale, media: Map<string, string>) {
  const translation = translationOf(item.translations, locale);
  return {
    id: item.id,
    order: item.order,
    imageUrl: item.mediaId ? media.get(item.mediaId) ?? null : null,
    alt: String(translation.alt ?? ""),
    title: String(translation.title ?? ""),
    description:
      typeof translation.description === "string" && translation.description.length > 0
        ? translation.description
        : null,
    objectPosition: item.objectPosition,
    isPlaceholder: item.isPlaceholder,
  };
}

function clientLogo(client: Client, media: Map<string, string>) {
  return {
    id: client.id,
    name: client.name,
    logoUrl: client.mediaId ? media.get(client.mediaId) ?? null : null,
    alt: client.alt,
    width: client.width,
    order: client.order,
  };
}

function testimonialItem(testimonial: Testimonial) {
  return {
    id: testimonial.id,
    quote: testimonial.quote,
    clientName: testimonial.clientName,
    role: testimonial.role,
    projectName: testimonial.projectName,
  };
}

function serviceItem(service: Service, locale: Locale, media: Map<string, string>) {
  const translation = translationOf(service.translations, locale);
  return {
    id: service.id,
    order: service.order,
    imageUrl: service.mediaId ? media.get(service.mediaId) ?? null : null,
    title: String(translation.title ?? ""),
    descriptionDesktop: String(translation.descriptionDesktop ?? ""),
    descriptionCompact: String(translation.descriptionCompact ?? ""),
    capabilities: Array.isArray(translation.capabilities)
      ? translation.capabilities.map(String)
      : [],
  };
}

async function loadCollections(preview: boolean) {
  const publishedOnly = preview ? {} : { isPublished: true };
  const [services, projects, gallery, clients, testimonials] = await Promise.all([
    prisma.service.findMany({ where: publishedOnly, orderBy: [{ order: "asc" }, { id: "asc" }] }),
    prisma.project.findMany({ where: publishedOnly, orderBy: [{ order: "asc" }, { id: "asc" }] }),
    prisma.galleryItem.findMany({ where: publishedOnly, orderBy: [{ order: "asc" }, { id: "asc" }] }),
    prisma.client.findMany({
      where: { isApproved: true, ...publishedOnly },
      orderBy: [{ order: "asc" }, { id: "asc" }],
    }),
    prisma.testimonial.findMany({
      where: { isApproved: true, ...publishedOnly },
      orderBy: [{ order: "asc" }, { id: "asc" }],
    }),
  ]);

  return { services, projects, gallery, clients, testimonials };
}

export async function buildContent(locale: Locale, preview: boolean) {
  const [staticContent, collections, settings] = await Promise.all([
    getStaticContent(locale, preview),
    loadCollections(preview),
    getSettings(),
  ]);

  const content = staticContent.content as JsonObject;
  const media = await mediaUrls([
    (content.seo as JsonObject | undefined)?.ogImageMediaId as string | undefined,
    (content.hero as JsonObject | undefined)?.imageMediaId as string | undefined,
    (content.introduction as JsonObject | undefined)?.imageMediaId as string | undefined,
    (content.capabilities as JsonObject | undefined)?.imageMediaId as string | undefined,
    (content.contactCtaSection as JsonObject | undefined)?.imageMediaId as string | undefined,
    ...collections.projects.map((project) => project.mediaId),
    ...collections.services.map((service) => service.mediaId),
    ...collections.gallery.map((item) => item.mediaId),
    ...collections.clients.map((client) => client.mediaId),
  ]);

  const seo = isObject(content.seo) ? content.seo : {};
  const { ogImageMediaId, ogImageUrl, ...seoRest } = seo;
  const projects = collections.projects.filter((project) => project.isFeatured);
  const selectedProjects = projects.length > 0 ? projects : collections.projects;

  return {
    homeLabel: content.homeLabel,
    headerCta: content.headerCta,
    seo: {
      ...seoRest,
      ogImageUrl:
        typeof ogImageMediaId === "string"
          ? media.get(ogImageMediaId) ?? null
          : typeof ogImageUrl === "string"
            ? ogImageUrl
            : null,
    },
    hero: withStaticImage(isObject(content.hero) ? content.hero : {}, media),
    introduction: withStaticImage(
      isObject(content.introduction) ? content.introduction : {},
      media,
    ),
    services: {
      ...(isObject(content.services) ? content.services : {}),
      items: collections.services.map((service) => serviceItem(service, locale, media)),
    },
    selectedProjects: {
      ...(isObject(content.selectedProjects) ? content.selectedProjects : {}),
      items: selectedProjects.map((project) => projectItem(project, locale, media)),
    },
    capabilities: withStaticImage(
      isObject(content.capabilities) ? content.capabilities : {},
      media,
    ),
    whyTerang: isObject(content.whyTerang) ? content.whyTerang : {},
    clientsTrust: {
      ...(isObject(content.clientsTrust) ? content.clientsTrust : {}),
      logos: collections.clients.map((client) => clientLogo(client, media)),
      testimonials: collections.testimonials.map(testimonialItem),
    },
    projectGallery: {
      ...(isObject(content.projectGallery) ? content.projectGallery : {}),
      items: collections.gallery.map((item) => galleryItem(item, locale, media)),
    },
    contactCtaSection: {
      ...withStaticImage(
        isObject(content.contactCtaSection) ? content.contactCtaSection : {},
        media,
      ),
      ctaUrl: buildWhatsappCta(settings, locale).url,
    },
    footer: {
      ...(isObject(content.footer) ? content.footer : {}),
      contact: {
        email: settings.contact.email,
        phone: settings.contact.phone,
        whatsappUrl: `https://wa.me/${settings.contact.whatsappNumber}`,
      },
      socialLinks: settings.socialLinks,
    },
    navigation: isObject(content.navigation) ? content.navigation : {},
    language: isObject(content.language) ? content.language : {},
  };
}

export async function buildServicesSection(locale: Locale, preview: boolean) {
  const [staticContent, services] = await Promise.all([
    getStaticContent(locale, preview),
    prisma.service.findMany({
      where: preview ? {} : { isPublished: true },
      orderBy: [{ order: "asc" }, { id: "asc" }],
    }),
  ]);
  const text = (staticContent.content.services as JsonObject | undefined) ?? {};
  const media = await mediaUrls(services.map(service => service.mediaId));
  return {
    ...text,
    items: services.map((service) => serviceItem(service, locale, media)),
  };
}

export async function buildProjectsSection(
  locale: Locale,
  preview: boolean,
  featured?: boolean,
) {
  const [staticContent, projectRows] = await Promise.all([
    getStaticContent(locale, preview),
    prisma.project.findMany({
      where: {
        ...(preview ? {} : { isPublished: true }),
        ...(featured === undefined ? {} : { isFeatured: featured }),
      },
      orderBy: [{ order: "asc" }, { id: "asc" }],
    }),
  ]);
  const media = await mediaUrls(projectRows.map((project) => project.mediaId));
  const text = (staticContent.content.selectedProjects as JsonObject | undefined) ?? {};
  return {
    ...text,
    items: projectRows.map((project) => projectItem(project, locale, media)),
  };
}

export async function buildGallerySection(locale: Locale, preview: boolean) {
  const [staticContent, items] = await Promise.all([
    getStaticContent(locale, preview),
    prisma.galleryItem.findMany({
      where: preview ? {} : { isPublished: true },
      orderBy: [{ order: "asc" }, { id: "asc" }],
    }),
  ]);
  const media = await mediaUrls(items.map((item) => item.mediaId));
  const text = (staticContent.content.projectGallery as JsonObject | undefined) ?? {};
  return {
    ...text,
    items: items.map((item) => galleryItem(item, locale, media)),
  };
}

export async function buildClientsTrustSection(locale: Locale, preview: boolean) {
  const [staticContent, clients, testimonials] = await Promise.all([
    getStaticContent(locale, preview),
    prisma.client.findMany({
      where: { isApproved: true, ...(preview ? {} : { isPublished: true }) },
      orderBy: { order: "asc" },
    }),
    prisma.testimonial.findMany({
      where: { isApproved: true, ...(preview ? {} : { isPublished: true }) },
      orderBy: { order: "asc" },
    }),
  ]);
  const media = await mediaUrls(clients.map((client) => client.mediaId));
  const text = (staticContent.content.clientsTrust as JsonObject | undefined) ?? {};
  return {
    ...text,
    logos: clients.map((client) => clientLogo(client, media)),
    testimonials: testimonials.map(testimonialItem),
  };
}

export async function buildPublicSettingsSection(locale: Locale) {
  return buildPublicSettings(await getSettings(), locale);
}

export type PublicPageContent = Awaited<ReturnType<typeof buildContent>>;
