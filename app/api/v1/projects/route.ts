import { ok, parseLocale, validationError, withApi } from "@/lib/server/api";
import { readPreview } from "@/lib/server/auth";
import { buildProjectsSection } from "@/lib/server/content";
import { singleQueryParam } from "@/lib/server/query";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withApi(async (request: Request) => {
  const url = new URL(request.url);
  const locale = parseLocale(singleQueryParam(url.searchParams, "locale") ?? null);
  const featuredParam = singleQueryParam(url.searchParams, "featured");
  if (featuredParam != null && featuredParam !== "true" && featuredParam !== "false") {
    validationError("featured", "Gunakan true atau false.");
  }
  const featured = featuredParam === "true" ? true : featuredParam === "false" ? false : undefined;
  const preview = await readPreview(request, locale);
  const data = await buildProjectsSection(locale, Boolean(preview), featured);
  return ok(data, { locale, preview: Boolean(preview) });
});
