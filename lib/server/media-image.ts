import sharp from "sharp";
import { ApiError, validationError } from "@/lib/server/api";

const defaultMaxBytes = 10 * 1024 * 1024;
const maxSide = 8192;
const maxPixels = 32 * 1024 * 1024;
const maxFrames = 256;
export const mediaUploadFormats = {
  jpeg: { mimeType: "image/jpeg", extension: "jpg" },
  png: { mimeType: "image/png", extension: "png" },
  webp: { mimeType: "image/webp", extension: "webp" },
  avif: { mimeType: "image/avif", extension: "avif" },
  gif: { mimeType: "image/gif", extension: "gif" },
} as const;

export function maxUploadBytes() {
  const configured = Number(process.env.MEDIA_MAX_BYTES ?? defaultMaxBytes);
  return Number.isSafeInteger(configured) && configured > 0 ? configured : defaultMaxBytes;
}

export async function readUploadForm(request: Request) {
  const limit = maxUploadBytes();
  const requestLimit = limit + 64 * 1024;
  const contentType = request.headers.get("content-type") ?? "";
  if (!/^multipart\/form-data\s*;/i.test(contentType) || !request.body) {
    throw new ApiError(400, "INVALID_JSON", "Request harus berupa multipart/form-data.");
  }
  const tooLarge = () => validationError("file", `Ukuran file maksimal ${limit} byte.`);
  if (Number(request.headers.get("content-length")) > requestLimit) tooLarge();

  const reader = request.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > requestLimit) {
        void reader.cancel().catch(() => {});
        tooLarge();
      }
      chunks.push(value);
    }
    return await new Response(new Blob(chunks), { headers: { "Content-Type": contentType } }).formData();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, "INVALID_JSON", "Request harus berupa multipart/form-data.");
  } finally {
    reader.releaseLock();
  }
}

export async function validateImage(file: File) {
  const limit = maxUploadBytes();
  if (file.size > limit) validationError("file", `Ukuran file maksimal ${limit} byte.`);
  const buffer = Buffer.from(await file.arrayBuffer());
  try {
    const input = sharp(buffer, { animated: true, failOn: "warning", limitInputPixels: maxPixels });
    const { format, compression, width, height, pageHeight, pages = 1 } = await input.metadata();
    const detected = format === "heif" && compression === "av1" ? "avif" : format;
    const info = detected && Object.hasOwn(mediaUploadFormats, detected) ? mediaUploadFormats[detected as keyof typeof mediaUploadFormats] : undefined;
    if (!info) validationError("file", "Gunakan JPEG, PNG, WebP, AVIF, atau GIF.");
    if (info.mimeType !== file.type) validationError("file", "Tipe file tidak sesuai dengan isi gambar.");
    const frameHeight = pageHeight ?? height;
    if (!width || !frameHeight || width > maxSide || frameHeight > maxSide ||
      pages > maxFrames || width * frameHeight * pages > maxPixels) {
      validationError("file", "Dimensi atau jumlah frame gambar melebihi batas.");
    }
    // Stats forces the decoder to read pixels, including animation frames.
    await input.stats();
    return { ...info, buffer, width, height: frameHeight };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    return validationError("file", "File gambar rusak, tidak didukung, atau melebihi batas dimensi.");
  }
}
