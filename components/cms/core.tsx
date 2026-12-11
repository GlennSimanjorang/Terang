"use client";
import { createContext, useContext, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { Icon, moduleIcons } from "./icons";
import type { MailFailure } from "@/lib/server/mail";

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
  return <Language.Provider value={{ locale, set, t: (id, en) => locale === "id" ? id : en }}><div className="cms">{children}</div></Language.Provider>;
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

export async function signOut(all = false) {
  await api("auth/" + (all ? "logout-all" : "logout"), "POST");
  window.location.replace("/cms/login");
}

export function LanguageTabs({ value, onChange }: { value: Locale; onChange: (value: Locale) => void }) {
  const { t } = useLanguage();
  return <div className="cms-tabs" role="group" aria-label={t("Bahasa konten", "Content language")}>{(["id", "en"] as const).map(locale => <button key={locale} type="button" aria-pressed={locale === value} onClick={() => onChange(locale)}>{locale.toUpperCase()}</button>)}</div>;
}

export const labels = {
  overview: ["Ringkasan", "Overview"], content: ["Konten halaman", "Page Content"], services: ["Layanan", "Services"],
  projects: ["Proyek pilihan", "Selected Projects"], gallery: ["Galeri proyek", "Project Gallery"], clients: ["Klien & Kepercayaan", "Clients & Trust"],
  testimonials: ["Testimoni", "Testimonials"], media: ["Pustaka media", "Media Library"], seo: ["SEO", "SEO"],
  settings: ["Pengaturan situs", "Website Settings"], users: ["Pengguna", "User Management"], account: ["Akun saya", "My Account"],
} as const;
export type Module = keyof typeof labels;

export class CmsError extends Error {
  constructor(public status: number, public code: string, message: string, public details: { path?: string; message: string; currentVersion?: number }[] = [], public retryAfter?: string | null) { super(message); }
}

export type InviteDelivery = { status: "accepted" } | {
  status: "failed"; reason: MailFailure;
};
export type Envelope<T> = { data: T; meta?: {
  pagination?: { page: number; totalPages: number; total: number };
  delivery?: InviteDelivery;
} };

export async function responseData<T>(body: string, status: number, retryAfter?: string | null): Promise<Envelope<T>> {
  const payload = JSON.parse(body || "{}");
  if (!payload.success) throw new CmsError(status, payload.error?.code ?? "INTERNAL_ERROR", payload.error?.message ?? "", payload.error?.details, retryAfter);
  return payload;
}

export async function api<T>(path: string, method = "GET", input?: unknown, signal?: AbortSignal): Promise<Envelope<T>> {
  const response = await fetch("/api/cms/" + path, {
    method, signal, cache: "no-store",
    headers: input === undefined ? { "X-Terang-CMS": "1" } : { "Content-Type": "application/json", "X-Terang-CMS": "1" },
    body: input === undefined ? undefined : JSON.stringify(input),
  });
  return responseData<T>(await response.text(), response.status, response.headers.get("Retry-After"));
}

const errorLabels: Record<string, [string, string]> = {
  UNAUTHORIZED: ["Sesi berakhir. Silakan masuk kembali.", "Your session ended. Sign in again."],
  FORBIDDEN: ["Anda tidak memiliki akses untuk tindakan ini.", "You don’t have permission for this action."],
  INVALID_CREDENTIALS: ["Email atau kata sandi salah.", "The email or password is incorrect."],
  ACCOUNT_DISABLED: ["Akun dinonaktifkan.", "This account is disabled."],
  INVALID_TOKEN: ["Tautan tidak berlaku atau sudah kedaluwarsa.", "This link is invalid or has expired."],
  VERSION_CONFLICT: ["Draf telah berubah. Muat versi terbaru sebelum melanjutkan.", "The draft changed. Load the latest version before continuing."],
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
  return error ? <div className="cms-alert" role="alert">
    {label ? t(...label) : locale === "id" && typed?.message ? typed.message : t("Terjadi kesalahan. Coba lagi.", "Something went wrong. Try again.")}
    {typed?.retryAfter && <span> ({typed.retryAfter}s)</span>}
    {Boolean(typed?.details.length) && <ul>{typed?.details.map((detail, i) => <li key={i}>{detail.path || (locale === "id" ? detail.message : t("Isian", "Value"))}{detail.currentVersion && " · v" + detail.currentVersion}{locale === "id" && detail.path && " — " + detail.message}</li>)}</ul>}
    {typed?.status === 401 && typed.code === "UNAUTHORIZED" && <p><Link href="/cms/login">{t("Masuk kembali", "Sign in again")}</Link></p>}
  </div> : <p className="cms-success" role="status">{success}</p>;
}

export function Panel({ children }: { children: ReactNode }) { return <section className="cms-panel">{children}</section>; }
export function Loading() { const { t } = useLanguage(); return <p className="cms-skeleton" role="status">{t("Memuat…", "Loading…")}</p>; }
export function Empty({ children }: { children?: ReactNode }) { const { t } = useLanguage(); return <p className="cms-empty">{children || t("Belum ada data.", "No items to display.")}</p>; }

type Dismiss = (afterExit?: () => void) => void;

export function Modal({ title, children, close, onRequestClose, drawer = false, fullscreen = false, animated = false, className, descriptionId, initialFocus }: {
  title: string;
  children: ReactNode | ((dismiss: Dismiss) => ReactNode);
  close: () => void;
  onRequestClose?: (dismiss: Dismiss) => void;
  drawer?: boolean;
  fullscreen?: boolean;
  animated?: boolean;
  className?: string;
  descriptionId?: string;
  initialFocus?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [exit, setExit] = useState<{ afterExit: () => void }>();
  const backdropPointer = useRef<{ id: number; down: boolean; up: boolean } | null>(null);
  const mounted = useHydrated();
  const { t } = useLanguage();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const previous = document.activeElement;
    dialog.showModal();
    if (initialFocus) dialog.querySelector<HTMLElement>(initialFocus)?.focus({ preventScroll: true });
    return () => { dialog.close(); if (previous instanceof HTMLElement) previous.focus(); };
  }, [mounted, initialFocus]);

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
    <dialog ref={ref} aria-label={title} aria-describedby={descriptionId} data-closing={exit ? "true" : undefined} inert={Boolean(exit)} className={[fullscreen ? "cms-fullscreen" : drawer ? "cms-drawer" : "", className].filter(Boolean).join(" ")}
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
        if (drawer && event.target === event.currentTarget && pointer?.down && pointer.up) requestClose();
      }}>
      <div className="cms-dialog-head"><h2>{title}</h2><button type="button" aria-label={t("Tutup", "Close")} onClick={requestClose}>×</button></div>
      {typeof children === "function" ? children(dismiss) : children}
    </dialog>,
    document.querySelector(".cms") ?? document.body,
  );
}

