import { ApiError, notFound, ok, withApi } from "@/lib/server/api";
import { publicUser, requireRole } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { sendInvite } from "@/lib/server/invites";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export const POST = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin"]);
  const { id } = await context.params;
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) notFound("Pengguna tidak ditemukan.");
  if (user.status !== "invited") {
    throw new ApiError(409, "CONFLICT", "Undangan hanya dapat dikirim ulang untuk akun berstatus invited.");
  }

  const { expiresAt } = await sendInvite(user);
  const fresh = await prisma.user.findUniqueOrThrow({ where: { id } });

  return ok({
    user: publicUser(fresh),
    inviteExpiresAt: expiresAt.toISOString(),
  });
});
