import "server-only";
import { Resend, type ErrorResponse } from "resend";

export function siteUrl() {
  return (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

export type MailFailure = "resend_config" | "sender_config" | "site_url_config" | "connection"
  | "authentication" | "sender_unverified" | "testing_recipient" | "rate_limit" | "quota" | "unavailable" | "rejected";

class MailError extends Error {
  constructor(readonly reason: MailFailure) {
    super(reason);
  }
}

export function mailLink(path: string, token: string) {
  const site = URL.parse(process.env.SITE_URL ?? "");
  if (!site || !["http:", "https:"].includes(site.protocol) || site.username || site.password) {
    throw new MailError("site_url_config");
  }
  const local = /^(?:localhost|127\..*|0\.0\.0\.0|\[::1\])$/.test(site.hostname);
  if (site.pathname !== "/" || site.search || site.hash ||
      (process.env.NODE_ENV === "production" && (site.protocol !== "https:" || local))) {
    throw new MailError("site_url_config");
  }
  const link = new URL(path, site);
  link.searchParams.set("token", token);
  return link.href;
}

export function reportMailFailure(flow: "invitation" | "password-reset", error: unknown) {
  const reason = error instanceof MailError ? error.reason : "connection";
  console.warn("[mail] submission failed", { flow, reason });
  return { status: "failed" as const, reason };
}

function providerFailure({ name, message, statusCode }: ErrorResponse): MailFailure {
  if (name === "daily_quota_exceeded" || name === "monthly_quota_exceeded") return "quota";
  if (name === "rate_limit_exceeded" || statusCode === 429) return "rate_limit";
  // Resend assigns both sender and test-recipient restrictions the same validation code.
  if (statusCode === 403 && typeof message === "string") {
    if (/only send testing emails/i.test(message)) return "testing_recipient";
    if (/domain.*not verified/i.test(message)) return "sender_unverified";
  }
  if (["invalid_api_key", "missing_api_key", "restricted_api_key", "suspended_api_key", "invalid_permission"].includes(name) ||
      statusCode === 401 || (statusCode === 400 && /api key is invalid/i.test(message))) return "authentication";
  if (name === "invalid_from_address") return "sender_config";
  if (statusCode === null) return "connection";
  if (statusCode >= 500) return "unavailable";
  return "rejected";
}

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

export async function sendMail({ to, subject, name, message, action, link, note }: {
  to: string; subject: string; name?: string; message: string; action: string; link: string; note: string;
}) {
  const key = process.env.RESEND_API_KEY?.trim();
  // The SDK's debug output includes raw provider errors, which may contain addresses.
  if (!key || process.env.RESEND_DEBUG === "true") throw new MailError("resend_config");
  if (!/^re_\S+$/.test(key)) throw new MailError("authentication");
  const from = process.env.MAIL_FROM?.trim();
  if (!from || /[\r\n]/.test(from) || !/^(?:[^<>]+<)?[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+>?$/.test(from) ||
      from.includes("<") !== from.endsWith(">")) throw new MailError("sender_config");
  const greeting = name?.trim() ? `Halo ${name.trim()},` : "Halo,";
  const text = [greeting, message, link, note, "TERANG CMS"].join("\n\n");
  const html = `<!doctype html><html lang="id"><body style="margin:0;padding:24px;font:16px/1.5 Arial,sans-serif;color:#222">
    <div style="max-width:520px;margin:auto"><p><strong>TERANG CMS</strong></p><p>${escapeHtml(greeting)}</p>
    <p>${escapeHtml(message)}</p><p><a href="${escapeHtml(link)}" style="display:inline-block;background:#222;color:#fff;padding:10px 16px;border-radius:4px">${escapeHtml(action)}</a></p>
    <p>${escapeHtml(note)}</p></div></body></html>`;

  let result: Awaited<ReturnType<Resend["emails"]["send"]>>;
  try {
    const options = process.env.NODE_ENV === "production" ? { baseUrl: "https://api.resend.com" } : undefined;
    result = await new Resend(key, options).emails.send({ from, to, subject, text, html }, { signal: AbortSignal.timeout(10000) });
  } catch {
    throw new MailError("connection");
  }

  if (result.error) throw new MailError(providerFailure(result.error));
  if (typeof result.data?.id !== "string" || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(result.data.id)) {
    throw new MailError("rejected");
  }
}
