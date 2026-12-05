import { z } from "zod";
import { ok, parseJson, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { triggerRevalidate } from "@/lib/server/revalidate";
import { getSettings } from "@/lib/server/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  contact: z.object({
    email: z.string().trim().email("Format email tidak valid."),
    phone: z.string().trim().min(1, "Nomor telepon wajib diisi."),
    whatsappNumber: z
      .string()
      .trim()
      .regex(/^\d{8,15}$/, "whatsappNumber hanya boleh digit dengan kode negara."),
  }),
  socialLinks: z.array(
    z.object({
      platform: z.enum(["instagram", "linkedin", "youtube", "tiktok", "facebook", "x"]),
      label: z.string().trim().min(1, "Label sosial media wajib diisi."),
      url: z.string().trim().url("URL sosial media tidak valid.").startsWith("https://", "URL wajib https://"),
    }),
  ),
  whatsappCta: z.object({
    translations: z.object({
      id: z.object({ prefilledText: z.string().trim().min(1, "Teks WhatsApp wajib diisi.") }),
      en: z.object({ prefilledText: z.string().trim().min(1, "Teks WhatsApp wajib diisi.") }),
    }),
  }),
});

export const GET = withApi(async (request: Request) => {
  await requireRole(request, ["admin", "editor"]);
  return ok(await getSettings());
});

export const PUT = withApi(async (request: Request) => {
  await requireRole(request, ["admin"]);
  const body = validate(schema, await parseJson(request));

  const setting = await prisma.setting.upsert({
    where: { id: "singleton" },
    update: {
      contact: body.contact,
      socialLinks: body.socialLinks,
      whatsappCta: body.whatsappCta,
    },
    create: {
      id: "singleton",
      contact: body.contact,
      socialLinks: body.socialLinks,
      whatsappCta: body.whatsappCta,
    },
  });

  triggerRevalidate("settings.changed", ["content", "settings"], ["id", "en"]);
  return ok(setting);
});
