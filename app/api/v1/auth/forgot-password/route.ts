import { z } from "zod";
import { ok, parseJson, validate, withApi } from "@/lib/server/api";
import { createOpaqueToken, hashToken, RESET_TOKEN_TTL_MS } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { absoluteUrl, sendMail } from "@/lib/server/mail";

export const runtime = "nodejs";

const schema = z.object({
  email: z.string().trim().email("Format email tidak valid."),
});

export const POST = withApi(async (request: Request) => {
  const body = validate(schema, await parseJson(request));
  const email = body.email.toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });

  if (user && user.status === "active") {
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const recentRequests = await prisma.passwordResetToken.count({
      where: { userId: user.id, createdAt: { gte: oneHourAgo } },
    });

    if (recentRequests < 3) {
      const token = createOpaqueToken();
      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(token),
          expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
        },
      });
      try {
        await sendMail({
          to: user.email,
          subject: "Reset password TERANG CMS",
          text: `Buka tautan berikut untuk mengatur ulang password (berlaku 1 jam):\n${absoluteUrl(
            `/reset-password?token=${encodeURIComponent(token)}`,
          )}`,
        });
      } catch (error) {
        // Endpoint tetap 202 agar keberadaan email tidak bisa ditebak.
        console.error(
          "[forgot-password] email reset gagal dikirim",
          error instanceof Error ? error.message : "unknown error",
        );
      }
    }
  }

  return ok({ accepted: true }, {}, 202);
});
