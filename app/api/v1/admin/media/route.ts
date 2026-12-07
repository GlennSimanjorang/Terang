import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { ok, validate, validationError, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { mediaPublicSelect } from "@/lib/server/collections";
import { prisma } from "@/lib/server/db";
import { readUploadForm, validateImage } from "@/lib/server/media-image";
import { mediaFolders } from "@/lib/server/media-references";
import { removeUpload, writeUpload } from "@/lib/server/media-storage";

export const runtime = "nodejs";

const folderSchema = z.enum(mediaFolders);
const rejectedInsertCodes = new Set(["P2000", "P2002", "P2003", "P2004", "P2011", "P2012", "P2013", "P2020"]);
const positiveInteger = z.string().regex(/^\d+$/, "Gunakan bilangan bulat positif.")
  .transform(Number).pipe(z.number().int().positive().max(2_147_483_647));
const listSchema = z.object({
  page: positiveInteger.optional(),
  limit: positiveInteger.refine((value) => value <= 100, "Maksimal 100.").optional(),
  folder: folderSchema.optional(),
  search: z.string().trim().min(1).max(120).optional(),
});

export const GET = withApi(async (request: Request) => {
  await requireRole(request, ["admin", "editor"]);
  const params = new URL(request.url).searchParams;
  const { page = 1, limit = 20, folder, search } = validate(listSchema, {
    page: params.get("page") ?? undefined,
    limit: params.get("limit") ?? undefined,
    folder: params.get("folder") ?? undefined,
    search: params.get("search") ?? undefined,
  });
  const skip = (page - 1) * limit;
  if (skip > 2_147_483_647) validationError("page", "Nomor halaman terlalu besar.");

  const contains = search?.replace(/[\\%_]/g, "\\$&");
  const where = {
    ...(folder ? { folder } : {}),
    ...(contains ? { OR: [
      { id: { contains, mode: "insensitive" as const } },
      { url: { contains, mode: "insensitive" as const } },
      { mimeType: { contains, mode: "insensitive" as const } },
    ] } : {}),
  };
  const [items, total] = await prisma.$transaction([
    prisma.media.findMany({
      where, skip, take: limit, select: mediaPublicSelect,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    }),
    prisma.media.count({ where }),
  ], { isolationLevel: "RepeatableRead" });

  return ok(items, { pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
});

export const POST = withApi(async (request: Request) => {
  await requireRole(request, ["admin", "editor"]);
  const form = await readUploadForm(request);
  const file = form.get("file");
  if (!(file instanceof File)) validationError("file", "Field file wajib berisi gambar.");
  const folder = folderSchema.safeParse(form.get("folder"));
  if (!folder.success) validationError("folder", "Gunakan folder yang tersedia.");

  const { extension, mimeType, buffer, width, height } = await validateImage(file);
  const pathname = `/uploads/${folder.data}/${randomUUID()}.${extension}`;
  const url = (process.env.MEDIA_BASE_URL ?? "").replace(/\/$/, "") + pathname;
  const storagePath = await writeUpload(pathname, buffer);

  let media;
  try {
    media = await prisma.media.create({
      data: { url, storagePath, width, height, mimeType, folder: folder.data, size: file.size },
      select: { id: true, url: true, width: true, height: true, mimeType: true },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && rejectedInsertCodes.has(error.code)) {
      await removeUpload(pathname);
    } else {
      // A connection failure can leave the insert outcome unknown.
      console.warn("[media] Verify upload insert before cleanup", pathname);
    }
    throw error;
  }

  return ok(media, {}, 201);
});
