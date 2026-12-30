import { NextResponse } from "next/server";
import { fail, ok, withApi } from "@/lib/server/api";
import { authenticate, revokeSessionFamily, signAccessToken, signCmsSession, withUserLock } from "@/lib/server/auth";
import { cmsCookie, cmsCookieOptions, cmsSession } from "@/lib/server/cms-session";
import * as adminClients from "@/app/api/v1/admin/clients/route";
import * as adminClientsReorder from "@/app/api/v1/admin/clients/reorder/route";
import * as adminGallery from "@/app/api/v1/admin/gallery/route";
import * as adminGalleryReorder from "@/app/api/v1/admin/gallery/reorder/route";
import * as adminMedia from "@/app/api/v1/admin/media/route";
import * as adminPreviewToken from "@/app/api/v1/admin/preview-token/route";
import * as adminProjects from "@/app/api/v1/admin/projects/route";
import * as adminProjectsReorder from "@/app/api/v1/admin/projects/reorder/route";
import * as adminServices from "@/app/api/v1/admin/services/route";
import * as adminServicesReorder from "@/app/api/v1/admin/services/reorder/route";
import * as adminSettings from "@/app/api/v1/admin/settings/route";
import * as adminTestimonials from "@/app/api/v1/admin/testimonials/route";
import * as adminTestimonialsReorder from "@/app/api/v1/admin/testimonials/reorder/route";
import * as adminUsers from "@/app/api/v1/admin/users/route";
import * as authAcceptInvite from "@/app/api/v1/auth/accept-invite/route";
import * as authForgotPassword from "@/app/api/v1/auth/forgot-password/route";
import * as authLogin from "@/app/api/v1/auth/login/route";
import * as authLogoutAll from "@/app/api/v1/auth/logout-all/route";
import * as authMe from "@/app/api/v1/auth/me/route";
import * as authPassword from "@/app/api/v1/auth/password/route";
import * as authResetPassword from "@/app/api/v1/auth/reset-password/route";
import * as adminClientsId from "@/app/api/v1/admin/clients/[id]/route";
import * as adminContentLocale from "@/app/api/v1/admin/content/[locale]/route";
import * as adminContentLocaleDraft from "@/app/api/v1/admin/content/[locale]/draft/route";
import * as adminContentLocalePublish from "@/app/api/v1/admin/content/[locale]/publish/route";
import * as adminContentLocaleVersions from "@/app/api/v1/admin/content/[locale]/versions/route";
import * as adminContentLocaleVersionsVersionRestore from "@/app/api/v1/admin/content/[locale]/versions/[version]/restore/route";
import * as adminGalleryId from "@/app/api/v1/admin/gallery/[id]/route";
import * as adminMediaId from "@/app/api/v1/admin/media/[id]/route";
import * as adminProjectsId from "@/app/api/v1/admin/projects/[id]/route";
import * as adminServicesId from "@/app/api/v1/admin/services/[id]/route";
import * as adminTestimonialsId from "@/app/api/v1/admin/testimonials/[id]/route";
import * as adminUsersId from "@/app/api/v1/admin/users/[id]/route";
import * as adminUsersIdResendInvite from "@/app/api/v1/admin/users/[id]/resend-invite/route";
import * as adminUsersIdResetPassword from "@/app/api/v1/admin/users/[id]/reset-password/route";
import * as adminIssuers from "@/app/api/v1/admin/issuers/route";
import * as adminIssuersId from "@/app/api/v1/admin/issuers/[id]/route";
import * as adminIssuersIdSequence from "@/app/api/v1/admin/issuers/[id]/sequence/route";
import * as adminBankAccounts from "@/app/api/v1/admin/bank-accounts/route";
import * as adminBankAccountsId from "@/app/api/v1/admin/bank-accounts/[id]/route";
import * as adminCustomers from "@/app/api/v1/admin/customers/route";
import * as adminCustomersId from "@/app/api/v1/admin/customers/[id]/route";
import * as adminInvoices from "@/app/api/v1/admin/invoices/route";
import * as adminInvoiceArtwork from "@/app/api/v1/admin/invoices/artwork/route";
import * as adminInvoicePreview from "@/app/api/v1/admin/invoices/preview/route";
import * as adminNextNumber from "@/app/api/v1/admin/invoices/next-number/route";
import * as adminInvoicesId from "@/app/api/v1/admin/invoices/[id]/route";
import * as adminInvoicesIdIssue from "@/app/api/v1/admin/invoices/[id]/issue/route";
import * as adminInvoicesIdPay from "@/app/api/v1/admin/invoices/[id]/pay/route";
import * as adminInvoicesIdVoid from "@/app/api/v1/admin/invoices/[id]/void/route";
import * as adminInvoicesIdPdf from "@/app/api/v1/admin/invoices/[id]/pdf/route";
const routes: [RegExp, object][] = [
  [/^admin\/clients$/, adminClients],
  [/^admin\/clients\/reorder$/, adminClientsReorder],
  [/^admin\/gallery$/, adminGallery],
  [/^admin\/gallery\/reorder$/, adminGalleryReorder],
  [/^admin\/media$/, adminMedia],
  [/^admin\/preview-token$/, adminPreviewToken],
  [/^admin\/projects$/, adminProjects],
  [/^admin\/projects\/reorder$/, adminProjectsReorder],
  [/^admin\/services$/, adminServices],
  [/^admin\/services\/reorder$/, adminServicesReorder],
  [/^admin\/settings$/, adminSettings],
  [/^admin\/testimonials$/, adminTestimonials],
  [/^admin\/testimonials\/reorder$/, adminTestimonialsReorder],
  [/^admin\/users$/, adminUsers],
  [/^auth\/accept-invite$/, authAcceptInvite],
  [/^auth\/forgot-password$/, authForgotPassword],
  [/^auth\/login$/, authLogin],
  [/^auth\/logout-all$/, authLogoutAll],
  [/^auth\/me$/, authMe],
  [/^auth\/password$/, authPassword],
  [/^auth\/reset-password$/, authResetPassword],
  [/^admin\/clients\/([^/]+)$/, adminClientsId],
  [/^admin\/content\/([^/]+)$/, adminContentLocale],
  [/^admin\/content\/([^/]+)\/draft$/, adminContentLocaleDraft],
  [/^admin\/content\/([^/]+)\/publish$/, adminContentLocalePublish],
  [/^admin\/content\/([^/]+)\/versions$/, adminContentLocaleVersions],
  [/^admin\/content\/([^/]+)\/versions\/([^/]+)\/restore$/, adminContentLocaleVersionsVersionRestore],
  [/^admin\/gallery\/([^/]+)$/, adminGalleryId],
  [/^admin\/media\/([^/]+)$/, adminMediaId],
  [/^admin\/projects\/([^/]+)$/, adminProjectsId],
  [/^admin\/services\/([^/]+)$/, adminServicesId],
  [/^admin\/testimonials\/([^/]+)$/, adminTestimonialsId],
  [/^admin\/users\/([^/]+)$/, adminUsersId],
  [/^admin\/users\/([^/]+)\/resend-invite$/, adminUsersIdResendInvite],
  [/^admin\/users\/([^/]+)\/reset-password$/, adminUsersIdResetPassword],
  [/^admin\/issuers$/, adminIssuers],
  [/^admin\/issuers\/([^/]+)$/, adminIssuersId],
  [/^admin\/issuers\/([^/]+)\/sequence$/, adminIssuersIdSequence],
  [/^admin\/bank-accounts$/, adminBankAccounts],
  [/^admin\/bank-accounts\/([^/]+)$/, adminBankAccountsId],
  [/^admin\/customers$/, adminCustomers],
  [/^admin\/customers\/([^/]+)$/, adminCustomersId],
  [/^admin\/invoices$/, adminInvoices],
  [/^admin\/invoices\/artwork$/, adminInvoiceArtwork],
  [/^admin\/invoices\/preview$/, adminInvoicePreview],
  [/^admin\/invoices\/next-number$/, adminNextNumber],
  [/^admin\/invoices\/([^/]+)$/, adminInvoicesId],
  [/^admin\/invoices\/([^/]+)\/issue$/, adminInvoicesIdIssue],
  [/^admin\/invoices\/([^/]+)\/pay$/, adminInvoicesIdPay],
  [/^admin\/invoices\/([^/]+)\/void$/, adminInvoicesIdVoid],
  [/^admin\/invoices\/([^/]+)\/pdf$/, adminInvoicesIdPdf],
];

