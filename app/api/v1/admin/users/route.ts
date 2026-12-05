import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { ok, parseJson, validate, withApi } from "@/lib/server/api";
import { hashPassword, publicUser, requireRole } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { sendInvite } from "@/lib/server/invites";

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
  const role = url.searchParams.get("role");
  const status = url.searchParams.get("status");
  const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") ?? "20") || 20));

  const where: Prisma.UserWhereInput = {
    ...(role === "admin" || role === "editor" ? { role } : {}),
    ...(status === "active" || status === "invited" || status === "disabled" ? { status } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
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

  const user = await prisma.user.create({
    data: {
      name: body.name,
      email,
      role: body.role,
      status: "invited",
      passwordHash: await hashPassword(crypto.randomUUID()),
    },
  });
  await sendInvite(user);
  const fresh = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });

  return ok(publicUser(fresh), {}, 201);
});
