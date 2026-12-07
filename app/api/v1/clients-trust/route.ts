import { ok, parseLocale, withApi } from "@/lib/server/api";
import { readPreview } from "@/lib/server/auth";
import { buildClientsTrustSection } from "@/lib/server/content";
import { singleQueryParam } from "@/lib/server/query";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withApi(async (request: Request) => {
  const url = new URL(request.url);
  const locale = parseLocale(singleQueryParam(url.searchParams, "locale") ?? null);
  const preview = await readPreview(request, locale);
  const data = await buildClientsTrustSection(locale, Boolean(preview));
  return ok(data, { locale, preview: Boolean(preview) });
});
