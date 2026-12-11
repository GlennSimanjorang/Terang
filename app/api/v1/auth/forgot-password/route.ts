import { z } from "zod";
import { ok, parseJson, validate, withApi } from "@/lib/server/api";
import { createOpaqueToken, hashToken, RESET_TOKEN_TTL_MS, withUserLock } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { mailLink, reportMailFailure, sendMail } from "@/lib/server/mail";

export const runtime = "nodejs";

const schema = z.object({
  email: z.string().trim().email("Format email tidak valid."),
});

export const POST = withApi(async (request: Request) => {
  const body = validate(schema, await parseJson(request));
  const email = body.email.toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });

  if (user && user.status === "active") {
    const token = await withUserLock(user.id, async (db) => {
      const current = await db.user.findUnique({ where: { id: user.id }, select: { status: true } });
      if (current?.status !== "active") return null;

      const now = Date.now();
      const recentRequests = await db.passwordResetToken.count({
        where: { userId: user.id, createdAt: { gte: new Date(now - RESET_TOKEN_TTL_MS) } },
      });
      if (recentRequests >= 3) return null;

      const token = createOpaqueToken();
      await db.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(token),
          expiresAt: new Date(now + RESET_TOKEN_TTL_MS),
        },
      });
      return token;
    });

    if (token) {
      try {
        await sendMail({
          to: user.email,
          name: user.name,
          subject: "Reset password TERANG CMS",
          message: "Gunakan tautan ini untuk mengatur ulang kata sandi TERANG CMS Anda.",
          action: "Atur ulang kata sandi",
          link: mailLink("/cms/reset-password", token),
          note: "Tautan ini berlaku selama 1 jam dan hanya dapat digunakan sekali. Abaikan email ini jika Anda tidak meminta pengaturan ulang kata sandi.",
        });
      } catch (error) {
        // Endpoint tetap 202 agar keberadaan email tidak bisa ditebak.
        reportMailFailure("password-reset", error);
      }
    }
  }

  return ok({ accepted: true }, {}, 202);
});
