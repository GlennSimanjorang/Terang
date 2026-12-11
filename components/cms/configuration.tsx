"use client";
import { useEffect, useRef, useState } from "react";
import { api, Empty, Feedback, labels, Loading, Modal, Panel, signOut, useConfirm, useLanguage } from "./core";
import type { InviteDelivery, User } from "./core";

const deliveryHelp = {
  resend_config: ["Atur RESEND_API_KEY dan nonaktifkan RESEND_DEBUG.", "Configure RESEND_API_KEY and leave RESEND_DEBUG off."],
  sender_config: ["Periksa format alamat pengirim MAIL_FROM.", "Check the MAIL_FROM sender address format."],
  site_url_config: ["Atur SITE_URL ke alamat aplikasi yang dapat dibuka penerima.", "Set SITE_URL to an application URL the recipient can reach."],
  connection: ["Periksa koneksi ke Resend.", "Check connectivity to Resend."],
  authentication: ["Periksa API key dan izin pengiriman Resend.", "Check the Resend API key and sending permissions."],
  sender_unverified: ["Verifikasi domain pengirim di Resend dan periksa MAIL_FROM.", "Verify the sending domain in Resend and check MAIL_FROM."],
  testing_recipient: ["Alamat pengirim uji hanya dapat mengirim ke email akun Resend.", "The testing sender can only send to the Resend account email."],
  rate_limit: ["Tunggu sebelum mengirim ulang. Batas laju Resend tercapai.", "Wait before resending. The Resend rate limit was reached."],
  quota: ["Periksa kuota pengiriman di Resend.", "Check the sending quota in Resend."],
  unavailable: ["Periksa status Resend sebelum mengirim ulang.", "Check Resend service status before resending."],
  rejected: ["Periksa log pengiriman di dasbor Resend.", "Check the send logs in the Resend dashboard."],
} satisfies Record<Extract<InviteDelivery, { status: "failed" }>["reason"], [string, string]>;

