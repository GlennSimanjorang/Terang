import { z } from "zod";
import { ApiError, notFound, ok, parseJson, validate, withApi } from "@/lib/server/api";
import {
  hashPassword, invalidatePasswordResets, lockUsers, requireActiveAdmin, requireRole, revokeAllSessions,
} from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { newPassword, requirePasswordDistinctFromEmail } from "@/lib/server/password-policy";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

const schema = z.object({ newPassword });

export const POST = withApi<Context>(async (request, context) => {
  const { user: actor, sessionId } = await requireRole(request, ["admin"]);
  const { id } = await context.params;
  if (id === actor.id) {
    throw new ApiError(403, "CANNOT_MODIFY_SELF", "Ubah kata sandi sendiri melalui pengaturan akun.");
  }
  const body = validate(schema, await parseJson(request));
  const passwordHash = await hashPassword(body.newPassword);

  await prisma.$transaction(async db => {
    await lockUsers(db, actor.id, id);
    await requireActiveAdmin(actor.id, sessionId, db);
    const target = await db.user.findUnique({ where: { id }, select: { email: true, status: true } });
    if (!target) notFound("Pengguna tidak ditemukan.");
    if (target.status === "invited") {
      throw new ApiError(409, "CONFLICT", "Akun undangan lama tidak dapat diubah melalui tindakan ini.");
    }
    requirePasswordDistinctFromEmail(body.newPassword, target.email, "newPassword");
    await db.user.update({ where: { id }, data: { passwordHash } });
    await invalidatePasswordResets(db, id);
    await revokeAllSessions(db, id);
  });
  return ok({ reset: true });
});
