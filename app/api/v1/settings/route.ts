import { ok, parseLocale, withApi } from "@/lib/server/api";
import { buildPublicSettingsSection } from "@/lib/server/content";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withApi(async (request: Request) => {
  const url = new URL(request.url);
  const locale = parseLocale(url.searchParams.get("locale"));
  const data = await buildPublicSettingsSection(locale);
  return ok(data, { locale });
});