type EditUser = { action: "invite" | "edit"; user?: User };
export function Users({ self }: { self: User }) {
  const { t } = useLanguage();
  const [rows, setRows] = useState<User[]>();
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [dialog, setDialog] = useState<EditUser>();
  const [revision, reload] = useState(0);
  const [error, setError] = useState<unknown>();
  const [success, setSuccess] = useState("");
  const [deliveryWarning, setDeliveryWarning] = useState("");
  const [busy, setBusy] = useState(false);
  const mutationLock = useRef(false);
  const { confirm, confirmDestructive, confirmation } = useConfirm();
  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ page: String(page) });
    if (role) query.set("role", role);
    if (status) query.set("status", status);
    void api<User[]>("admin/users?" + query, "GET", undefined, controller.signal).then(result => { setRows(result.data); setPages(result.meta?.pagination?.totalPages ?? 0); }).catch(reason => { if (!controller.signal.aborted) setError(reason); });
    return () => controller.abort();
  }, [page, role, status, revision]);

  async function mutate(path: string, method: string, data?: unknown, invitation?: "create" | "resend") {
    if (mutationLock.current) return;
    mutationLock.current = true;
    setBusy(true); setError(undefined); setSuccess(""); setDeliveryWarning("");
    try {
      const { meta } = await api(path, method, data);
      setDialog(undefined);
      if (!invitation) setSuccess(t("Perubahan disimpan.", "Changes saved."));
      else if (meta?.delivery?.status === "accepted") setSuccess(t("Undangan diterima layanan email untuk pengiriman.", "Invitation accepted by the email service for delivery."));
      else {
        const summary = invitation === "create"
          ? t("Akun undangan dibuat, tetapi pengiriman email belum berhasil.", "The invited account was created, but email delivery was not confirmed.")
          : t("Undangan diperbarui, tetapi pengiriman email belum berhasil.", "The invitation was renewed, but email delivery was not confirmed.");
        const guidance = meta?.delivery?.status === "failed" ? deliveryHelp[meta.delivery.reason] : undefined;
        const help = guidance ? t(...guidance) : "";
        setDeliveryWarning([summary, help, t("Gunakan Kirim ulang setelah masalah diperbaiki.", "Use Resend invitation once the issue is fixed.")].filter(Boolean).join(" "));
      }
    }
    catch (reason) { setError(reason); }
    finally { mutationLock.current = false; setBusy(false); reload(value => value + 1); }
  }
  return <><div className="cms-heading"><h1>{t(...labels.users)}</h1><button className="cms-primary" onClick={() => setDialog({ action: "invite" })}>{t("Undang pengguna", "Invite user")}</button></div>
    <div className="cms-toolbar"><select aria-label={t("Filter peran", "Filter by role")} value={role} onChange={event => { setRole(event.target.value); setPage(1); setRows(undefined); }}><option value="">{t("Semua peran", "All roles")}</option><option value="admin">Admin</option><option value="editor">Editor</option></select><select aria-label={t("Filter status", "Filter by status")} value={status} onChange={event => { setStatus(event.target.value); setPage(1); setRows(undefined); }}><option value="">{t("Semua status", "All statuses")}</option><option value="active">{t("Aktif", "Active")}</option><option value="invited">{t("Diundang", "Invited")}</option><option value="disabled">{t("Nonaktif", "Disabled")}</option></select></div>
    <Feedback error={dialog ? undefined : error} success={success} />{deliveryWarning && <p className="cms-alert" role="alert">{deliveryWarning}</p>}{!rows && error && <div><button onClick={() => { setError(undefined); reload(value => value + 1); }}>{t("Coba lagi", "Retry")}</button></div>}
    {!rows ? !error && <Loading /> : rows.length === 0 ? <Empty /> : <div className="cms-table"><table><thead><tr><th>{t("Nama", "Name")}</th><th>{t("Peran", "Role")}</th><th>Status</th><th>{t("Aksi", "Actions")}</th></tr></thead><tbody>{rows.map(row => <tr key={row.id}><td>{row.name}<br /><small>{row.email}</small></td><td>{row.role}</td><td>{row.status === "active" ? t("Aktif", "Active") : row.status === "invited" ? t("Diundang", "Invited") : t("Nonaktif", "Disabled")}</td><td><div className="cms-actions"><button onClick={() => { setError(undefined); setDialog({ action: "edit", user: row }); }}>{t("Edit", "Edit")}</button>{row.status === "invited" && <button disabled={busy} onClick={() => void mutate("admin/users/" + row.id + "/resend-invite", "POST", undefined, "resend")}>{t("Kirim ulang", "Resend invitation")}</button>}</div></td></tr>)}</tbody></table></div>}
    {pages > 1 && <div className="cms-actions"><button disabled={page <= 1} onClick={() => { setRows(undefined); setPage(page - 1); }}>{t("Sebelumnya", "Previous")}</button><span>{page} / {pages}</span><button disabled={page >= pages} onClick={() => { setRows(undefined); setPage(page + 1); }}>{t("Berikutnya", "Next")}</button></div>}
    {dialog && <Modal title={dialog.user ? t("Edit pengguna", "Edit user") : t("Undang pengguna", "Invite user")} close={() => !busy && setDialog(undefined)}><Feedback error={error} /><form method="post" onSubmit={event => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      const target = dialog.user;
      const payload = Object.fromEntries(fields);
      if (target) {
        for (const key of ["name", "role", "status"] as const) if (payload[key] === target[key]) delete payload[key];
        if (Object.keys(payload).length === 0) { setDialog(undefined); return; }
        const path = "admin/users/" + target.id;
        const save = () => void mutate(path, "PATCH", payload);
        if (payload.status === "disabled") confirmDestructive({
          title: t("Nonaktifkan pengguna?", "Disable user?"),
          description: t("Pengguna ini akan kehilangan akses ke CMS. Admin dapat mengaktifkan kembali akun ini.", "This user will lose access to the CMS. An administrator can re-enable the account."),
          label: t("Nonaktifkan pengguna", "Disable user"),
          record: { name: target.name, metadata: [target.email] },
        }, async () => { await api(path, "PATCH", payload); }, () => {
          setDialog(undefined);
          setError(undefined);
          setSuccess(t("Perubahan disimpan.", "Changes saved."));
          reload(value => value + 1);
        });
        else if (payload.role || payload.status) confirm(t("Perbarui akses pengguna ini?", "Update this user's access?"), save);
        else save();
      } else void mutate("admin/users", "POST", payload, "create");
    }}>
      <label>{t("Nama", "Name")}<input name="name" required defaultValue={dialog.user?.name} /></label>
      {!dialog.user && <label>Email<input name="email" type="email" required /></label>}
      {dialog.user?.id !== self.id && <label>{t("Peran", "Role")}<select name="role" defaultValue={dialog.user?.role || "editor"}><option value="editor">Editor</option><option value="admin">Admin</option></select></label>}
      {dialog.user && dialog.user.id !== self.id && dialog.user.status !== "invited" && <label>Status<select name="status" defaultValue={dialog.user.status}><option value="active">{t("Aktif", "Active")}</option><option value="disabled">{t("Nonaktif", "Disabled")}</option></select></label>}
      <button className="cms-primary" disabled={busy}>{dialog.user ? t("Simpan", "Save") : t("Kirim undangan", "Send invitation")}</button>
    </form></Modal>}{confirmation}
  </>;
}

