import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { imageSize } from "image-size";
import { z } from "zod";
import { ApiError, ok, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";

export const runtime = "nodejs";

const folderSchema = z.enum([
  "hero",
  "introduction",
  "capabilities",
  "projects",
  "gallery",
  "clients",
  "contact",
]);

const MAX_BYTES = Number(process.env.MEDIA_MAX_BYTES ?? 10 * 1024 * 1024);

const extensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
};

export const POST = withApi(async (request: Request) => {
  await requireRole(request, ["admin", "editor"]);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new ApiError(400, "INVALID_JSON", "Request harus berupa multipart/form-data.");
  }

  const file = form.get("file");
  const folderValue = form.get("folder");
  if (!(file instanceof File)) {
    throw new ApiError(422, "VALIDATION_ERROR", "Field file wajib berisi gambar.", [
      { path: "file", message: "File wajib diunggah." },
    ]);
  }
  const folder = folderSchema.safeParse(folderValue);
  if (!folder.success) {
    throw new ApiError(422, "VALIDATION_ERROR", "Folder media tidak valid.", [
      { path: "folder", message: "Gunakan folder yang tersedia." },
    ]);
  }
  if (file.size > MAX_BYTES) {
    throw new ApiError(422, "VALIDATION_ERROR", "Ukuran file terlalu besar.", [
      { path: "file", message: `Maksimal ${Math.floor(MAX_BYTES / 1024 / 1024)} MB.` },
    ]);
  }

  const extension = extensions[file.type];
  if (!extension) {
    throw new ApiError(422, "VALIDATION_ERROR", "Tipe file tidak didukung.", [
      { path: "file", message: "Gunakan JPEG, PNG, WebP, AVIF, atau GIF." },
    ]);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  let width = 0;
  let height = 0;
  try {
    const size = imageSize(buffer);
    width = size.width ?? 0;
    height = size.height ?? 0;
  } catch {
    throw new ApiError(422, "VALIDATION_ERROR", "File gambar tidak dapat dibaca.", [
      { path: "file", message: "File gambar rusak atau tidak valid." },
    ]);
  }

  const filename = `${randomUUID()}.${extension}`;
  const storageDir = process.env.MEDIA_DIR
    ? path.join(/* turbopackIgnore: true */ path.resolve(process.env.MEDIA_DIR), folder.data)
    : path.join(/* turbopackIgnore: true */ process.cwd(), "public", "uploads", folder.data);
  const storagePath = path.join(/* turbopackIgnore: true */ storageDir, filename);

  await mkdir(storageDir, { recursive: true });
  await writeFile(storagePath, buffer);

  const base = (process.env.MEDIA_BASE_URL ?? "").replace(/\/$/, "");
  const url = `${base}/uploads/${folder.data}/${filename}`;

  const media = await prisma.media.create({
    data: {
      url,
      storagePath,
      width,
      height,
      mimeType: file.type,
      folder: folder.data,
      size: file.size,
    },
  });

  return ok(
    {
      id: media.id,
      url: media.url,
      width: media.width,
      height: media.height,
      mimeType: media.mimeType,
    },
    {},
    201,
  );
});
