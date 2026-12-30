"use client";
import { createContext, useContext, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import type { ComponentPropsWithoutRef, ReactNode, RefObject } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { Icon, moduleIcons } from "./icons";

export type Locale = "id" | "en";
export type User = { id: string; name: string; email: string; role: "admin" | "editor"; status: string };
type Translator = (...labels: readonly [string, string]) => string;
const Language = createContext<{ locale: Locale; set: (locale: Locale) => void; t: Translator }>({ locale: "id", set: () => {}, t: id => id });

export function CmsLanguage({ initial, children }: { initial: Locale; children: ReactNode }) {
  const [locale, setLocale] = useState(initial);
  function set(next: Locale) {
    setLocale(next);
    document.documentElement.lang = next;
    document.cookie = "terang-ui=" + next + "; Path=/; Max-Age=31536000; SameSite=Lax";
  }
  return <Language.Provider value={{ locale, set, t: (id, en) => locale === "id" ? id : en }}><div className="cms"><ToastProvider>{children}</ToastProvider></div></Language.Provider>;
}

export const useLanguage = () => useContext(Language);

export function useHydrated() {
  return useSyncExternalStore(subscribeToMount, () => true, () => false);
}

export function InterfaceLanguage() {
  const { locale, set, t } = useLanguage();
  const hydrated = useHydrated();
  return <div className="cms-interface-language" role="group" aria-label={t("Bahasa antarmuka", "Interface language")}>
    <button type="button" disabled={!hydrated} lang="id" aria-pressed={locale === "id"} onClick={() => set("id")}>ID</button>
    <span aria-hidden="true">/</span>
    <button type="button" disabled={!hydrated} lang="en" aria-pressed={locale === "en"} onClick={() => set("en")}>EN</button>
  </div>;
}

export async function endSession(all = false) {
  await api("auth/" + (all ? "logout-all" : "logout"), "POST");
}

export async function signOut(all = false) {
  await endSession(all);
  window.location.replace("/cms/login");
}

export function LanguageTabs({ value, onChange, disabled }: { value: Locale; onChange: (value: Locale) => void; disabled?: boolean }) {
  const { t } = useLanguage();
  return <div className="cms-tabs" role="group" aria-label={t("Bahasa konten", "Content language")}>{(["id", "en"] as const).map(locale => <button key={locale} type="button" disabled={disabled} aria-pressed={locale === value} onClick={() => onChange(locale)}>{locale.toUpperCase()}</button>)}</div>;
}

export const labels = {
  overview: ["Ringkasan", "Overview"], content: ["Konten halaman", "Page Content"], services: ["Layanan", "Services"],
  projects: ["Proyek Pilihan", "Selected Projects"], gallery: ["Galeri proyek", "Project Gallery"], clients: ["Klien & Kepercayaan", "Clients & Trust"],
  testimonials: ["Testimoni", "Testimonials"], media: ["Pustaka media", "Media Library"], seo: ["SEO", "SEO"],
  invoices: ["Invoice", "Invoices"],
  settings: ["Pengaturan situs", "Website Settings"], users: ["Pengguna", "User Management"], account: ["Akun saya", "My Account"],
} as const;

export const publicationLabels = {
  published: ["Terbit", "Published"],
  draft: ["Draf", "Draft"],
  publish: ["Terbitkan", "Publish"],
  publishing: ["Menerbitkan...", "Publishing..."],
  success: ["Berhasil diterbitkan", "Published successfully"],
} as const;

export const pageDescriptions = {
  overview: ["Kelola konten dan publikasi website TERANG.", "Manage content and publication for the TERANG website."],
  content: ["Kelola setiap bagian dari website TERANG.", "Manage each section of the TERANG website."],
  services: ["Kelola konten layanan yang ditampilkan pada website TERANG.", "Manage the service content displayed on the TERANG website."],
  projects: ["Kelola proyek pilihan yang ditampilkan pada website TERANG.", "Manage selected projects displayed on the TERANG website."],
  gallery: ["Kelola koleksi visual yang ditampilkan pada website TERANG.", "Manage the visual collection displayed on the TERANG website."],
  clients: ["Kelola logo klien dan mitra yang ditampilkan pada website TERANG.", "Manage client and partner logos displayed on the TERANG website."],
  media: ["Kelola seluruh aset visual website TERANG.", "Manage all visual assets for the TERANG website."],
  seo: ["Kelola visibilitas website TERANG di mesin pencari dan media sosial.", "Manage TERANG’s visibility in search engines and on social media."],
  invoices: ["Kelola invoice template TERANG dan PARATAXIS.", "Manage TERANG and PARATAXIS template invoices."],
  settings: ["Kelola informasi kontak dan tautan media sosial website TERANG.", "Manage contact information and social media links for the TERANG website."],
  users: ["Kelola akun dan akses anggota tim TERANG.", "Manage accounts and access for the TERANG team."],
  account: ["Kelola informasi profil dan keamanan akun Anda.", "Manage your profile information and account security."],
} as const;
export type Module = keyof typeof labels;

export class CmsError extends Error {
  constructor(public status: number, public code: string, message: string, public details: { path?: string; message: string; currentVersion?: number }[] = [], public retryAfter?: string | null) { super(message); }
}

export type Envelope<T> = { data: T; meta?: {
  pagination?: { page: number; totalPages: number; total: number };
  summary?: { total: number; active: number; inactive: number; unpaidTotal?: number; overdueTotal?: number };
} };

export async function responseData<T>(body: string, status: number, retryAfter?: string | null): Promise<Envelope<T>> {
  const payload = JSON.parse(body || "{}");
  if (!payload.success) throw new CmsError(status, payload.error?.code ?? "INTERNAL_ERROR", payload.error?.message ?? "", payload.error?.details, retryAfter);
  return payload;
}

export async function api<T>(path: string, method = "GET", input?: unknown, signal?: AbortSignal): Promise<Envelope<T>> {
  const protectedMutation = method !== "GET" && (!path.startsWith("auth/") || path === "auth/password" || path.startsWith("auth/logout"));
  const response = await fetch("/api/cms/" + path, {
    method, signal: signal ?? (protectedMutation ? AbortSignal.timeout(60_000) : undefined), cache: "no-store",
    headers: input === undefined ? { "X-Terang-CMS": "1" } : { "Content-Type": "application/json", "X-Terang-CMS": "1" },
    body: input === undefined ? undefined : JSON.stringify(input),
  });
  return responseData<T>(await response.text(), response.status, response.headers.get("Retry-After"));
}

const errorLabels: Record<string, [string, string]> = {
  PDF_MISSING: [
    "File PDF invoice tidak ditemukan. Data invoice tetap tersimpan. PDF perlu dipulihkan dari cadangan.",
    "The invoice PDF is missing. The invoice data is still saved. The PDF must be restored from backup.",
  ],
  PDF_CORRUPT: [
    "File PDF invoice rusak. Data invoice tetap tersimpan. PDF perlu dipulihkan dari cadangan.",
    "The invoice PDF is corrupt. The invoice data is still saved. The PDF must be restored from backup.",
  ],
  PDF_LEGACY: ["PDF belum tersimpan. Buka detail invoice untuk membuatnya.", "No PDF is stored yet. Open invoice details to generate it."],
  PDF_ALREADY_STORED: ["PDF sudah tersimpan. Muat ulang invoice untuk mengunduhnya.", "A PDF is already stored. Reload the invoice to download it."],
  PDF_GENERATION_FAILED: ["Pembuatan PDF belum dapat dikonfirmasi. Muat ulang invoice sebelum mencoba lagi.", "PDF generation could not be confirmed. Reload the invoice before trying again."],
  INVOICE_CREATE_UNCERTAIN: [
    "Invoice mungkin sudah tersimpan. Coba kirim ulang tanpa mengubah isian di formulir ini agar ID pengiriman tetap sama. Periksa riwayat invoice sebelum memuat ulang halaman, membuka kembali formulir, atau membuat invoice lain.",
    "The invoice may already have been saved. Retry without changing this form to reuse the same submission ID. Check invoice history before refreshing, reopening the form, or creating another invoice.",
  ],
  UNAUTHORIZED: ["Sesi berakhir. Silakan masuk kembali.", "Your session ended. Sign in again."],
  FORBIDDEN: ["Anda tidak memiliki akses untuk tindakan ini.", "You don’t have permission for this action."],
  INVALID_CREDENTIALS: ["Email atau kata sandi salah.", "The email or password is incorrect."],
  ACCOUNT_DISABLED: ["Akun dinonaktifkan.", "This account is disabled."],
  CANNOT_MODIFY_SELF: ["Tindakan ini tidak tersedia untuk akun sendiri.", "This action is unavailable for your own account."],
  INVALID_TOKEN: ["Tautan tidak berlaku atau sudah kedaluwarsa.", "This link is invalid or has expired."],
  VERSION_CONFLICT: ["Draf telah berubah. Muat versi terbaru sebelum melanjutkan.", "The draft changed. Load the latest version before continuing."],
  STALE_INVOICE: ["Invoice sudah berubah. Salin perubahan Anda sebelum memuat ulang.", "Invoice changed. Copy your edits before reloading."],
  SUBMISSION_CONFLICT: ["Pengiriman sudah diproses. Periksa daftar invoice.", "Submission already processed. Check the invoice list."],
  SUBMISSION_DELETED: ["Invoice sudah dihapus.", "Invoice has been deleted."],
  NOTHING_TO_PUBLISH: ["Tidak ada perubahan untuk diterbitkan.", "There are no changes to publish."],
  INCOMPLETE_CONTENT: ["Lengkapi konten sebelum menerbitkan.", "Complete the required content before publishing."],
  VALIDATION_ERROR: ["Periksa isian yang ditandai.", "Review the highlighted values."],
  MEDIA_IN_USE: ["Gambar masih digunakan.", "This image is still in use."],
  NOT_FOUND: ["Data tidak ditemukan.", "This item could not be found."],
  EMAIL_EXISTS: ["Email sudah digunakan.", "This email is already in use."],
  SLUG_EXISTS: ["Slug sudah digunakan.", "This slug is already in use."],
  LAST_ADMIN: ["Satu admin aktif harus tetap tersedia.", "At least one administrator must remain active."],
  TOO_MANY_ATTEMPTS: ["Terlalu banyak percobaan. Coba lagi dalam beberapa saat.", "Too many attempts. Try again shortly."],
};

export function Feedback({ error, success }: { error?: unknown; success?: string }) {
  const { t, locale } = useLanguage();
  if (!error && !success) return null;
  const typed = error instanceof CmsError ? error : null;
  const label = typed && errorLabels[typed.code];
  const details = typed && ["VALIDATION_ERROR", "VERSION_CONFLICT", "INCOMPLETE_CONTENT", "MEDIA_IN_USE"].includes(typed.code) ? typed.details ?? [] : [];
  const timedOut = error instanceof DOMException && error.name === "TimeoutError";
  return error ? <div className="cms-alert" role="alert">
    {label ? t(...label) : timedOut
      ? t("Hasil tindakan belum dapat dikonfirmasi. Periksa data terbaru sebelum mencoba lagi.", "The result could not be confirmed. Check the latest data before trying again.")
      : t("Terjadi kesalahan. Coba lagi.", "Something went wrong. Try again.")}
    {typed?.retryAfter && <span> ({typed.retryAfter}s)</span>}
    {details.length > 0 && <ul>{details.map((detail, i) => <li key={i}>{detail.path || (locale === "id" ? detail.message : t("Isian", "Value"))}{detail.currentVersion && " · v" + detail.currentVersion}{locale === "id" && detail.path && " — " + detail.message}</li>)}</ul>}
    {typed?.status === 401 && typed.code === "UNAUTHORIZED" && <p><Link href="/cms/login">{t("Masuk kembali", "Sign in again")}</Link></p>}
  </div> : <p className="cms-success" role="status">{success}</p>;
}

export function Panel({ children }: { children: ReactNode }) { return <section className="cms-panel">{children}</section>; }
export function Empty({ children }: { children?: ReactNode }) { const { t } = useLanguage(); return <p className="cms-empty">{children || t("Belum ada data.", "No items to display.")}</p>; }

export function PendingButton({ pending = false, pendingLabel, spinnerOnly = false, disabled, children, ...props }: ComponentPropsWithoutRef<"button"> & {
  pending?: boolean; pendingLabel: string; spinnerOnly?: boolean;
}) {
  return <button {...props} title={pending && !spinnerOnly ? pendingLabel : props.title} disabled={disabled || pending}
    aria-label={pending && spinnerOnly ? pendingLabel : props["aria-label"]} aria-busy={pending || undefined} data-pending={pending || undefined}>
    {pending ? <><span className="cms-pending-idle" aria-hidden="true">{children}</span>
      <span className="cms-pending-content"><span className="cms-spinner" aria-hidden="true" />{!spinnerOnly && <span>{pendingLabel}</span>}</span></> : children}
  </button>;
}

const toastDurations = { success: 4000, error: 8000, warning: 6000, info: 4000 };
type ToastTone = keyof typeof toastDurations;
type Notice = { title: string; tone: ToastTone; description?: string; target?: HTMLDialogElement; id: number };
type Notify = (title: string, tone?: ToastTone, description?: string, inDialog?: boolean) => void;
const ToastContext = createContext<Notify>(() => {});
export const useToast = () => useContext(ToastContext);

function ToastProvider({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<Notice>();
  const sequence = useRef(0);
  function notify(title: string, tone: ToastTone = "success", description?: string, inDialog = false) {
    const target = inDialog ? Array.from(document.querySelectorAll<HTMLDialogElement>(".cms dialog[open]")).at(-1) : undefined;
    setNotice({ title, tone, description, target, id: ++sequence.current });
  }
  return <ToastContext.Provider value={notify}>{children}
    {notice && <Toast key={notice.id} notice={notice} dismiss={() => setNotice(current => current?.id === notice.id ? undefined : current)} />}
  </ToastContext.Provider>;
}

const toastIcons: Record<ToastTone, string> = {
  success: "m5 12 4 4L19 6",
  error: "M12 8v5m0 3h.01M3 19h18L12 4z",
  warning: "M12 8v5m0 3h.01M3 19h18L12 4z",
  info: "M12 11v6m0-10h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18",
};

function Toast({ notice, dismiss }: { notice: Notice; dismiss: () => void }) {
  const { t } = useLanguage();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const remaining = useRef(toastDurations[notice.tone]);
  const close = useRef(dismiss);
  const previousFocus = useRef<HTMLElement>(null);
  useEffect(() => { close.current = dismiss; }, [dismiss]);
  useEffect(() => {
    if (hovered || focused) return;
    const start = performance.now();
    const timeout = window.setTimeout(() => close.current(), remaining.current);
    return () => { window.clearTimeout(timeout); remaining.current -= performance.now() - start; };
  }, [hovered, focused]);
  const toast = <div className="cms-asset-toast" data-tone={notice.tone} onPointerEnter={() => setHovered(true)}
    onPointerLeave={() => setHovered(false)} onFocus={event => {
      if (event.relatedTarget instanceof HTMLElement && !event.currentTarget.contains(event.relatedTarget)) previousFocus.current = event.relatedTarget;
      setFocused(true);
    }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
    <Icon path={toastIcons[notice.tone]} size={18} />
    <div role={notice.tone === "error" ? "alert" : "status"}><strong>{notice.title}</strong>
      {notice.description && <p>{notice.description}</p>}</div>
    <button type="button" aria-label={t("Tutup notifikasi", "Dismiss notification")} onClick={() => {
      dismiss();
      if (previousFocus.current?.isConnected) previousFocus.current.focus({ preventScroll: true });
    }}>×</button>
  </div>;
  return notice.target ? createPortal(toast, notice.target) : toast;
}

type Dismiss = (afterExit?: () => void) => void;

export function Modal({ title, children, close, onRequestClose, drawer = false, fullscreen = false, animated = false, dismissOnBackdrop = false, className, descriptionId, description, compactHeader = false, headerTitle, closeDisabled = false, initialFocus, returnFocus }: {
  title: string;
  children: ReactNode | ((dismiss: Dismiss) => ReactNode);
  close: () => void;
  onRequestClose?: (dismiss: Dismiss) => void;
  drawer?: boolean;
  fullscreen?: boolean;
  animated?: boolean;
  dismissOnBackdrop?: boolean;
  className?: string;
  descriptionId?: string;
  description?: string;
  compactHeader?: boolean;
  headerTitle?: (dismiss: Dismiss) => ReactNode;
  closeDisabled?: boolean;
  initialFocus?: string;
  returnFocus?: RefObject<HTMLElement | null>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [exit, setExit] = useState<{ afterExit: () => void }>();
  const backdropPointer = useRef<{ id: number; down: boolean; up: boolean } | null>(null);
  const mounted = useHydrated();
  const { t } = useLanguage();
  const generatedDescriptionId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const previous = returnFocus?.current ?? document.activeElement;
    dialog.showModal();
    if (initialFocus) dialog.querySelector<HTMLElement>(initialFocus)?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      if (!(previous instanceof HTMLElement) || !previous.isConnected ||
        previous.matches(":disabled") || previous.closest("[inert]") || !previous.getClientRects().length) return;
      const activeDialog = document.activeElement?.closest("dialog:modal");
      if (!activeDialog || activeDialog.contains(previous)) previous.focus({ preventScroll: true });
    };
  }, [mounted, initialFocus, returnFocus]);

  useEffect(() => {
    const dialog = ref.current;
    if (!exit || !dialog?.open) return;
    // Reading animations updates styles and includes the backdrop transition.
    const animations = dialog.getAnimations({ subtree: true }).filter(animation => {
      const effect = animation.effect;
      if (!(effect instanceof KeyframeEffect) || effect.target !== dialog) return false;
      return "transitionProperty" in animation &&
        ["transform", "opacity", "background-color"].includes(String(animation.transitionProperty));
    });
    let active = true;
    void Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
      if (active && dialog.open) exit.afterExit();
    });
    return () => { active = false; };
  }, [exit]);

  if (!mounted) return null;

  function dismiss(afterExit = close) {
    if (drawer || animated) setExit(current => current ?? { afterExit });
    else afterExit();
  }

  function requestClose() {
    if (exit) return;
    if (onRequestClose) onRequestClose(dismiss);
    else dismiss();
  }

  function onBackdrop(event: React.PointerEvent<HTMLDialogElement>) {
    if (event.target !== event.currentTarget) return false;
    const rect = event.currentTarget.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  }

  return createPortal(
    <dialog ref={ref} aria-label={title} aria-describedby={descriptionId ?? (description ? generatedDescriptionId : undefined)} data-closing={exit ? "true" : undefined} inert={Boolean(exit)} className={[fullscreen ? "cms-fullscreen" : drawer ? "cms-drawer" : "", className].filter(Boolean).join(" ")}
      onSubmit={event => event.stopPropagation()}
      onCancel={event => { event.preventDefault(); event.stopPropagation(); requestClose(); }}
      onPointerDown={event => {
        event.stopPropagation();
        backdropPointer.current = { id: event.pointerId, down: onBackdrop(event), up: false };
      }}
      onPointerUp={event => {
        event.stopPropagation();
        const pointer = backdropPointer.current;
        if (pointer?.id === event.pointerId) pointer.up = onBackdrop(event);
        else backdropPointer.current = null;
      }}
      onPointerCancel={event => { event.stopPropagation(); backdropPointer.current = null; }}
      onClick={event => {
        event.stopPropagation();
        const pointer = backdropPointer.current;
        backdropPointer.current = null;
        if ((drawer || dismissOnBackdrop) && event.target === event.currentTarget && pointer?.down && pointer.up) requestClose();
      }}>
      <div className="cms-dialog-head">{compactHeader
        ? <><div>{headerTitle ? headerTitle(dismiss) : <h2>{title}</h2>}{description && <p id={descriptionId ?? generatedDescriptionId}>{description}</p>}</div>
          <button type="button" disabled={closeDisabled} aria-label={t("Tutup", "Close")} onClick={requestClose}><Icon path="M6 6l12 12M18 6 6 18" size={16} /></button></>
        : <><h2>{title}</h2><button type="button" aria-label={t("Tutup", "Close")} onClick={requestClose}>×</button></>}</div>
      {typeof children === "function" ? children(dismiss) : children}
    </dialog>,
    document.querySelector(".cms") ?? document.body,
  );
}

