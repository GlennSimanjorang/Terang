import type { Prisma } from "@prisma/client";
import { ok, parseJson, validate, validationError, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { customerCreateSchema, customerData, customerDto } from "@/lib/server/invoice-masters";
import { paginationParams, singleQueryParam } from "@/lib/server/query";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withApi(async (request: Request) => {
  await requireRole(request, ["admin"]);
  const params = new URL(request.url).searchParams;
  const flag = singleQueryParam(params, "includeArchived");
  if (flag !== undefined && flag !== "true" && flag !== "false") {
    validationError("includeArchived", "Gunakan true atau false.");
  }
  const search = singleQueryParam(params, "q")?.trim().replace(/[\\%_]/g, "\\$&");
  const { page, limit, skip } = paginationParams(params, { defaultPage: 1, defaultLimit: 20, maxLimit: 100 });

  const where: Prisma.CustomerWhereInput = {
    ...(flag === "true" ? {} : { isArchived: false }),
    ...(search ? { name: { contains: search, mode: "insensitive" } } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.customer.findMany({
      where,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip,
      take: limit,
    }),
    prisma.customer.count({ where }),
  ]);

  return ok(items.map(customerDto), {
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
});

export const POST = withApi(async (request: Request) => {
  await requireRole(request, ["admin"]);
  const body = validate(customerCreateSchema, await parseJson(request));
  const row = await prisma.customer.create({
    data: { ...customerData(body), name: body.name },
  });
  return ok(customerDto(row), {}, 201);
});
