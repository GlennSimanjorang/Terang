import { ok, parseJson, validate, validationError, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { issuerCreateSchema, issuerData, issuerDto, issuerMediaReferences } from "@/lib/server/invoice-masters";
import { lockMediaReferences, mediaTransaction } from "@/lib/server/media-references";
import { singleQueryParam } from "@/lib/server/query";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withApi(async (request: Request) => {
  await requireRole(request, ["admin"]);
  const flag = singleQueryParam(new URL(request.url).searchParams, "includeArchived");
  if (flag !== undefined && flag !== "true" && flag !== "false") {
    validationError("includeArchived", "Gunakan true atau false.");
  }
  const rows = await prisma.issuer.findMany({
    where: flag === "true" ? {} : { isArchived: false },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  return ok(rows.map(issuerDto));
});

export const POST = withApi(async (request: Request) => {
  await requireRole(request, ["admin"]);
  const body = validate(issuerCreateSchema, await parseJson(request));
  const row = await mediaTransaction(async (db) => {
    await lockMediaReferences(db, issuerMediaReferences(body));
    return db.issuer.create({ data: { ...issuerData(body), name: body.name, docCode: body.docCode } });
  });
  return ok(issuerDto(row), {}, 201);
});
