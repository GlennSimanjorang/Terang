import { z } from "zod";
import {
  ApiError,
  notFound,
  ok,
  parseJson,
  validate,
  withApi,
} from "@/lib/server/api";
import {
  invalidatePasswordResets, lockUsers, publicUser, requireActiveSession, requireRole, revokeAllSessions,
} from "@/lib/server/auth";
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
  const { user: actor, sessionId } = await requireRole(request, ["admin"]);
  const { id } = await context.params;
  const body = validate(schema, await parseJson(request));
  if (id === actor.id && (body.role !== undefined || body.status !== undefined)) {
    throw new ApiError(403, "CANNOT_MODIFY_SELF", "Anda tidak dapat mengubah role atau status akun sendiri.");
  }

  const updated = await prisma.$transaction(async (db) => {
    // The actor is a different active administrator for any removal. Holding
    // both rows keeps that administrator active until this transaction commits.
    await lockUsers(db, actor.id, id);

    const activeActor = await requireActiveSession(actor.id, sessionId, db);
    if (activeActor.user.role !== "admin") {
      throw new ApiError(403, "FORBIDDEN", "Peran Anda tidak punya izin untuk aksi ini.");
    }

    const target = await db.user.findUnique({ where: { id } });
    if (!target) notFound("Pengguna tidak ditemukan.");

    if (body.status === "active" && target.status !== "active" &&
      (target.status === "invited" || target.inviteTokenHash || !target.passwordHash)) {
      throw new ApiError(409, "CONFLICT", "Pengguna harus menerima undangan untuk mengaktifkan akun.");
    }

    const nextRole = body.role ?? target.role;
    const nextStatus = body.status ?? target.status;
    const losesAdmin = target.role === "admin" && target.status === "active" &&
      (nextRole !== "admin" || nextStatus !== "active");
    if (losesAdmin && await db.user.count({
      where: { role: "admin", status: "active", id: { not: target.id } },
    }) === 0) {
      throw new ApiError(409, "LAST_ADMIN", "Harus selalu ada minimal satu admin aktif.");
    }

    const user = await db.user.update({ where: { id }, data: body });
    if (nextRole !== target.role || nextStatus !== target.status) {
      await revokeAllSessions(db, id);
    }
    if (nextStatus === "disabled" && nextStatus !== target.status) {
      await invalidatePasswordResets(db, id);
    }
    return user;
  }, { isolationLevel: "ReadCommitted" });

  return ok(publicUser(updated));
});
