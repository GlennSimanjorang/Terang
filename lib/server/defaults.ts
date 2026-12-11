import en from "@/locales/en.json";
import id from "@/locales/id.json";
import { getProjectGalleryItems } from "@/data/projectGallery";
import type { Locale } from "@/types/i18n";

export const STATIC_CONTENT_KEYS = [
  "homeLabel",
  "headerCta",
  "seo",
  "hero",
  "introduction",
  "services",
  "selectedProjects",
  "capabilities",
  "whyTerang",
  "clientsTrust",
  "projectGallery",
  "contactCtaSection",
  "footer",
  "navigation",
  "language",
] as const;

export type StaticContentKey = (typeof STATIC_CONTENT_KEYS)[number];

const dictionaries = { id, en } as const;
export const defaultHeroHeading = { headingLine1: "WE SHAPE", headingLine2: "THE LIGHT." };

export function withHeroHeading(content: unknown) {
  const object = content as Record<string, unknown>;
  if (!object?.hero || typeof object.hero !== "object" || Array.isArray(object.hero)) return object;
  return { ...object, hero: { ...defaultHeroHeading, ...object.hero } };
}

const seoByLocale = {
  id: {
    title: "TERANG | Event Organizer & Produksi Acara di Jakarta",
    description:
      "TERANG menangani konsep, manajemen acara, dan produksi teknis untuk acara di Jakarta dan seluruh Indonesia.",
    ogTitle: null,
    ogDescription: null,
    ogImageMediaId: "med_hero",
    ogImageAlt: "Panggung konser TERANG dengan berkas cahaya dan audiens.",
  },
  en: {
    title: "TERANG | Event Management & Production in Jakarta",
    description:
      "TERANG delivers event concepts, event management, and technical production in Jakarta and across Indonesia.",
    ogTitle: null,
    ogDescription: null,
    ogImageMediaId: "med_hero",
    ogImageAlt: "TERANG concert stage with beams of light and an audience.",
  },
} as const;

const footerDestinations = ["work", "services", "about", "contact"] as const;

const imageByLocale = {
  id: {
    hero: "med_hero",
    introduction: "med_intro",
    capabilities: "med_capabilities",
    contactCtaSection: "med_contact",
  },
  en: {
    hero: "med_hero",
    introduction: "med_intro",
    capabilities: "med_capabilities",
    contactCtaSection: "med_contact",
  },
} as const;

export function defaultStaticContent(locale: Locale) {
  const dictionary = dictionaries[locale];
  const footerNavigation = dictionary.footer.navigation.map((label, index) => ({
    id: footerDestinations[index],
    label,
  }));

  return structuredClone({
    homeLabel: dictionary.homeLabel,
    headerCta: dictionary.headerCta,
    seo: seoByLocale[locale],
    hero: {
      ...dictionary.hero,
      ...defaultHeroHeading,
      imageMediaId: imageByLocale[locale].hero,
    },
    introduction: {
      ...dictionary.introduction,
      imageMediaId: imageByLocale[locale].introduction,
    },
    services: {
      label: dictionary.services.label,
      heading: dictionary.services.heading,
      bodyDesktop: dictionary.services.bodyDesktop,
      bodyCompact: dictionary.services.bodyCompact,
      explore: dictionary.services.explore,
      detail: dictionary.services.detail,
    },
    selectedProjects: {
      eyebrow: dictionary.selectedProjects.eyebrow,
      heading: dictionary.selectedProjects.heading,
      viewAll: dictionary.selectedProjects.viewAll,
    },
    capabilities: {
      ...dictionary.capabilities,
      imageMediaId: imageByLocale[locale].capabilities,
    },
    whyTerang: dictionary.whyTerang,
    clientsTrust: {
      eyebrow: dictionary.clientsTrust.eyebrow,
      heading: dictionary.clientsTrust.heading,
      introduction: dictionary.clientsTrust.introduction,
      logosLabel: dictionary.clientsTrust.logosLabel,
      note: dictionary.clientsTrust.note,
    },
    projectGallery: {
      eyebrow: dictionary.projectGallery.eyebrow,
      heading: dictionary.projectGallery.heading,
      previous: dictionary.projectGallery.previous,
      next: dictionary.projectGallery.next,
      close: dictionary.projectGallery.close,
      placeholder: dictionary.projectGallery.placeholder,
    },
    contactCtaSection: {
      ...dictionary.contactCtaSection,
      imageMediaId: imageByLocale[locale].contactCtaSection,
    },
    footer: {
      navigationLabel: dictionary.footer.navigationLabel,
      navigation: footerNavigation,
      contactTitle: dictionary.footer.contactTitle,
      socialLabel: dictionary.footer.socialLabel,
      copyright: dictionary.footer.copyright,
      tagline: dictionary.footer.tagline,
    },
    navigation: dictionary.navigation,
    language: dictionary.language,
  });
}

export const DEFAULT_SETTINGS = {
  contact: {
    email: "Workboxradio@gmail.com",
    phone: "+62 813-1863-5758",
    whatsappNumber: "6281318635758",
  },
  socialLinks: [
    {
      platform: "instagram",
      label: "@officialtele.id",
      url: "https://www.instagram.com/officialtele.id/",
    },
  ],
  whatsappCta: {
    translations: {
      id: { prefilledText: "Halo Terang, saya ingin mendiskusikan acara." },
      en: { prefilledText: "Hello Terang, I'd like to discuss an event." },
    },
  },
} as const;

