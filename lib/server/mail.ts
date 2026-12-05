export function siteUrl() {
  return (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

export function absoluteUrl(path: string) {
  return `${siteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

export async function sendMail(input: { to: string; subject: string; text: string }) {
  const webhookUrl = process.env.MAIL_WEBHOOK_URL;

  if (!webhookUrl) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("MAIL_WEBHOOK_URL wajib diatur di production. Email tidak dikirim.");
    }

    // Development fallback only. Never print token-bearing emails in production.
    console.info(`[mail:dev] to=${input.to} subject="${input.subject}"\n${input.text}`);
    return;
  }

  let response: Response;
  try {
    response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new Error("Pengiriman email gagal. Periksa konfigurasi MAIL_WEBHOOK_URL.");
  }

  if (!response.ok) {
    throw new Error(`Pengiriman email gagal dengan status ${response.status}.`);
  }
}
