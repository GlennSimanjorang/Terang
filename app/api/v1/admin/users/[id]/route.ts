import { z } from "zod";
import {
  ApiError,
  notFound,
  ok,
  parseJson,
  validate,
  withApi,
} from "@/lib/server/api";
import { publicUser, requireRole, revokeAllSessions } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

const schema = z
  .object({
    name: z.string().trim().min(1, "Nama wajib diisi.").optional(),
    role: z.enum(["admin", "editor"]).optional(),
    status: z.enum(["active", "disabled"]).optional(),
  })
  .refine((value) => value.name !== undefined || value.role !== undefined || value.status !== undefined, {
    message: "Kirim minimal satu field untuk diubah.",
  });

export const PATCH = withApi<Context>(async (request, context) => {
  const { user: actor } = await requireRole(request, ["admin"]);
  const { id } = await context.params;
  const body = validate(schema, await parseJson(request));
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) notFound("Pengguna tidak ditemukan.");

  if (target.id === actor.id && (body.role !== undefined || body.status !== undefined)) {
    throw new ApiError(403, "CANNOT_MODIFY_SELF", "Anda tidak dapat mengubah role atau status akun sendiri.");
  }

  const losesAdmin =
    target.role === "admin" &&
    target.status === "active" &&
    ((body.role !== undefined && body.role !== "admin") ||
      (body.status !== undefined && body.status !== "active"));

  if (losesAdmin) {
    const remainingAdmins = await prisma.user.count({
      where: { role: "admin", status: "active", id: { not: target.id } },
    });
    if (remainingAdmins === 0) {
      throw new ApiError(409, "LAST_ADMIN", "Harus selalu ada minimal satu admin aktif.");
    }
  }

  const roleOrStatusChanged =
    (body.role !== undefined && body.role !== target.role) ||
    (body.status !== undefined && body.status !== target.status);

  const updated = await prisma.user.update({
    where: { id },
    data: {
      ...(body.name === undefined ? {} : { name: body.name }),
      ...(body.role === undefined ? {} : { role: body.role }),
      ...(body.status === undefined ? {} : { status: body.status }),
    },
  });

  if (roleOrStatusChanged) {
    await revokeAllSessions(updated.id);
  }

  return ok(publicUser(updated));
});
