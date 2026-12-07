import { lstat, mkdir, open, readFile, realpath, unlink } from "node:fs/promises";
import path from "node:path";
import { setTimeout } from "node:timers/promises";
import { managedUploadPath } from "@/lib/server/media-references";

async function uploadLocation(url: string, createFolder = false) {
  const relative = managedUploadPath(url);
  if (!relative) throw new Error("Invalid managed upload URL");
  const [, , folder, filename] = relative.split("/");
  const root = process.env.MEDIA_DIR
    ? path.resolve(/* turbopackIgnore: true */ process.env.MEDIA_DIR)
    : path.join(/* turbopackIgnore: true */ process.cwd(), "public", "uploads");
  const directory = path.join(/* turbopackIgnore: true */ root, folder);
  if (createFolder) await mkdir(directory, { recursive: true });
  const [resolvedRoot, resolvedDirectory] = await Promise.all([realpath(root), realpath(directory)]);
  if (path.relative(resolvedRoot, resolvedDirectory) !== folder) {
    throw new Error("Upload folder resolves outside its managed location");
  }
  return path.join(/* turbopackIgnore: true */ resolvedDirectory, filename);
}

function isMissing(error: unknown) {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

export async function removeUpload(url: string) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const target = await uploadLocation(url);
      if (!(await lstat(target)).isFile()) throw new Error("Upload path is not a regular file");
      await unlink(target);
      return;
    } catch (error) {
      if (isMissing(error)) return;
      if (attempt < 2) await setTimeout(25 * (attempt + 1));
    }
  }
  // Only the generated public path is needed to reconcile the orphan.
  console.warn("[media] Cleanup pending", managedUploadPath(url) ?? "unrecognized upload URL");
}

export async function writeUpload(url: string, buffer: Buffer) {
  const target = await uploadLocation(url, true);
  const file = await open(target, "wx");
  try {
    try {
      await file.writeFile(buffer);
      await file.sync();
    } finally {
      await file.close();
    }
  } catch (error) {
    await removeUpload(url);
    throw error;
  }
  return target;
}

export async function readUpload(url: string) {
  const target = await uploadLocation(url);
  if (!(await lstat(target)).isFile()) throw new Error("Upload path is not a regular file");
  return readFile(target);
}
