import type { User } from "@prisma/client";
import {
  INVITE_TOKEN_TTL_MS,
  createOpaqueToken,
  hashToken,
} from "@/lib/server/auth";
import { mailLink, reportMailFailure, sendMail } from "@/lib/server/mail";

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

export async function sendInvite(user: Pick<User, "email" | "name">, token: string, resend = false) {
  try {
    const link = mailLink("/cms/accept-invite", token);
    await sendMail({
      to: user.email,
      name: user.name,
      subject: resend ? "Undangan baru TERANG CMS" : "Undangan TERANG CMS",
      message: resend ? "Ini tautan undangan baru Anda ke TERANG CMS. Gunakan tautan ini untuk membuat kata sandi."
        : "Anda diundang ke TERANG CMS. Gunakan tautan ini untuk membuat kata sandi dan mengaktifkan akun.",
      action: "Aktifkan akun",
      link,
      note: resend ? "Tautan baru berlaku selama 72 jam. Tautan undangan sebelumnya sudah tidak berlaku." : "Tautan ini berlaku selama 72 jam.",
    });
    return { status: "accepted" as const };
  } catch (error) {
    return reportMailFailure("invitation", error);
  }
}
