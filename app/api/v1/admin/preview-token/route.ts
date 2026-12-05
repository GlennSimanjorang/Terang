import { z } from "zod";
import { ok, parseJson, validate, withApi } from "@/lib/server/api";
import { requireRole, signPreviewToken } from "@/lib/server/auth";

export const runtime = "nodejs";

const schema = z.object({
  locale: z.enum(["id", "en"]),
});

export const POST = withApi(async (request: Request) => {
  await requireRole(request, ["admin", "editor"]);
  const body = validate(schema, await parseJson(request));
  return ok(await signPreviewToken(body.locale));
});
