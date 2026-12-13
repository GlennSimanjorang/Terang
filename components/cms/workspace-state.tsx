"use client";

import Link from "next/link";
import { CmsError, PendingButton, useLanguage } from "./core";
import { Icon } from "./icons";

const stateIcons = {
  empty: "M3 8h18v12H3zM7 8V4h10v4m-5 5h4",
  folder: "M3 6h7l2 3h9v11H3z",
  results: "M15 15l6 6M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14",
  error: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 5v5m0 3h.01",
};

type Action = { label: string; run: () => void; primary?: boolean; pending?: boolean; pendingLabel?: string } | { label: string; href: string };

export function WorkspaceState({ kind, title, description, icon, action, compact = false, inline = false }: {
  kind: keyof typeof stateIcons; title: string; description?: string; icon?: string; action?: Action; compact?: boolean; inline?: boolean;
}) {
  return <div className="cms-workspace-state" data-state={kind} data-compact={compact} data-inline={inline || undefined}>
    <span className="cms-workspace-state-icon" aria-hidden="true"><Icon path={icon ?? stateIcons[kind]} size={22} /></span>
    <div role={kind === "error" ? "alert" : "status"}>
      <h3>{title}</h3>
      {description && <p>{description}</p>}
    </div>
    {action && ("href" in action ? <Link className="cms-button" href={action.href}>{action.label}</Link>
      : <PendingButton type="button" className={action.primary ? "cms-primary" : undefined} onClick={action.run}
        pending={action.pending} pendingLabel={action.pendingLabel ?? action.label}>{action.label}</PendingButton>)}
  </div>;
}

// Keep previous results only for temporary failures of the same request.
export function retryableLoad(error: unknown) {
  return !(error instanceof CmsError) || error.status >= 500 || error.status === 408 || error.status === 429;
}

export function LoadError({ error, title, refreshTitle, retry, compact, retained, pending }: {
  error: unknown; title?: string; refreshTitle?: string; retry?: () => void; compact?: boolean; retained?: boolean; pending?: boolean;
}) {
  const { t } = useLanguage();
  const status = error instanceof CmsError ? error.status : 0;
  const description = status === 401 ? t("Sesi Anda berakhir. Masuk kembali untuk melanjutkan.", "Your session ended. Sign in again to continue.")
    : status === 403 ? t("Anda tidak memiliki akses ke data ini.", "You don’t have access to this data.")
    : status === 404 || status === 410 ? t("Data yang diminta tidak tersedia.", "The requested data is unavailable.")
    : status === 429 ? t("Terlalu banyak permintaan. Coba lagi dalam beberapa saat.", "Too many requests. Try again shortly.")
    : retained ? t("Data terakhir masih ditampilkan.", "The last loaded data is still shown.")
    : t("Data belum dapat dimuat. Periksa koneksi Anda dan coba lagi.", "The data couldn’t be loaded. Check your connection and try again.");
  const action = status === 401 ? { label: t("Masuk kembali", "Sign in again"), href: "/cms/login" }
    : retry && retryableLoad(error) ? { label: t("Coba lagi", "Try again"), run: retry, pending,
      pendingLabel: t("Memuat…", "Loading…") } : undefined;
  const inline = !!retained && retryableLoad(error);
  return <WorkspaceState kind="error"
    title={inline ? refreshTitle ?? t("Data gagal diperbarui", "Could not refresh data") : title ?? t("Data gagal dimuat", "Couldn’t load data")}
    description={description} action={action} compact={compact} inline={inline} />;
}

export function NoResults({ title, clear, compact }: { title?: string; clear: () => void; compact?: boolean }) {
  const { t } = useLanguage();
  return <WorkspaceState kind="results" title={title ?? t("Tidak ada hasil", "No results")}
    description={t("Ubah pencarian atau hapus filter untuk melihat hasil lain.", "Change your search or clear filters to see other results.")}
    action={{ label: t("Hapus filter", "Clear filters"), run: clear }} compact={compact} />;
}
