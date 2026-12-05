import { NextResponse } from "next/server";
import { draftMode } from "next/headers";
import { isLocale } from "@/types/i18n";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const draft = await draftMode();
  draft.disable();

  const url = new URL(request.url);
  const localeParam = url.searchParams.get("locale") ?? "id";
  const locale = isLocale(localeParam) ? localeParam : "id";

  const response = NextResponse.redirect(new URL(`/${locale}`, url.origin));
  response.cookies.delete("terang_preview_token");
  return response;
}
