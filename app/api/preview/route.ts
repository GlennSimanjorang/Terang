import { NextResponse } from "next/server";
import { draftMode } from "next/headers";
import { isLocale } from "@/types/i18n";
import { verifyPreviewToken } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token");
  const locale = url.searchParams.get("locale") ?? "id";

  if (!token || !isLocale(locale)) {
    return NextResponse.json(
      { success: false, error: { code: "INVALID_PREVIEW_TOKEN", message: "Token atau locale tidak valid.", details: [] } },
      { status: 401 },
    );
  }

  const payload = await verifyPreviewToken(token, locale);
  if (!payload) {
    return NextResponse.json(
      { success: false, error: { code: "INVALID_PREVIEW_TOKEN", message: "Token preview tidak valid atau kedaluwarsa.", details: [] } },
      { status: 401 },
    );
  }

  const draft = await draftMode();
  draft.enable();

  const response = NextResponse.redirect(new URL(`/${locale}`, url.origin));
  response.cookies.set("terang_preview_token", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 15 * 60,
  });
  return response;
}
