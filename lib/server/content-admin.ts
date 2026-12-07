import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { ApiError } from "@/lib/server/api";
import { defaultStaticContent, type StaticContentKey } from "@/lib/server/defaults";
import type { Locale } from "@/types/i18n";

const text = z.string().optional();

function textFields<Key extends string>(...keys: Key[]) {
  return Object.fromEntries(keys.map((key) => [key, text])) as Record<Key, typeof text>;
}

const mediaId = z.string().refine((id) => id.trim().length > 0, "ID media wajib terisi.").nullish();
const imageFields = { imageMediaId: mediaId, imageUrl: z.string().nullish() };
const staticImageSections = ["hero", "introduction", "capabilities", "contactCtaSection"] as const;
const optionalPublishFields = new Set([
  "seo.ogTitle",
  "seo.ogDescription",
  "seo.ogImageMediaId",
  ...staticImageSections.map((section) => `${section}.imageMediaId`),
]);

const contentSchema = z.strictObject({
  homeLabel: z.string().refine((value) => value.trim().length > 0, "Wajib berupa teks yang terisi."),
  headerCta: z.string().refine((value) => value.trim().length > 0, "Wajib berupa teks yang terisi."),
  seo: z.strictObject({
    title: z.string().max(60).optional(),
    description: z.string().max(160).optional(),
    ogTitle: z.string().nullish(),
    ogDescription: z.string().max(160).nullish(),
    ogImageMediaId: mediaId,
    ogImageUrl: z.string().nullish(),
    ogImageAlt: text,
  }),
  hero: z.strictObject({
    ...textFields(
      "eyebrow", "bodyDesktop", "bodyResponsive", "workCta", "contactCta", "scrollCue",
      "imageAlt", "mediaLabel", "annotationDesktop", "annotationTablet", "annotationMobile",
      "captionDesktop", "captionResponsive",
    ),
    ...imageFields,
  }),
  introduction: z.strictObject({
    ...textFields(
      "label", "headingFirst", "headingSecond", "bodyDesktop", "bodyTablet", "bodyMobile",
      "capabilities", "cta", "annotation", "captionResponsive",
    ),
    ...imageFields,
  }),
  services: z.strictObject({
    ...textFields("label", "heading", "bodyDesktop", "bodyCompact", "explore"),
    detail: z.strictObject(textFields("openDetails", "whatWeDo", "close")).optional(),
  }),
  selectedProjects: z.strictObject(textFields("eyebrow", "heading", "viewAll")),
  capabilities: z.strictObject({
    ...textFields("eyebrow", "headingFirstLine", "headingSecondLine", "support", "annotation", "imageAlt", "closing"),
    stages: z.array(z.strictObject(textFields("title", "description"))).optional(),
    ...imageFields,
  }),
  whyTerang: z.strictObject({
    ...textFields("eyebrow", "heading"),
    columns: z.array(z.strictObject(textFields("category", "title", "description", "metadata"))).optional(),
  }),
  clientsTrust: z.strictObject(textFields("eyebrow", "heading", "introduction", "logosLabel", "note")),
  projectGallery: z.strictObject(textFields("eyebrow", "heading", "previous", "next", "close", "placeholder")),
  contactCtaSection: z.strictObject({
    ...textFields("imageCaption", "eyebrow", "headingLine1", "headingLine2", "description", "annotation"),
    ...imageFields,
  }),
  footer: z.strictObject({
    ...textFields("navigationLabel", "contactTitle", "socialLabel", "copyright", "tagline"),
    navigation: z.array(z.strictObject({
      id: z.enum(["work", "services", "about", "contact"]).optional(),
      label: text,
    })).optional(),
  }),
  navigation: z.strictObject({
    ...textFields("label", "menuHeading", "openMenu", "closeMenu", "tagline"),
    items: z.array(z.strictObject(textFields("id", "label"))).optional(),
  }),
  language: z.strictObject(textFields("label", "switchTo")),
} satisfies Record<StaticContentKey, z.ZodType>).partial();

type StaticDraft = z.infer<typeof contentSchema>;

export function validateContentPatch(content: unknown): StaticDraft {
  const result = contentSchema.safeParse(content);
  if (result.success) return result.data;

  throw new ApiError(422, "VALIDATION_ERROR", "Konten yang dikirim tidak valid.", result.error.issues.flatMap(
    (issue) => issue.code === "unrecognized_keys"
      ? issue.keys.map((key) => ({
        path: [...issue.path, key].join("."),
        message: "Kunci tidak diizinkan.",
      }))
      : [{ path: issue.path.join(".") || "content", message: issue.message }],
  ));
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function collectMissing(value: unknown, template: unknown, path: string, missing: string[]) {
  if (optionalPublishFields.has(path)) return;

  if (typeof template === "string") {
    if (typeof value !== "string" || value.trim().length === 0) missing.push(path);
  } else if (Array.isArray(template)) {
    if (!Array.isArray(value) || value.length === 0) {
      missing.push(path);
    } else {
      value.forEach((item, index) => collectMissing(item, template[0], `${path}[${index}]`, missing));
    }
  } else if (isObject(template)) {
    if (!isObject(value)) {
      missing.push(path);
    } else {
      for (const [key, childTemplate] of Object.entries(template)) {
        collectMissing(value[key], childTemplate, path ? `${path}.${key}` : key, missing);
      }
    }
  }
}

export function validateContentForPublish(locale: Locale, draft: unknown) {
  const content = validateContentPatch(draft);
  const missing: string[] = [];
  collectMissing(content, defaultStaticContent(locale), "", missing);

  if (missing.length > 0) {
    throw new ApiError(422, "INCOMPLETE_CONTENT", "Konten belum lengkap untuk dipublikasikan.",
      missing.map((path) => ({ path, message: "Field wajib belum terisi." })),
    );
  }

  return content;
}

export async function validateContentMedia(content: StaticDraft, db: Prisma.TransactionClient) {
  const references = [
    ...staticImageSections.map((section) => ({
      path: `${section}.imageMediaId`,
      id: content[section]?.imageMediaId,
    })),
    { path: "seo.ogImageMediaId", id: content.seo?.ogImageMediaId },
  ].filter((reference): reference is { path: string; id: string } => typeof reference.id === "string");

  if (references.length === 0) return;
  const rows = await db.media.findMany({
    where: { id: { in: [...new Set(references.map(({ id }) => id))] } },
    select: { id: true, width: true, height: true },
  });
  const mediaById = new Map(rows.map((row) => [row.id, row]));
  const errors = references.flatMap(({ path, id }) => {
    const media = mediaById.get(id);
    if (!media) return [{ path, message: "Media tidak ditemukan." }];
    if (path === "seo.ogImageMediaId" && media.width > 0 && media.height > 0 &&
      (media.width < 1200 || media.height < 630)) {
      return [{ path, message: "Dimensi minimal 1200x630 px." }];
    }
    return [];
  });

  if (errors.length) {
    throw new ApiError(422, "VALIDATION_ERROR", "Referensi media tidak valid.", errors);
  }
}