function subscribeToMount() { return () => {}; }

export type DestructivePrompt = {
  cancelLabel?: string;
  title: string;
  description: string;
  label: string;
  pendingLabel?: string;
  warning?: string;
  record?: { name: string; image?: { src?: string }; metadata?: string[]; collection?: string };
};

export type ConfirmDestructive = (prompt: DestructivePrompt, action: (() => void | Promise<void>) | undefined, afterSuccess?: () => void) => void;

function ConfirmationImage({ src }: { src?: string }) {
  const { t } = useLanguage();
  const [failed, setFailed] = useState(false);
  return <span className="cms-confirm-image">
    {src && !failed
      // eslint-disable-next-line @next/next/no-img-element -- These thumbnails use the existing managed media URL.
      ? <img src={src} alt="" onError={() => setFailed(true)} />
      : <span title={t("Pratinjau tidak tersedia", "Preview unavailable")}><Icon path={moduleIcons.gallery} size={18} /></span>}
  </span>;
}

function Confirmation({ prompt, action, close, afterSuccess, neutral = false }: {
  prompt: DestructivePrompt; action?: () => void | Promise<void>; close: () => void; afterSuccess?: () => void; neutral?: boolean;
}) {
  const { t } = useLanguage();
  const descriptionId = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>();
  const locked = useRef(false);
  const record = prompt.record;
  const blocked = error instanceof CmsError && ["MEDIA_IN_USE", "VERSION_CONFLICT", "FORBIDDEN", "UNAUTHORIZED", "NOT_FOUND", "LAST_ADMIN", "PDF_ALREADY_STORED"].includes(error.code);

  async function submit(dismiss: Dismiss) {
    if (locked.current || blocked) return;
    locked.current = true;
    setError(undefined);
    setPending(true);
    try {
      await action?.();
      dismiss(() => { close(); afterSuccess?.(); });
    } catch (reason) {
      setError(reason);
      setPending(false);
      locked.current = false;
    }
  }

  return <Modal title={prompt.title} descriptionId={descriptionId} initialFocus=".cms-confirm-cancel" animated close={close}
    className={["cms-confirm", record?.image && "cms-confirm-context", neutral && "cms-confirm-neutral"].filter(Boolean).join(" ")}
    onRequestClose={dismiss => { if (!locked.current) dismiss(); }}>
    {dismiss => <>
      <header className="cms-confirm-head">
        <span className="cms-confirm-symbol"><Icon path={neutral
          ? "M10 3H5v18h5m-1-9h12m-5-5 5 5-5 5"
          : prompt.warning
          ? "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7"
          : "M12 8v5m0 3v.5M3 19h18L12 4z"} size={20} /></span>
        <h2>{prompt.title}</h2>
        <button type="button" className="cms-confirm-close" aria-label={t("Tutup", "Close")} disabled={pending} onClick={() => dismiss()}>×</button>
      </header>
      <p id={descriptionId}>{prompt.description}</p>
      {record && <div className="cms-confirm-record">
        {record.image && <ConfirmationImage src={record.image.src} />}
        <div>
          <strong title={record.name}>{record.name}</strong>
          {Boolean(record.metadata?.length) && <small>{record.metadata?.join(" · ")}</small>}
          {record.collection && <small>{record.collection}</small>}
        </div>
      </div>}
      {prompt.warning && <p className="cms-confirm-warning">{prompt.warning}</p>}
      <Feedback error={error} />
      <footer className="cms-confirm-footer">
        <button type="button" className="cms-confirm-cancel" disabled={pending} onClick={() => dismiss()}>{prompt.cancelLabel ?? t("Batal", "Cancel")}</button>
        <PendingButton type="button" className={neutral ? "cms-primary" : "cms-destructive"} disabled={blocked}
          pending={pending} pendingLabel={prompt.pendingLabel ?? t("Memproses…", "Processing…")} onClick={() => void submit(dismiss)}>
          {prompt.label}
        </PendingButton>
      </footer>
    </>}
  </Modal>;
}

