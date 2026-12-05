import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { ApiError } from "@/lib/server/api";
import { prisma } from "@/lib/server/db";

export const mediaPublicSelect = {
  id: true,
  url: true,
  width: true,
  height: true,
  mimeType: true,
  folder: true,
  size: true,
  createdAt: true,
} satisfies Prisma.MediaSelect;

const nonEmpty = (label: string) => z.string().trim().min(1, `${label} wajib diisi.`);

export const serviceTranslationSchema = z.object({
  title: nonEmpty("Title"),
  descriptionDesktop: nonEmpty("Description desktop"),
  descriptionCompact: nonEmpty("Description compact"),
  capabilities: z.array(nonEmpty("Capability")).min(1, "Minimal satu capability."),
});

export const serviceTranslationsSchema = z.object({
  id: serviceTranslationSchema,
  en: serviceTranslationSchema,
});

export const serviceCreateSchema = z.object({
  order: z.number().int().nonnegative().optional(),
  isPublished: z.boolean().optional(),
  translations: serviceTranslationsSchema,
});

export const serviceUpdateSchema = serviceCreateSchema.partial();

export const projectTranslationSchema = z.object({
  title: nonEmpty("Title"),
  category: nonEmpty("Category"),
  annotation: z.string().default(""),
  imageAlt: nonEmpty("Image alt"),
  description: z.string().nullable().optional(),
});

export const projectTranslationsSchema = z.object({
  id: projectTranslationSchema,
  en: projectTranslationSchema,
});

export const projectCreateSchema = z.object({
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug hanya boleh huruf kecil, angka, dan tanda hubung.")
    .optional(),
  mediaId: z.string().min(1).optional(),
  order: z.number().int().nonnegative().optional(),
  isFeatured: z.boolean().optional(),
  isPublished: z.boolean().optional(),
  translations: projectTranslationsSchema,
});

export const projectUpdateSchema = projectCreateSchema.partial();

export const galleryTranslationSchema = z.object({
  title: nonEmpty("Title"),
  alt: nonEmpty("Alt"),
  description: z.string().nullable().optional(),
});

export const galleryTranslationsSchema = z.object({
  id: galleryTranslationSchema,
  en: galleryTranslationSchema,
});

export const galleryCreateSchema = z.object({
  mediaId: z.string().min(1, "mediaId wajib diisi."),
  objectPosition: z
    .string()
    .trim()
    .regex(
      /^(left|center|right|top|bottom|\d+(\.\d+)?%)(\s+(left|center|right|top|bottom|\d+(\.\d+)?%))?$/,
      "objectPosition harus berformat CSS object-position.",
    )
    .optional(),
  order: z.number().int().nonnegative().optional(),
  isPlaceholder: z.boolean().optional(),
  isPublished: z.boolean().optional(),
  translations: galleryTranslationsSchema,
});

export const galleryUpdateSchema = galleryCreateSchema.partial();

export const reorderSchema = z.object({
  orderedIds: z.array(z.string().min(1)).min(1, "orderedIds wajib berisi minimal satu id."),
});

export const clientCreateSchema = z.object({
  name: nonEmpty("Nama klien"),
  mediaId: z.string().min(1, "mediaId wajib diisi."),
  alt: nonEmpty("Alt"),
  width: z.number().int().positive().optional(),
  order: z.number().int().nonnegative().optional(),
  isApproved: z.boolean().optional(),
  isPublished: z.boolean().optional(),
});

export const clientUpdateSchema = clientCreateSchema.partial();

export const testimonialCreateSchema = z.object({
  quote: nonEmpty("Quote"),
  clientName: nonEmpty("Nama klien"),
  role: nonEmpty("Jabatan"),
  projectName: nonEmpty("Nama proyek"),
  order: z.number().int().nonnegative().optional(),
  isApproved: z.boolean().optional(),
  isPublished: z.boolean().optional(),
});

export const testimonialUpdateSchema = testimonialCreateSchema.partial();

export async function assertMediaExists(mediaId: string) {
  const media = await prisma.media.findUnique({ where: { id: mediaId }, select: { id: true } });
  if (!media) {
    throw new ApiError(422, "VALIDATION_ERROR", "Media tidak ditemukan.", [
      { path: "mediaId", message: "Media tidak ditemukan." },
    ]);
  }
}

export function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
}

export async function uniqueProjectSlug(base: string) {
  const initial = slugify(base) || "project";
  let candidate = initial;
  let suffix = 2;
  while (await prisma.project.findUnique({ where: { slug: candidate }, select: { id: true } })) {
    candidate = `${initial}-${suffix}`;
    suffix += 1;
  }
  return candidate;
}

export function revalidateCollection(tag: "services" | "projects" | "gallery" | "clients-trust") {
  return { event: "collection.changed" as const, tags: ["content", tag], locales: ["id", "en"] as Array<"id" | "en"> };
}
