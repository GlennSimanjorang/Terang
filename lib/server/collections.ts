import { z } from "zod";
import { ApiError, validationError } from "@/lib/server/api";
import { Prisma } from "@prisma/client";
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
  originalFilename: true,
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
  mediaId: z.string().trim().min(1).nullish(),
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
  mediaId: z.string().trim().min(1).nullish(),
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

const reorderTables = {
  services: "Service",
  projects: "Project",
  gallery: "GalleryItem",
  clients: "Client",
  testimonials: "Testimonial",
} as const;

export async function reorderCollection(kind: keyof typeof reorderTables, orderedIds: string[]) {
  if (new Set(orderedIds).size !== orderedIds.length) {
    validationError("orderedIds", "ID tidak boleh berulang.");
  }
  const table = reorderTables[kind];
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await prisma.$transaction(async (tx) => {
        // This table lock also excludes concurrent inserts while the total ordering is rebuilt.
        await tx.$executeRawUnsafe(`LOCK TABLE "${table}" IN SHARE ROW EXCLUSIVE MODE`);
        const existing = await tx.$queryRawUnsafe<Array<{ id: string }>>(
          `SELECT "id" FROM "${table}" ORDER BY "order" ASC, "id" ASC`,
        );
        const existingIds = new Set(existing.map(({ id }) => id));
        const missing = orderedIds.find((id) => !existingIds.has(id));
        if (missing) throw new ApiError(404, "NOT_FOUND", "Ada ID koleksi yang tidak ditemukan.", [
          { path: "orderedIds", message: "Periksa kembali ID koleksi." },
        ]);
        const requested = new Set(orderedIds);
        const completeOrder = [...orderedIds, ...existing.map(({ id }) => id).filter((id) => !requested.has(id))];
        for (const [index, id] of completeOrder.entries()) {
          await tx.$executeRawUnsafe(`UPDATE "${table}" SET "order" = $1 WHERE "id" = $2`, (index + 1) * 10, id);
        }
      }, { isolationLevel: "Serializable" });
      return;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034" && attempt < 2) continue;
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
        throw new ApiError(409, "CONFLICT", "Urutan koleksi berubah bersamaan. Muat ulang dan coba lagi.");
      }
      throw error;
    }
  }
}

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
