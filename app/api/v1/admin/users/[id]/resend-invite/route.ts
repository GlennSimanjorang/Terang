import { ApiError, notFound, ok, withApi } from "@/lib/server/api";
import { publicUser, requireRole } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { createInvite, sendInvite } from "@/lib/server/invites";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export const POST = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin"]);
  const { id } = await context.params;
  const invite = createInvite();
  const [user] = await prisma.user.updateManyAndReturn({
    where: { id, status: "invited" },
    data: invite.data,
  });
  if (!user) {
    if (!await prisma.user.findUnique({ where: { id }, select: { id: true } })) {
      notFound("Pengguna tidak ditemukan.");
    }
    throw new ApiError(409, "CONFLICT", "Undangan hanya dapat dikirim ulang untuk akun berstatus invited.");
  }

  const delivery = await sendInvite(user, invite.token, true);

  return ok({
    user: publicUser(user),
    inviteExpiresAt: invite.data.inviteExpiresAt.toISOString(),
  }, { delivery });
});
