import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { ApiError, ok, parseJson, validate, withApi } from "@/lib/server/api";
import { publicUser, requireRole } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { createInvite, sendInvite } from "@/lib/server/invites";
import { paginationParams, singleQueryParam } from "@/lib/server/query";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createSchema = z.object({
  name: z.string().trim().min(1, "Nama wajib diisi."),
  email: z.string().trim().email("Format email tidak valid."),
  role: z.enum(["admin", "editor"]),
});

export const GET = withApi(async (request: Request) => {
  await requireRole(request, ["admin"]);
  const url = new URL(request.url);
  const role = singleQueryParam(url.searchParams, "role");
  const status = singleQueryParam(url.searchParams, "status");
  if (role !== undefined && role !== "admin" && role !== "editor") {
    throw new ApiError(422, "VALIDATION_ERROR", "Role tidak valid.", [{ path: "role", message: "Gunakan admin atau editor." }]);
  }
  if (status !== undefined && status !== "active" && status !== "invited" && status !== "disabled") {
    throw new ApiError(422, "VALIDATION_ERROR", "Status tidak valid.", [{ path: "status", message: "Gunakan active, invited, atau disabled." }]);
  }
  const { page, limit, skip } = paginationParams(url.searchParams, { defaultPage: 1, defaultLimit: 20, maxLimit: 100 });

  const where: Prisma.UserWhereInput = {
    ...(role ? { role } : {}),
    ...(status ? { status } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip,
      take: limit,
    }),
    prisma.user.count({ where }),
  ]);

  return ok(items.map(publicUser), {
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
  const body = validate(createSchema, await parseJson(request));
  const email = body.email.toLowerCase();

  const invite = createInvite();
  const user = await prisma.user.create({
    data: {
      name: body.name,
      email,
      role: body.role,
      status: "invited",
      ...invite.data,
    },
  });
  const delivery = await sendInvite(user, invite.token);
  return ok(publicUser(user), { delivery }, 201);
});