function BasicConfirmation({ title, action, pendingLabel, close }: {
  title: string; action: () => void | Promise<void>; pendingLabel?: string; close: () => void;
}) {
  const { t } = useLanguage();
  const lock = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>();
  async function submit() {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    setError(undefined);
    try { await action(); close(); }
    catch (reason) { setError(reason); setPending(false); lock.current = false; }
  }
  return <Modal title={title} close={close} closeDisabled={pending} onRequestClose={() => { if (!lock.current) close(); }}>
    <Feedback error={error} />
    <div className="cms-actions">
      <button type="button" onClick={close} disabled={pending}>{t("Batal", "Cancel")}</button>
      <PendingButton type="button" className="cms-primary" pending={pending} pendingLabel={pendingLabel ?? t("Memproses…", "Processing…")}
        onClick={() => void submit()}>{t("Konfirmasi", "Confirm")}</PendingButton>
    </div>
  </Modal>;
}

export function useConfirm() {
  const [dialog, setDialog] = useState<{ title: string; action: () => void | Promise<void>; pendingLabel?: string } |
    { prompt: DestructivePrompt; action?: () => void | Promise<void>; afterSuccess?: () => void; neutral?: boolean } | null>(null);
  const confirmDestructive: ConfirmDestructive = (prompt, action, afterSuccess) => setDialog({ prompt, action, afterSuccess });
  const confirmNeutral: ConfirmDestructive = (prompt, action, afterSuccess) => setDialog({ prompt, action, afterSuccess, neutral: true });
  const close = () => setDialog(null);
  const confirmation = dialog && ("prompt" in dialog
    ? <Confirmation {...dialog} close={close} />
    : <BasicConfirmation {...dialog} close={close} />);
  return { confirm: (title: string, action: () => void | Promise<void>, pendingLabel?: string) => setDialog({ title, action, pendingLabel }), confirmDestructive, confirmNeutral, confirmation };
}

export function useUnsaved(dirty: boolean, onLeave?: (href: string) => void) {
  const { t } = useLanguage();
  const message = t("Buang perubahan yang belum disimpan?", "Discard unsaved changes?");
  useEffect(() => {
    if (!dirty) return;
    const unload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    const click = (event: MouseEvent) => {
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(anchor instanceof HTMLAnchorElement) || anchor.target) return;
      if (onLeave) {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey ||
            event.shiftKey || anchor.hasAttribute("download") || anchor.origin !== location.origin ||
            anchor.href === location.href || anchor.getAttribute("href")?.startsWith("#")) return;
        event.preventDefault();
        event.stopPropagation();
        onLeave(anchor.pathname + anchor.search + anchor.hash);
      } else if (!window.confirm(message)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", click, true);
    return () => { window.removeEventListener("beforeunload", unload); document.removeEventListener("click", click, true); };
  }, [dirty, message, onLeave]);
}
