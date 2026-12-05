import { Prisma, PrismaClient } from "@prisma/client";
import { loadEnvConfig } from "@next/env";
import bcrypt from "bcryptjs";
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
    await prisma.media.upsert({
      where: { id: media.id },
      update: {},
      create: {
        id: media.id,
        url: media.url,
        mimeType: media.mimeType,
        folder: media.folder,
      },
    });
  }
  console.log(`Media: ${SEED_MEDIA.length} aset awal siap.`);
}

async function seedContent() {
  for (const locale of locales) {
    const content = defaultStaticContent(locale);
    const row = await prisma.staticContent.upsert({
      where: { locale },
      update: {},
      create: {
        locale,
        draft: content,
        published: content,
        draftVersion: 1,
        publishedVersion: 1,
        publishedAt: new Date(),
      },
    });

    await prisma.contentVersion.upsert({
      where: { locale_version: { locale, version: row.publishedVersion } },
      update: {},
      create: {
        locale,
        version: row.publishedVersion,
        content: row.published as Prisma.InputJsonValue,
        publishedAt: row.publishedAt ?? new Date(),
      },
    });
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
  }

  for (const project of seedProjects()) {
    await prisma.project.upsert({
      where: { id: project.id },
      update: {},
      create: project,
    });
  }

  for (const item of seedGallery()) {
    await prisma.galleryItem.upsert({
      where: { id: item.id },
      update: {},
      create: item,
    });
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

const REJECTED_ADMIN_PASSWORDS = new Set([
  "terangadmin2026!",
  "password",
  "password123!",
  "changeme",
  "change-me",
  "admin",
  "admin123456789",
]);

async function seedAdmin() {
  const activeAdmins = await prisma.user.count({ where: { role: "admin", status: "active" } });
  if (activeAdmins > 0) {
    console.log("Admin sudah ada; seed admin dilewati.");
    return;
  }

  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  const name = process.env.SEED_ADMIN_NAME?.trim() || "TERANG Admin";

  if (!email || !email.includes("@")) {
    throw new Error("SEED_ADMIN_EMAIL wajib diisi dengan email yang valid saat membuat admin pertama.");
  }
  if (!password || password.length < 12 || password.length > 128) {
    throw new Error("SEED_ADMIN_PASSWORD wajib diisi, minimal 12 dan maksimal 128 karakter.");
  }
  if (
    REJECTED_ADMIN_PASSWORDS.has(password.toLowerCase()) ||
    /change[-_ ]?me|ganti[-_ ]|placeholder|example|default/i.test(password)
  ) {
    throw new Error("SEED_ADMIN_PASSWORD masih memakai nilai default/placeholder. Gunakan password acak yang kuat.");
  }
  if (password.toLowerCase() === email) {
    throw new Error("SEED_ADMIN_PASSWORD tidak boleh sama dengan email.");
  }

  await prisma.user.upsert({
    where: { email },
    update: {
      role: "admin",
      status: "active",
      passwordHash: await bcrypt.hash(password, 12),
    },
    create: {
      name,
      email,
      role: "admin",
      status: "active",
      passwordHash: await bcrypt.hash(password, 12),
    },
  });

  console.log(`Admin awal dibuat: ${email} (password diambil dari SEED_ADMIN_PASSWORD).`);
}

async function main() {
  await seedMedia();
  await seedContent();
  await seedCollections();
  await seedSettings();
  await seedAdmin();
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
