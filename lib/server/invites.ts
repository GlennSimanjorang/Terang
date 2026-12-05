import type { User } from "@prisma/client";
import {
  INVITE_TOKEN_TTL_MS,
  createOpaqueToken,
  hashToken,
} from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { absoluteUrl, sendMail } from "@/lib/server/mail";

export async function sendInvite(user: User) {
  const token = createOpaqueToken();
  const expiresAt = new Date(Date.now() + INVITE_TOKEN_TTL_MS);

  await prisma.user.update({
    where: { id: user.id },
    data: {
      status: "invited",
      inviteTokenHash: hashToken(token),
      inviteExpiresAt: expiresAt,
    },
  });

  await sendMail({
    to: user.email,
    subject: "Undangan TERANG CMS",
    text: `Anda diundang ke TERANG CMS. Buka tautan berikut untuk membuat password (berlaku 72 jam):\n${absoluteUrl(
      `/accept-invite?token=${encodeURIComponent(token)}`,
    )}`,
  });

  return { expiresAt };
}