function subscribeToMount() { return () => {}; }

export type DestructivePrompt = {
  title: string;
  description: string;
  label: string;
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

function DestructiveConfirmation({ prompt, action, close, afterSuccess }: {
  prompt: DestructivePrompt; action?: () => void | Promise<void>; close: () => void; afterSuccess?: () => void;
}) {
  const { t } = useLanguage();
  const descriptionId = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>();
  const locked = useRef(false);
  const record = prompt.record;
  const blocked = error instanceof CmsError && ["MEDIA_IN_USE", "VERSION_CONFLICT", "FORBIDDEN", "UNAUTHORIZED", "NOT_FOUND", "LAST_ADMIN"].includes(error.code);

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
    className={record?.image ? "cms-confirm cms-confirm-context" : "cms-confirm"}
    onRequestClose={dismiss => { if (!locked.current) dismiss(); }}>
    {dismiss => <>
      <header className="cms-confirm-head">
        <span className="cms-confirm-symbol"><Icon path={prompt.warning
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
        <span className="cms-confirm-status" role="status">{pending ? t("Memproses…", "Processing…") : ""}</span>
        <button type="button" className="cms-confirm-cancel" disabled={pending} onClick={() => dismiss()}>{t("Batal", "Cancel")}</button>
        <button type="button" className="cms-destructive" disabled={pending || blocked} onClick={() => void submit(dismiss)}>
          {pending ? t("Memproses…", "Processing…") : prompt.label}
        </button>
      </footer>
    </>}
  </Modal>;
}

export function useConfirm() {
  const [dialog, setDialog] = useState<{ title: string; action: () => void } |
    { prompt: DestructivePrompt; action?: () => void | Promise<void>; afterSuccess?: () => void } | null>(null);
  const { t } = useLanguage();
  const confirmDestructive: ConfirmDestructive = (prompt, action, afterSuccess) => setDialog({ prompt, action, afterSuccess });
  const close = () => setDialog(null);
  const confirmation = dialog && ("prompt" in dialog
    ? <DestructiveConfirmation {...dialog} close={close} />
    : <Modal title={dialog.title} close={close}><div className="cms-actions">
      <button onClick={close}>{t("Batal", "Cancel")}</button>
      <button className="cms-primary" onClick={() => { close(); dialog.action(); }}>{t("Konfirmasi", "Confirm")}</button>
    </div></Modal>);
  return { confirm: (title: string, action: () => void) => setDialog({ title, action }), confirmDestructive, confirmation };
}

export function useUnsaved(dirty: boolean) {
  const { t } = useLanguage();
  const message = t("Buang perubahan yang belum disimpan?", "Discard unsaved changes?");
  useEffect(() => {
    if (!dirty) return;
    const unload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    const click = (event: MouseEvent) => {
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (anchor instanceof HTMLAnchorElement && !anchor.target && !window.confirm(message)) {
        event.preventDefault(); event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", click, true);
    return () => { window.removeEventListener("beforeunload", unload); document.removeEventListener("click", click, true); };
  }, [dirty, message]);
}
