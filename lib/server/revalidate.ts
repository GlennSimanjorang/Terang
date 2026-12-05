import { createHmac, timingSafeEqual } from "node:crypto";
import { siteUrl } from "@/lib/server/mail";

export type RevalidateEvent = "content.published" | "collection.changed" | "settings.changed";

type RevalidatePayload = {
  event: RevalidateEvent;
  locales: Array<"id" | "en">;
  tags: string[];
  timestamp: string;
};

export function signRevalidateBody(rawBody: string, secret: string) {
  return `sha256=${createHmac("sha256", secret).update(rawBody).digest("hex")}`;
}

export function verifyRevalidateSignature(rawBody: string, header: string | null, secret: string) {
  if (!header?.startsWith("sha256=")) return false;
  const expected = signRevalidateBody(rawBody, secret);
  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function payloadFor(event: RevalidateEvent, tags: string[], locales: Array<"id" | "en">): RevalidatePayload {
  return {
    event,
    locales,
    tags,
    timestamp: new Date().toISOString(),
  };
}

async function deliver(payload: RevalidatePayload) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) {
    console.warn("[revalidate] REVALIDATE_SECRET belum diatur; webhook dilewati.");
    return;
  }

  const rawBody = JSON.stringify(payload);
  const delays = [0, 1000, 5000, 30000];

  for (let attempt = 0; attempt < delays.length; attempt += 1) {
    if (delays[attempt] > 0) {
      await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
    }
    try {
      const response = await fetch(`${siteUrl()}/api/revalidate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Signature": signRevalidateBody(rawBody, secret),
        },
        body: rawBody,
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) return;
      console.warn(
        `[revalidate] percobaan ${attempt + 1} gagal dengan status ${response.status}.`,
      );
    } catch (error) {
      console.warn(`[revalidate] percobaan ${attempt + 1} gagal.`, error);
    }
  }

  console.error(`[revalidate] webhook ${payload.event} tetap gagal setelah 3 kali ulang.`);
}

export function triggerRevalidate(
  event: RevalidateEvent,
  tags: string[],
  locales: Array<"id" | "en"> = ["id", "en"],
) {
  const payload = payloadFor(event, tags, locales);
  void deliver(payload).catch((error) => {
    console.error("[revalidate] unexpected error", error);
  });
}