export type SeedMedia = {
  id: string;
  url: string;
  mimeType: string;
  folder: string;
};

export const SEED_MEDIA: SeedMedia[] = [
  { id: "med_svc_01", url: "/assets/services/service-concept-creative-direction.png", mimeType: "image/png", folder: "services" },
  { id: "med_svc_02", url: "/assets/services/service-event-management.png", mimeType: "image/png", folder: "services" },
  { id: "med_svc_03", url: "/assets/services/service-technical-production.png", mimeType: "image/png", folder: "services" },
  { id: "med_svc_04", url: "/assets/services/service-stage-audiovisual.png", mimeType: "image/png", folder: "services" },
  {
    id: "med_hero",
    url: "/assets/hero/terang-hero-placeholder-desktop.webp",
    mimeType: "image/webp",
    folder: "hero",
  },
  {
    id: "med_intro",
    url: "/assets/introduction/introduction-production-figma.png",
    mimeType: "image/png",
    folder: "introduction",
  },
  {
    id: "med_capabilities",
    url: "/assets/capabilities/capabilities-production.png",
    mimeType: "image/png",
    folder: "capabilities",
  },
  {
    id: "med_contact",
    url: "/assets/contact/contact-cta.png",
    mimeType: "image/png",
    folder: "contact",
  },
  {
    id: "med_prj_01",
    url: "/assets/projects/selected-project-live-concert.png",
    mimeType: "image/png",
    folder: "projects",
  },
  {
    id: "med_prj_02",
    url: "/assets/projects/selected-project-brand-experience.png",
    mimeType: "image/png",
    folder: "projects",
  },
  {
    id: "med_prj_03",
    url: "/assets/projects/selected-project-technical-team.png",
    mimeType: "image/png",
    folder: "projects",
  },
  {
    id: "med_prj_04",
    url: "/assets/projects/selected-project-technical-production.png",
    mimeType: "image/png",
    folder: "projects",
  },
  ...getProjectGalleryItems("id").map((item) => ({
    id: `med_gal_${item.id}`,
    url: item.image,
    mimeType: "image/webp",
    folder: "gallery",
  })),
];

const projectMeta = [
  {
    id: "prj_01",
    slug: "konser-live-produksi-panggung",
    mediaId: "med_prj_01",
    isFeatured: true,
  },
  {
    id: "prj_02",
    slug: "acara-korporat-pengalaman-merek",
    mediaId: "med_prj_02",
    isFeatured: true,
  },
  {
    id: "prj_03",
    slug: "backstage-tim-teknis",
    mediaId: "med_prj_03",
    isFeatured: true,
  },
  {
    id: "prj_04",
    slug: "produksi-teknis",
    mediaId: "med_prj_04",
    isFeatured: true,
  },
] as const;

export function seedServices() {
  return dictionaries.id.services.items.map((item, index) => {
    const enItem = dictionaries.en.services.items[index];
    return {
      id: `svc_${String(index + 1).padStart(2, "0")}`,
      order: (index + 1) * 10,
      mediaId: `med_svc_${String(index + 1).padStart(2, "0")}`,
      isPublished: true,
      translations: {
        id: {
          title: item.title,
          descriptionDesktop: item.descriptionDesktop,
          descriptionCompact: item.descriptionCompact,
          capabilities: item.capabilities,
        },
        en: {
          title: enItem.title,
          descriptionDesktop: enItem.descriptionDesktop,
          descriptionCompact: enItem.descriptionCompact,
          capabilities: enItem.capabilities,
        },
      },
    };
  });
}

export function seedProjects() {
  return dictionaries.id.selectedProjects.items.map((item, index) => {
    const enItem = dictionaries.en.selectedProjects.items[index];
    const meta = projectMeta[index];
    return {
      id: meta.id,
      slug: meta.slug,
      order: (index + 1) * 10,
      isFeatured: meta.isFeatured,
      isPublished: true,
      mediaId: meta.mediaId,
      translations: {
        id: {
          title: item.title,
          category: item.category,
          annotation: item.annotation,
          imageAlt: item.imageAlt,
          description: null,
        },
        en: {
          title: enItem.title,
          category: enItem.category,
          annotation: enItem.annotation,
          imageAlt: enItem.imageAlt,
          description: null,
        },
      },
    };
  });
}

export function seedGallery() {
  const idItems = getProjectGalleryItems("id");
  const enItems = getProjectGalleryItems("en");
  return idItems.map((item, index) => {
    const enItem = enItems[index];
    return {
      id: `gal_${item.id}`,
      order: item.order,
      mediaId: `med_gal_${item.id}`,
      objectPosition: item.objectPosition ?? "50% 50%",
      isPlaceholder: item.placeholder ?? false,
      isPublished: true,
      translations: {
        id: {
          title: item.title,
          alt: item.alt,
          description: item.description ?? null,
        },
        en: {
          title: enItem.title,
          alt: enItem.alt,
          description: enItem.description ?? null,
        },
      },
    };
  });
}
