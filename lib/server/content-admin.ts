import { ApiError } from "@/lib/server/api";
import { defaultStaticContent, STATIC_CONTENT_KEYS, type StaticContentKey } from "@/lib/server/defaults";
import { prisma } from "@/lib/server/db";
import type { Locale } from "@/types/i18n";

type Json = Record<string, unknown>;

const ALLOWED_KEYS = new Set<string>(STATIC_CONTENT_KEYS);
const NULLABLE_PATHS = new Set(["seo.ogTitle", "seo.ogDescription"]);
const STRING_KEYS = new Set<StaticContentKey>(["homeLabel", "headerCta"]);

function isPlainObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validateContentPatch(content: unknown) {
  if (!isPlainObject(content)) {
    throw new ApiError(422, "VALIDATION_ERROR", "Field content wajib berupa objek.", [
      { path: "content", message: "Harus berupa objek." },
    ]);
  }

  const keys = Object.keys(content);
  for (const key of keys) {
    if (!ALLOWED_KEYS.has(key)) {
      throw new ApiError(422, "VALIDATION_ERROR", `Kunci "${key}" tidak dapat diubah lewat endpoint ini.`, [
        { path: `content.${key}`, message: "Kunci tidak diizinkan." },
      ]);
    }
    if (STRING_KEYS.has(key as StaticContentKey)) {
      if (typeof content[key] !== "string" || String(content[key]).trim().length === 0) {
        throw new ApiError(422, "VALIDATION_ERROR", `Field ${key} wajib berupa teks yang terisi.`, [
          { path: `content.${key}`, message: "Wajib berupa teks yang terisi." },
        ]);
      }
      continue;
    }
    if (!isPlainObject(content[key])) {
      throw new ApiError(422, "VALIDATION_ERROR", `Field ${key} wajib berupa objek.`, [
        { path: `content.${key}`, message: "Harus berupa objek." },
      ]);
    }
  }

  return content as Record<StaticContentKey, unknown>;
}

function collectMissing(value: unknown, template: unknown, path: string, missing: string[]) {
  if (NULLABLE_PATHS.has(path)) {
    if (value !== null && value !== undefined && typeof value !== "string") {
      missing.push(`${path} (harus teks atau null)`);
    }
    return;
  }

  if (typeof template === "string") {
    if (typeof value !== "string" || value.trim().length === 0) {
      missing.push(path);
    }
    return;
  }

  if (Array.isArray(template)) {
    if (!Array.isArray(value) || value.length === 0) {
      missing.push(path);
      return;
    }
    const itemTemplate = template[0];
    if (itemTemplate !== undefined) {
      value.forEach((item, index) => {
        collectMissing(item, itemTemplate, `${path}[${index}]`, missing);
      });
    }
    return;
  }

  if (isPlainObject(template)) {
    if (!isPlainObject(value)) {
      missing.push(path);
      return;
    }
    for (const [key, childTemplate] of Object.entries(template)) {
      collectMissing(value[key], childTemplate, path ? `${path}.${key}` : key, missing);
    }
    return;
  }

  if (template === null) {
    return;
  }

  if (value === undefined || value === null) {
    missing.push(path);
  }
}

export function incompleteContentPaths(locale: Locale, content: unknown) {
  const missing: string[] = [];
  collectMissing(content, defaultStaticContent(locale), "", missing);
  return missing;
}

export function isSameContent(first: unknown, second: unknown) {
  return JSON.stringify(first) === JSON.stringify(second);
}

export async function validateSeoLimits(seo: unknown) {
  if (!isPlainObject(seo)) return;

  const limit = (field: string, max: number) => {
    const value = seo[field];
    if (typeof value === "string" && value.length > max) {
      throw new ApiError(422, "VALIDATION_ERROR", `${field} maksimal ${max} karakter.`, [
        { path: `seo.${field}`, message: `Maksimal ${max} karakter.` },
      ]);
    }
  };

  limit("title", 60);
  limit("description", 160);
  limit("ogDescription", 160);

  const mediaId = seo.ogImageMediaId;
  if (typeof mediaId === "string" && mediaId.length > 0) {
    const media = await prisma.media.findUnique({
      where: { id: mediaId },
      select: { id: true, width: true, height: true },
    });
    if (!media) {
      throw new ApiError(422, "VALIDATION_ERROR", "Media gambar OG tidak ditemukan.", [
        { path: "seo.ogImageMediaId", message: "Media tidak ditemukan." },
      ]);
    }
    if (media.width > 0 && media.height > 0 && (media.width < 1200 || media.height < 630)) {
      throw new ApiError(422, "VALIDATION_ERROR", "Gambar OG minimal 1200x630 px.", [
        { path: "seo.ogImageMediaId", message: "Dimensi minimal 1200x630 px." },
      ]);
    }
  }
}
