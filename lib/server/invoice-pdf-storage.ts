import { createHash, randomUUID } from "node:crypto";
import { lstat, mkdir, open, realpath, unlink } from "node:fs/promises";
import path from "node:path";
import type { Prisma } from "@prisma/client";
import { ApiError } from "./api";
import { prisma } from "./db";
import { renderInvoicePdf } from "./invoice-pdf";
import { buildInvoicePdfModel, type PdfSource } from "./invoice-pdf-model";
import type { InvoiceRecord } from "./invoices";
import { readUpload } from "./media-storage";

function checksum(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function pdfPath(key: string, create = false) {
  if (!/^[a-f0-9]{32}-[a-f0-9]{64}$/.test(key)) throw new Error("Invalid invoice PDF key");
  const root = path.resolve(/* turbopackIgnore: true */ process.env.INVOICE_PDF_DIR || "private-invoices");
  const media = path.resolve(/* turbopackIgnore: true */ process.env.MEDIA_DIR || "public/uploads");
  const forbidden = [path.resolve("public"), path.resolve(".next"), media];
  for (const directory of forbidden) {
    // Resolve runtime paths for safety without bundling their contents.
    const base = await realpath(/* turbopackIgnore: true */ directory).catch(() => directory);
    for (const prefix of [directory, base]) {
      if (!path.relative(prefix, root) || root.toLowerCase().startsWith(prefix.toLowerCase() + path.sep)) {
        throw new Error("Unsafe invoice PDF directory");
      }
    }
  }
  if (create) await mkdir(root, { recursive: true, mode: 0o700 });
  if (path.relative(root, await realpath(root))) throw new Error("Linked invoice PDF directory");
  return path.join(/* turbopackIgnore: true */ root, key + ".pdf");
}

export async function readInvoicePdf(key: string | null) {
  if (key === null) throw new ApiError(409, "PDF_LEGACY", "PDF asli belum tersimpan untuk invoice ini.");
  try {
    const file = await pdfPath(key);
    const stat = await lstat(file);
    if (!stat.isFile() || stat.nlink !== 1) throw new Error("Invalid PDF file");
    const handle = await open(file, "r");
    try {
      const opened = await handle.stat();
      if (opened.dev !== stat.dev || opened.ino !== stat.ino || opened.nlink !== 1) {
        throw new Error("PDF changed during open");
      }
      const bytes = await handle.readFile();
      if (checksum(bytes) !== key.slice(33)) {
        throw new ApiError(503, "PDF_CORRUPT", "PDF invoice rusak.");
      }
      return bytes;
    } finally {
      await handle.close();
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    const missing = (error as NodeJS.ErrnoException).code === "ENOENT";
    throw new ApiError(503, missing ? "PDF_MISSING" : "PDF_UNAVAILABLE", "PDF invoice tidak tersedia.");
  }
}

export async function removeInvoicePdf(key: string | null) {
  if (!key) return;
  try {
    await unlink(await pdfPath(key));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") console.warn("[invoice-pdf] Cleanup pending", key);
  }
}

export async function invoiceArtworkBytes(db: Prisma.TransactionClient, id: string | null) {
  if (!id) return undefined;
  const media = await db.media.findUniqueOrThrow({ where: { id }, select: { url: true } });
  return readUpload(media.url);
}

async function lockFile(db: Prisma.TransactionClient, key: string) {
  await db.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${key}, 1))`;
}

export async function renderInvoiceDocument(
  db: Prisma.TransactionClient,
  record: PdfSource & { issuer: Pick<InvoiceRecord["issuer"], "logoMediaId" | "signatureMediaId" | "footerMediaId"> },
  reconstructed = false,
  incompleteDraft = false,
) {
  const { issuer } = record;
  async function asset(id: string | null) {
    try {
      return await invoiceArtworkBytes(db, id);
    } catch (error) {
      if (reconstructed && (error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw error;
    }
  }
  const model = buildInvoicePdfModel(record);
  if (incompleteDraft) model.number = "DRAFT";
  const [logo, signature, footer] = await Promise.all([
    asset(issuer.logoMediaId),
    asset(issuer.signatureMediaId),
    asset(issuer.footerMediaId),
  ]);
  return renderInvoicePdf(model, { logo, signature, footer });
}

export class InvoicePdfWrite {
  private staged?: string;
  private obsolete: string | null = null;

  async publish(db: Prisma.TransactionClient, record: InvoiceRecord, reconstructed = false) {
    const bytes = await renderInvoiceDocument(db, record, reconstructed);
    const key = randomUUID().replaceAll("-", "") + "-" + checksum(bytes);
    await lockFile(db, key);
    const target = await pdfPath(key, true);
    const file = await open(target, "wx", 0o600);
    this.staged = key;
    try {
      await file.writeFile(bytes);
      await file.sync();
    } finally {
      await file.close();
    }
    if (process.platform !== "win32") {
      const directory = await open(path.dirname(target), "r");
      try {
        await directory.sync();
      } finally {
        await directory.close();
      }
    }
    await db.invoice.update({
      where: { id: record.id, revision: record.revision, AND: { pdfKey: record.pdfKey } },
      data: { pdfKey: key, pdfReconstructed: reconstructed, updatedAt: record.updatedAt },
    });
    this.obsolete = record.pdfKey;
    return { ...record, pdfKey: key, pdfReconstructed: reconstructed };
  }

  async cleanup(committed: boolean) {
    if (committed) return removeInvoicePdf(this.obsolete);
    const key = this.staged;
    if (!key) return;
    // A lost commit acknowledgement can look like rollback. Wait for the
    // publishing transaction to finish before deciding if the file is unused.
    try {
      await prisma.$transaction(async db => {
        await lockFile(db, key);
        if (!await db.invoice.findUnique({ where: { pdfKey: key }, select: { id: true } })) {
          await removeInvoicePdf(key);
        }
      }, { isolationLevel: "ReadCommitted" });
    } catch {
      console.warn("[invoice-pdf] Reconciliation pending", key);
    }
  }
}