type Context = { params: Promise<{ path: string[] }> };
type Handler = (request: Request, context: { params: Promise<Record<string, string>> }) => Promise<NextResponse>;
const publicPaths = new Set(["auth/login", "auth/forgot-password", "auth/reset-password", "auth/accept-invite"]);

const handle = withApi<Context>(async (request, { params }) => {
  const { path } = await params;
  const url = new URL(request.url);
  const method = request.method;
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  const expectedOrigin = process.env.NODE_ENV === "production" && process.env.SITE_URL
    ? new URL(process.env.SITE_URL).origin
    : url.protocol + "//" + (request.headers.get("host") || url.host);
  const sameOrigin = origin ? origin === expectedOrigin : site === "same-origin" && request.headers.get("x-terang-cms") === "1";
  if (method !== "GET" && (!sameOrigin || site === "cross-site")) {
    return fail(403, "FORBIDDEN", "Permintaan harus berasal dari CMS.");
  }
  const preview = path.join("/") === "preview";
  const name = preview ? "admin/preview-token" : path.join("/");
  const session = publicPaths.has(name) ? null : await cmsSession();
  if (!publicPaths.has(name) && !session) return fail(401, "UNAUTHORIZED", "Silakan masuk kembali.");

  if (session && method === "POST" && name === "auth/logout") {
    await withUserLock(session.user.id, db => revokeSessionFamily(db, session.user.id, session.sessionId));
    const response = ok({ loggedOut: true });
    response.cookies.set(cmsCookie, "", { ...cmsCookieOptions, maxAge: 0 });
    return response;
  }

  for (const [pattern, module] of routes) {
    const match = pattern.exec(name);
    if (!match) continue;
    const handler = (module as Record<string, Handler | undefined>)[method];
    if (!handler) return fail(405, "METHOD_NOT_ALLOWED", "Metode tidak didukung.");

    const headers = new Headers(request.headers);
    headers.delete("authorization");
    headers.delete("cookie");
    if (session) headers.set("authorization", "Bearer " + await signAccessToken(session.user, session.sessionId));
    const routeParams: Record<string, string> = name.startsWith("admin/content/")
      ? { locale: match[1], version: match[2] }
      : { id: match[1] };
    const hasBody = method !== "GET" && method !== "HEAD" && request.body !== null;
    const forwarded = new Request(request.url, {
      method,
      headers,
      ...(hasBody ? { body: request.body, duplex: "half" } : {}),
    } as RequestInit);
    const previewInput = preview && method === "POST" ? forwarded.clone() : null;
    const response = await handler(forwarded, { params: Promise.resolve(routeParams) });
    response.headers.set("Cache-Control", "no-store");
    if (!response.ok) return response;
    if (name === "admin/preview-token") {
      if (!previewInput) return fail(404, "NOT_FOUND", "Data tidak ditemukan.");
      const { locale } = await previewInput.json();
      const { data } = await response.json();
      const result = ok({ expiresAt: data.expiresAt });
      result.headers.set("Cache-Control", "no-store");
      result.cookies.set("terang-cms-preview-" + locale, data.token, { ...cmsCookieOptions, maxAge: 900 });
      return result;
    }
    if (name === "auth/login") {
      const { data } = await response.json();
      const identity = await authenticate(new Request(url, { headers: { authorization: "Bearer " + data.accessToken } }));
      const result = ok(data.user);
      result.headers.set("Cache-Control", "no-store");
      result.cookies.set(cmsCookie, await signCmsSession(identity), { ...cmsCookieOptions, maxAge: 7 * 86400 });
      return result;
    }
    if (name === "auth/logout-all") response.cookies.set(cmsCookie, "", { ...cmsCookieOptions, maxAge: 0 });
    return response;
  }
  return fail(404, "NOT_FOUND", "Data tidak ditemukan.");
});

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
export const DELETE = handle;
