import { randomUUID } from "node:crypto";
import { win32 } from "node:path";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { ok, validate, validationError, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { mediaPublicSelect } from "@/lib/server/collections";
import { prisma } from "@/lib/server/db";
import { readUploadForm, validateImage } from "@/lib/server/media-image";
import { mediaFolders } from "@/lib/server/media-references";
import { removeUpload, writeUpload } from "@/lib/server/media-storage";
import { paginationParams, singleQueryParam } from "@/lib/server/query";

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
  const { page, limit, skip } = paginationParams(params, { defaultPage: 1, defaultLimit: 20, maxLimit: 100 });
  const rawLimit = singleQueryParam(params, "limit");
  if (rawLimit !== undefined && Number(rawLimit) > 100) validationError("limit", "Maksimal 100.");
  const { folder, search } = validate(listSchema, {
    folder: singleQueryParam(params, "folder") ?? undefined,
    search: singleQueryParam(params, "search") ?? undefined,
  });

  const contains = search?.replace(/[\\%_]/g, "\\$&");
  const where = {
    ...(folder ? { folder } : {}),
    ...(contains ? { OR: [
      { id: { contains, mode: "insensitive" as const } },
      { url: { contains, mode: "insensitive" as const } },
      { mimeType: { contains, mode: "insensitive" as const } },
      { originalFilename: { contains, mode: "insensitive" as const } },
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
  const displayName = win32.basename(file.name).replace(/\p{C}/gu, "").trim();
  const originalFilename = Array.from(displayName).slice(0, 255).join("") || null;

  let media;
  try {
    media = await prisma.media.create({
      data: { url, storagePath, originalFilename, width, height, mimeType, folder: folder.data, size: file.size },
      select: { id: true, url: true, originalFilename: true, width: true, height: true, mimeType: true },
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
