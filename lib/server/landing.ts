import { cache } from "react";
import { cookies, draftMode } from "next/headers";
import { getDictionary } from "@/lib/i18n";
import { verifyPreviewToken } from "@/lib/server/auth";
import { cmsSession } from "@/lib/server/cms-session";
import { buildContent, type PublicPageContent } from "@/lib/server/content";
import type { Locale } from "@/types/i18n";

type ObjectData = Record<string, unknown>;

function merge<T extends object>(fallback: T, data: ObjectData): T {
  const output: ObjectData = Object.fromEntries(Object.entries(fallback));
  for (const [key, original] of Object.entries(fallback)) {
    const value = data[key];
    if (typeof original === "string" && typeof value === "string") output[key] = value;
    else if (Array.isArray(original) && Array.isArray(value)) {
      if (typeof original[0] === "object" && original[0] !== null) {
        output[key] = value.filter(item => item && typeof item === "object").map(item => merge(original[0], item));
      }
    } else if (original && typeof original === "object" && value && typeof value === "object" && !Array.isArray(value)) {
      output[key] = merge(original, value as ObjectData);
    }
  }
  return output as T;
}

export const landingContent = cache(async (locale: Locale, cmsPreview: boolean) => {
  const [jar, draft] = await Promise.all([cookies(), draftMode()]);
  const token = cmsPreview ? jar.get("terang-cms-preview-" + locale)?.value : draft.isEnabled ? jar.get("terang_preview_token")?.value : undefined;
  const authorized = token && (!cmsPreview || await cmsSession()) && await verifyPreviewToken(token, locale);
  if ((cmsPreview || draft.isEnabled) && !authorized) return { dictionary: getDictionary(locale), data: null, previewExpired: true };
  let data: PublicPageContent | null;
  try {
    data = await buildContent(locale, Boolean(authorized));
  } catch (error) {
    if (authorized) throw error;
    data = null;
  }
  const base = getDictionary(locale);
  if (!data) return { dictionary: base, data, previewExpired: false };
  const dictionary = merge(base, data);
  dictionary.services.items = data.services.items;
  dictionary.selectedProjects.items = data.selectedProjects.items;
  dictionary.navigation.items = dictionary.navigation.items.map((item, index) => ({
    ...item, id: /^[a-zA-Z][\w-]*$/.test(item.id) ? item.id : base.navigation.items[index]?.id ?? "about",
  }));
  return { dictionary, data, previewExpired: false };
});

export function safeImageUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  if (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) return value;
  try {
    if (["https:", "http:"].includes(new URL(value).protocol)) return value;
  } catch { /* Ignore invalid stored URLs. */ }
}