export function Account({ user }: { user: User }) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [success, setSuccess] = useState("");
  const { confirm, confirmation } = useConfirm();
  async function exit(all: boolean) {
    setBusy(true); setError(undefined);
    try { await signOut(all); }
    catch (reason) { setError(reason); } finally { setBusy(false); }
  }
  return <><h1>{t(...labels.account)}</h1><Panel><h2>{user.name}</h2><p>{user.email} · {user.role}</p><div className="cms-actions"><button disabled={busy} onClick={() => void exit(false)}>{t("Keluar", "Sign out")}</button><button disabled={busy} onClick={() => confirm(t("Keluar dari semua sesi?", "Sign out of all sessions?"), () => void exit(true))}>{t("Keluar dari semua sesi", "Sign out of all sessions")}</button></div></Panel>
    <Panel><h2>{t("Ubah kata sandi", "Change password")}</h2><Feedback error={error} success={success} /><form method="post" onSubmit={async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      if (data.get("newPassword") !== data.get("confirm")) {
        const input = form.elements.namedItem("confirm");
        if (input instanceof HTMLInputElement) { input.setCustomValidity(t("Kata sandi berbeda.", "Passwords do not match.")); input.reportValidity(); }
        return;
      }
      setBusy(true); setError(undefined); setSuccess("");
      try { await api("auth/password", "PATCH", { currentPassword: data.get("currentPassword"), newPassword: data.get("newPassword") }); form.reset(); setSuccess(t("Kata sandi diperbarui.", "Password changed.")); }
      catch (reason) { setError(reason); } finally { setBusy(false); }
    }}><label>{t("Kata sandi saat ini", "Current password")}<input required name="currentPassword" type="password" autoComplete="current-password" /></label><label>{t("Kata sandi baru", "New password")}<input required name="newPassword" type="password" minLength={12} maxLength={128} autoComplete="new-password" /></label><label>{t("Konfirmasi kata sandi", "Confirm password")}<input required name="confirm" type="password" autoComplete="new-password" onInput={event => event.currentTarget.setCustomValidity("")} /></label><button className="cms-primary" disabled={busy}>{t("Simpan kata sandi", "Save password")}</button></form></Panel>{confirmation}</>;
}
