import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { verifyRevalidateSignature } from "@/lib/server/revalidate";

export const runtime = "nodejs";

const schema = z.object({
  event: z.enum(["content.published", "collection.changed", "settings.changed"]),
  locales: z.array(z.enum(["id", "en"])).min(1),
  tags: z.array(z.string().min(1)).min(1),
  timestamp: z.string().datetime({ offset: true }),
});

function reject(code: string, message: string, status = 401) {
  return NextResponse.json(
    { success: false, error: { code, message, details: [] } },
    { status },
  );
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) {
    console.error("[revalidate] REVALIDATE_SECRET belum diatur.");
    return reject("INVALID_SIGNATURE", "Secret revalidate belum dikonfigurasi.");
  }

  if (!verifyRevalidateSignature(rawBody, request.headers.get("x-signature"), secret)) {
    return reject("INVALID_SIGNATURE", "Signature tidak valid.");
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawBody);
  } catch {
    return reject("INVALID_BODY", "Body bukan JSON yang valid.", 400);
  }

  const body = schema.safeParse(parsedBody);
  if (!body.success) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "INVALID_BODY",
          message: "Body tidak valid.",
          details: body.error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        },
      },
      { status: 400 },
    );
  }

  const timestamp = new Date(body.data.timestamp).getTime();
  const age = Date.now() - timestamp;
  if (!Number.isFinite(timestamp) || age > 5 * 60 * 1000 || age < -60 * 1000) {
    return reject("INVALID_TIMESTAMP", "Timestamp tidak valid atau lebih tua dari 5 menit.");
  }

  for (const tag of body.data.tags) {
    revalidateTag(tag, "max");
  }
  for (const locale of body.data.locales) {
    revalidatePath(`/${locale}`, "page");
  }

  return NextResponse.json({ revalidated: true, now: Date.now() });
}
