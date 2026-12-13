import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { ApiError, ok, parseJson, validate, withApi } from "@/lib/server/api";
import { hashPassword, publicUser, requireActiveAdmin, requireRole, withUserLock } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { newPassword, requirePasswordDistinctFromEmail } from "@/lib/server/password-policy";
import { paginationParams, singleQueryParam } from "@/lib/server/query";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createSchema = z.object({
  name: z.string().trim().min(1, "Nama wajib diisi."),
  email: z.string().trim().email("Format email tidak valid."),
  role: z.enum(["admin", "editor"]),
  password: newPassword,
});

export const GET = withApi(async (request: Request) => {
  await requireRole(request, ["admin"]);
  const url = new URL(request.url);
  const role = singleQueryParam(url.searchParams, "role");
  const status = singleQueryParam(url.searchParams, "status");
  const search = singleQueryParam(url.searchParams, "q")?.trim().replace(/[\\%_]/g, "\\$&");
  const includeSummary = singleQueryParam(url.searchParams, "summary") === "1";
  if (role !== undefined && role !== "admin" && role !== "editor") {
    throw new ApiError(422, "VALIDATION_ERROR", "Role tidak valid.", [{ path: "role", message: "Gunakan admin atau editor." }]);
  }
  if (status !== undefined && status !== "active" && status !== "invited" && status !== "disabled" && status !== "inactive") {
    throw new ApiError(422, "VALIDATION_ERROR", "Status tidak valid.", [{ path: "status", message: "Gunakan active, invited, disabled, atau inactive." }]);
  }
  const { page, limit, skip } = paginationParams(url.searchParams, { defaultPage: 1, defaultLimit: 20, maxLimit: 100 });

  const where: Prisma.UserWhereInput = {
    ...(role ? { role } : {}),
    ...(status ? { status: status === "inactive" ? { in: ["disabled", "invited"] } : status } : {}),
    ...(search ? { OR: [
      { name: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
    ] } : {}),
  };

  const [items, total, grouped] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip,
      take: limit,
    }),
    prisma.user.count({ where }),
    includeSummary ? prisma.user.groupBy({ by: ["status"], _count: { _all: true } }) : undefined,
  ]);
  const active = grouped?.find(entry => entry.status === "active")?._count._all ?? 0;
  const totalUsers = grouped?.reduce((sum, entry) => sum + entry._count._all, 0) ?? 0;

  return ok(items.map(publicUser), {
    ...(grouped ? { summary: { total: totalUsers, active, inactive: totalUsers - active } } : {}),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
});

export const POST = withApi(async (request: Request) => {
  const { user: actor, sessionId } = await requireRole(request, ["admin"]);
  const body = validate(createSchema, await parseJson(request));
  const email = body.email.toLowerCase();

  requirePasswordDistinctFromEmail(body.password, email, "password");
  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
    throw new ApiError(409, "EMAIL_EXISTS", "Email sudah terdaftar.");
  }
  const passwordHash = await hashPassword(body.password);
  const user = await withUserLock(actor.id, async db => {
    await requireActiveAdmin(actor.id, sessionId, db);
    return db.user.create({
      data: { name: body.name, email, role: body.role, status: "active", passwordHash },
    });
  });
  return ok(publicUser(user), {}, 201);
});
