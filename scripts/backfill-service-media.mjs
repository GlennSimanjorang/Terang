import nextEnv from "@next/env";
import { PrismaClient } from "@prisma/client";
import { stat } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

nextEnv.loadEnvConfig(process.cwd());
const prisma = new PrismaClient();
const entries = [
  ["svc_01", "med_svc_01", "/assets/services/service-concept-creative-direction.png"],
  ["svc_02", "med_svc_02", "/assets/services/service-event-management.png"],
  ["svc_03", "med_svc_03", "/assets/services/service-technical-production.png"],
  ["svc_04", "med_svc_04", "/assets/services/service-stage-audiovisual.png"],
];

async function main() {
  const assets = await Promise.all(entries.map(async ([serviceId, mediaId, url]) => {
    const file = path.join(process.cwd(), "public", url.slice(1));
    const [fileStats, metadata] = await Promise.all([stat(file), sharp(file).metadata()]);
    if (!fileStats.isFile() || metadata.format !== "png" || !metadata.width || !metadata.height) throw new Error(`Invalid service image asset: ${url}`);
    return { serviceId, mediaId, url, file: path.basename(file), size: fileStats.size, width: metadata.width, height: metadata.height };
  }));
  await prisma.$transaction(async db => {
    for (const asset of assets) {
      const service = await db.service.findUnique({ where: { id: asset.serviceId }, select: { id: true, mediaId: true } });
      if (!service) throw new Error(`Missing expected service: ${asset.serviceId}`);
      if (service.mediaId !== null) continue;
      const byUrl = await db.media.findFirst({ where: { url: asset.url } });
      const byId = await db.media.findUnique({ where: { id: asset.mediaId } });
      if (byId && byId.url !== asset.url) throw new Error(`Media ID collision: ${asset.mediaId}`);
      const media = byUrl ?? byId ?? await db.media.create({ data: {
        id: asset.mediaId, url: asset.url, folder: "services", mimeType: "image/png", originalFilename: asset.file,
        width: asset.width, height: asset.height, size: asset.size,
      } });
      await db.service.updateMany({ where: { id: service.id, mediaId: null }, data: { mediaId: media.id } });
    }
  }, { isolationLevel: "Serializable" });
  const result = await prisma.service.findMany({ where: { id: { in: entries.map(([id]) => id) } }, orderBy: { order: "asc" }, include: { media: true } });
  console.log(JSON.stringify(result.map(({ id, order, mediaId, media }) => ({ id, order, mediaId, media: media && { id: media.id, url: media.url, folder: media.folder, width: media.width, height: media.height, size: media.size } })), null, 2));
}

main().catch(error => { console.error("Service media backfill failed.", error instanceof Error ? error.message : "Unknown error"); process.exitCode = 1; }).finally(() => prisma.$disconnect());
