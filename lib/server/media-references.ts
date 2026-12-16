import { Prisma } from "@prisma/client";
import { ApiError } from "@/lib/server/api";
import { prisma } from "@/lib/server/db";

export const mediaFolders = ["hero", "introduction", "capabilities", "services", "projects", "gallery", "clients", "contact", "invoices"] as const;
const managedName = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(?:jpg|png|webp|avif|gif)$/;

export function managedUploadPath(url: string) {
  const path = url.split(/[?#]/, 1)[0].match(/^(?:https?:\/\/[^/]+)?(?:\/[^/]+)*?(\/uploads\/[^/]+\/[^/]+)$/i)?.[1];
  if (!path) return null;
  const [, , folder, filename] = path.split("/");
  return mediaFolders.some((value) => value === folder) && managedName.test(filename) ? path : null;
}

type Reference = { path: string; id: string } | { path: string; url: string };

export function contentMediaReferences(content: unknown) {
  const references: Reference[] = [];
  function visit(value: unknown, path: string, key: string) {
    if (typeof value === "string") {
      if (key.toLowerCase().endsWith("mediaid")) references.push({ path, id: value });
      if (key.toLowerCase().endsWith("url")) references.push({ path, url: value });
    } else if (Array.isArray(value)) {
      value.forEach((item, index) => visit(item, `${path}[${index}]`, key));
    } else if (value && typeof value === "object") {
      for (const [child, item] of Object.entries(value)) visit(item, path ? `${path}.${child}` : child, child);
    }
  }
  visit(content, "", "");
  return references;
}

export function matchesMediaUrl(first: string, second: string) {
  const managed = managedUploadPath(first);
  return first === second || (managed !== null && managed === managedUploadPath(second));
}

export async function mediaTransaction<Result>(run: (db: Prisma.TransactionClient) => Promise<Result>) {
  try {
    return await prisma.$transaction(run, { isolationLevel: "ReadCommitted" });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === "P2034" || (error.code === "P2010" && ["40001", "40P01", "55P03"].includes(String(error.meta?.code))))) {
      throw new ApiError(409, "CONFLICT", "Media sedang diperbarui. Muat ulang dan coba lagi.");
    }
    throw error;
  }
}

export async function lockMediaReferences(db: Prisma.TransactionClient, references: Reference[]) {
  if (!references.length) return new Map<string, { id: string; width: number; height: number }>();
  const ids = new Set<string>();
  const urls = new Set<string>();
  const paths = new Set<string>();
  for (const ref of references) {
    if ("id" in ref) {
      ids.add(ref.id);
    } else {
      urls.add(ref.url);
      const path = managedUploadPath(ref.url);
      if (path) paths.add(path);
    }
  }

  // Every reference writer locks media before writing its collection or content row.
  const rows = await db.$queryRaw<Array<{ id: string; width: number; height: number; url: string }>>`
    SELECT "id", "width", "height", "url" FROM "Media"
    WHERE "id" = ANY(${[...ids]}::text[]) OR "url" = ANY(${[...urls]}::text[])
      OR substring(split_part(split_part("url", '?', 1), '#', 1) from '(/uploads/[^/]+/[^/]+)$')
        = ANY(${[...paths]}::text[])
    ORDER BY "id" FOR SHARE
  `;
  const byId = new Map(rows.map((row) => [row.id, row]));
  const errors = references.flatMap((reference) => {
    const missing = "id" in reference
      ? !byId.has(reference.id)
      : managedUploadPath(reference.url) !== null && !rows.some((row) => matchesMediaUrl(row.url, reference.url));
    return missing ? [{ path: reference.path, message: "Media tidak ditemukan." }] : [];
  });
  if (errors.length) throw new ApiError(422, "VALIDATION_ERROR", "Referensi media tidak valid.", errors);
  return byId;
}

export function withCollectionMedia<Result>(
  mediaId: string | null | undefined,
  write: (db: Prisma.TransactionClient) => Promise<Result>,
) {
  if (!mediaId) return write(prisma);
  return mediaTransaction(async (db) => {
    await lockMediaReferences(db, [{ path: "mediaId", id: mediaId }]);
    try {
      return await write(db);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
        throw new ApiError(422, "VALIDATION_ERROR", "Referensi media tidak valid.", [
          { path: "mediaId", message: "Media tidak ditemukan." },
        ]);
      }
      throw error;
    }
  });
}
