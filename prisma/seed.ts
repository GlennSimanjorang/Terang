import { Prisma, PrismaClient } from "@prisma/client";
import { loadEnvConfig } from "@next/env";
import { stat } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { hashPassword } from "../lib/server/password";
import { seedAdminConfiguration, type SeedAdmin } from "../lib/server/seed-config";
import { contentMediaReferences, lockMediaReferences } from "../lib/server/media-references";
import {
  DEFAULT_SETTINGS,
  SEED_MEDIA,
  defaultStaticContent,
  seedGallery,
  seedProjects,
  seedServices,
} from "../lib/server/defaults";
import type { Locale } from "../types/i18n";

loadEnvConfig(process.cwd());

const prisma = new PrismaClient();

const locales: Locale[] = ["id", "en"];

async function seedMedia() {
  for (const media of SEED_MEDIA) {
    const filePath = path.join(process.cwd(), "public", media.url.replace(/^\//, ""));
    const [fileStats, dimensions] = await Promise.all([stat(filePath), sharp(filePath).metadata()]);
    await prisma.media.upsert({
      where: { id: media.id },
      update: {},
      create: {
        id: media.id,
        url: media.url,
        mimeType: media.mimeType,
        folder: media.folder,
        width: dimensions.width ?? 0,
        height: dimensions.height ?? 0,
        size: fileStats.size,
        originalFilename: path.basename(media.url),
      },
    });
  }
  console.log(`Media: ${SEED_MEDIA.length} aset awal siap.`);
}

async function seedContent() {
  for (const locale of locales) {
    const content = defaultStaticContent(locale);
    const existing = await prisma.staticContent.findUnique({ where: { locale } });
    const snapshot = existing ? existing.published : content;
    const version = existing?.publishedVersion ?? 1;
    const publishedAt = existing?.publishedAt ?? new Date();
    await prisma.$transaction(async (db) => {
      await lockMediaReferences(db, contentMediaReferences(snapshot));
      if (!existing) {
        await db.staticContent.upsert({
          where: { locale }, update: {},
          create: { locale, draft: content, published: content, draftVersion: 1, publishedVersion: 1, publishedAt },
        });
      }
      await db.contentVersion.upsert({
        where: { locale_version: { locale, version } },
        update: {},
        create: { locale, version, content: snapshot as Prisma.InputJsonValue, publishedAt },
      });
    }, { isolationLevel: "ReadCommitted" });
  }
  console.log("Konten statis: draft dan published awal siap.");
}

async function seedCollections() {
  for (const service of seedServices()) {
    await prisma.service.upsert({
      where: { id: service.id },
      update: {},
      create: service,
    });
    await prisma.service.updateMany({ where: { id: service.id, mediaId: null }, data: { mediaId: service.mediaId } });
  }

  for (const project of seedProjects()) {
    await prisma.$transaction(async (db) => {
      await lockMediaReferences(db, [{ path: "mediaId", id: project.mediaId }]);
      await db.project.upsert({ where: { id: project.id }, update: {}, create: project });
    }, { isolationLevel: "ReadCommitted" });
  }

  for (const item of seedGallery()) {
    await prisma.$transaction(async (db) => {
      await lockMediaReferences(db, [{ path: "mediaId", id: item.mediaId }]);
      await db.galleryItem.upsert({ where: { id: item.id }, update: {}, create: item });
    }, { isolationLevel: "ReadCommitted" });
  }

  console.log("Koleksi: layanan, proyek, dan galeri awal siap.");
}

async function seedSettings() {
  await prisma.setting.upsert({
    where: { id: "singleton" },
    update: {},
    create: {
      id: "singleton",
      contact: DEFAULT_SETTINGS.contact,
      socialLinks: DEFAULT_SETTINGS.socialLinks,
      whatsappCta: DEFAULT_SETTINGS.whatsappCta,
    },
  });
  console.log("Settings awal siap.");
}

async function getSeedAdminConfiguration(): Promise<SeedAdmin | null> {
  const activeAdmins = await prisma.user.count({ where: { role: "admin", status: "active" } });
  return seedAdminConfiguration(process.env, activeAdmins > 0);
}

async function seedAdmin(configuration: SeedAdmin | null) {
  if (!configuration) {
    console.log("Admin aktif sudah ada; seed admin dilewati.");
    return;
  }
  const { email, password, name } = configuration;
  const passwordHash = await hashPassword(password);
  await prisma.user.upsert({
    where: { email },
    update: {
      role: "admin",
      status: "active",
      passwordHash,
    },
    create: {
      name,
      email,
      role: "admin",
      status: "active",
      passwordHash,
    },
  });

  console.log(`Admin awal dibuat: ${email} (password diambil dari SEED_ADMIN_PASSWORD).`);
}

async function main() {
  // Validate required first-admin credentials before writing any seed records.
  const adminConfiguration = await getSeedAdminConfiguration();
  await seedMedia();
  await seedContent();
  await seedCollections();
  await seedSettings();
  await seedAdmin(adminConfiguration);
}

main()
  .catch((error) => {
    if (error instanceof Error && /^(SEED_ADMIN_EMAIL|SEED_ADMIN_PASSWORD)/.test(error.message)) {
      console.error(`[seed] ${error.message}`);
    } else {
      console.error("[seed] Seed gagal. Pastikan database dapat diakses, migrasi sudah diterapkan, dan variabel seed wajib valid.");
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
