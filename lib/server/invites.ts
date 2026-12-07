import type { User } from "@prisma/client";
import {
  INVITE_TOKEN_TTL_MS,
  createOpaqueToken,
  hashToken,
} from "@/lib/server/auth";
import { absoluteUrl, sendMail } from "@/lib/server/mail";

export function createInvite() {
  const token = createOpaqueToken();
  return {
    token,
    data: {
      inviteTokenHash: hashToken(token),
      inviteExpiresAt: new Date(Date.now() + INVITE_TOKEN_TTL_MS),
    },
  };
}

export async function sendInvite(user: Pick<User, "email">, token: string) {
  await sendMail({
    to: user.email,
    subject: "Undangan TERANG CMS",
    text: `Anda diundang ke TERANG CMS. Buka tautan berikut untuk membuat password (berlaku 72 jam):\n${absoluteUrl(
      `/accept-invite?token=${encodeURIComponent(token)}`,
    )}`,
  });
}
