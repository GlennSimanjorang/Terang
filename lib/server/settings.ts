import type { Setting } from "@prisma/client";
import { prisma } from "@/lib/server/db";
import { DEFAULT_SETTINGS } from "@/lib/server/defaults";
import type { Locale } from "@/types/i18n";

export type SettingsData = {
  contact: {
    email: string;
    phone: string;
    whatsappNumber: string;
  };
  socialLinks: Array<{
    platform: string;
    label: string;
    url: string;
  }>;
  whatsappCta: {
    translations: Record<Locale, { prefilledText: string }>;
  };
};

export function normaliseSettings(setting: Setting | null): SettingsData {
  return structuredClone((setting ?? DEFAULT_SETTINGS) as unknown as SettingsData);
}

export async function getSettings() {
  return normaliseSettings(await prisma.setting.findUnique({ where: { id: "singleton" } }));
}

export function buildWhatsappCta(settings: SettingsData, locale: Locale) {
  const prefilledText =
    settings.whatsappCta.translations[locale]?.prefilledText ??
    settings.whatsappCta.translations.id.prefilledText;
  return {
    prefilledText,
    url: `https://wa.me/${settings.contact.whatsappNumber}?text=${encodeURIComponent(prefilledText)}`,
  };
}

export function buildPublicSettings(settings: SettingsData, locale: Locale) {
  return {
    contact: {
      email: settings.contact.email,
      phone: settings.contact.phone,
      whatsappNumber: settings.contact.whatsappNumber,
      whatsappUrl: `https://wa.me/${settings.contact.whatsappNumber}`,
    },
    socialLinks: settings.socialLinks,
    whatsappCta: buildWhatsappCta(settings, locale),
  };
}
