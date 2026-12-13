"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { api, CmsError, Feedback, Modal, PendingButton, useToast, useConfirm, useLanguage, type Envelope, type User, pageDescriptions } from "./core";
import { LoadError, NoResults, WorkspaceState, retryableLoad } from "./workspace-state";
import { LoadingStatus, SkeletonBlock, UsersSkeleton } from "./skeleton";
import { Icon, moduleIcons } from "./icons";
import { InlinePasswordFields, passwordIssue } from "./password-fields";
import { initials, roleLabel } from "./user-identity";

const icons = {
  add: "M12 5v14M5 12h14",
  edit: "M14 5l5 5M4 20l1-5L16 4l4 4L9 19z",
  key: "M14 14a5 5 0 1 0-4-4l-7 7v4h4v-3h3v-3z",
  admin: "M12 3l8 3v5c0 5-3 8-8 10-5-2-8-5-8-10V6z",
  active: "M7 20H3v-2c0-4 9-5 12-2m0 2 2 2 4-5M10 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8",
  inactive: "M7 20H3v-2c0-4 9-5 12-2m1 3h5M10 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8",
  more: "M5 12h.8M11.6 12h.8M18.2 12h.8",
  chevron: "m6 9 6 6 6-6",
  info: "M12 7h.01M12 11v5m0-13a9 9 0 1 1 0 18 9 9 0 0 1 0-18",
};

type UserDialog = { action: "create" } | { action: "edit" | "reset" | "activate"; user: User };
type Listing = Envelope<User[]>;
const defaultFilters = { q: "", role: "", status: "", page: 1 };

export function Users({ self }: { self: User }) {
  const { locale, t } = useLanguage();
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState(defaultFilters);
  const [listing, setListing] = useState<{ path: string; revision: number; result: Listing }>();
  const [listError, setListError] = useState<{ key: string; reason: unknown }>();
  const [summary, setSummary] = useState<NonNullable<NonNullable<Listing["meta"]>["summary"]>>();
  const [summaryError, setSummaryError] = useState<unknown>();
  const [summaryRevision, setSummaryRevision] = useState(0);
  const searchInput = useRef<HTMLInputElement>(null);
  const [dialog, setDialog] = useState<UserDialog>();
  const notify = useToast();
  const [revision, setRevision] = useState(0);
  const { confirmDestructive, confirmation } = useConfirm();
  const { q, role, status, page } = filters;
  const query = new URLSearchParams({ page: String(page) });
  if (q) query.set("q", q);
  if (role) query.set("role", role);
  if (status) query.set("status", status);
  const listPath = "admin/users?" + query;
  const key = listPath + "&revision=" + revision;
  const searchUpdating = search.trim() !== q;
  const error = listError?.key === key && !searchUpdating ? listError.reason : undefined;
  const matching = listing?.path === listPath ? listing.result : undefined;
  const pending = !error && (listing?.path !== listPath || listing.revision !== revision || searchUpdating);
  const result = pending || error
    ? matching?.data.length && (!error || retryableLoad(error)) ? matching : undefined
    : matching;
  const pagination = result?.meta?.pagination;

  useEffect(() => {
    const term = search.trim();
    const timer = window.setTimeout(() => {
      setFilters(current => current.q === term ? current : { ...current, q: term, page: 1 });
    }, 280);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    void api<User[]>(listPath, "GET", undefined, controller.signal).then(response => {
      if (controller.signal.aborted) return;
      const lastPage = Math.max(1, response.meta?.pagination?.totalPages ?? 1);
      if (page > lastPage) setFilters(current => ({ ...current, page: Math.min(current.page, lastPage) }));
      else setListing({ path: listPath, revision, result: response });
      setListError(current => current?.key === key ? undefined : current);
    }).catch(reason => {
      if (controller.signal.aborted) return;
      setListError({ key, reason });
      if (!retryableLoad(reason)) setListing(undefined);
    });
    return () => controller.abort();
  }, [key, listPath, page, revision]);

  useEffect(() => {
    const controller = new AbortController();
    void api<User[]>("admin/users?limit=1&summary=1", "GET", undefined, controller.signal).then(response => {
      if (controller.signal.aborted) return;
      if (!response.meta?.summary) throw new Error();
      setSummary(response.meta.summary);
      setSummaryError(undefined);
    }).catch(reason => {
      if (controller.signal.aborted) return;
      setSummaryError(reason);
      if (!retryableLoad(reason)) setSummary(undefined);
    });
    return () => controller.abort();
  }, [summaryRevision]);


  function refresh() {
    setRevision(value => value + 1);
    setSummaryRevision(value => value + 1);
  }

  function complete(message: string) {
    if (dialog?.action === "create") setFilters(current => ({ ...current, page: 1 }));
    setDialog(undefined);
    notify(message);
    refresh();
  }

  function resetFilters() {
    setSearch("");
    setFilters(defaultFilters);
    searchInput.current?.focus();
  }

  function changeFilter(filter: "role" | "status", value: string) {
    setFilters(current => ({ ...current, [filter]: value, q: search.trim(), page: 1 }));
  }

  function select(action: "edit" | "reset" | "activate" | "deactivate", user: User) {
    if (action !== "deactivate") {
      setDialog({ action, user });
      return;
    }
    confirmDestructive({
      title: t("Nonaktifkan pengguna?", "Deactivate user?"),
      description: t("Pengguna akan kehilangan akses ke CMS. Akun ini dapat diaktifkan kembali nanti.", "This user will lose access to the CMS. The account can be reactivated later."),
      label: t("Nonaktifkan pengguna", "Deactivate user"),
      pendingLabel: t("Menonaktifkan…", "Deactivating…"),
      record: { name: user.name, metadata: [user.email] },
    }, async () => {
      await api("admin/users/" + encodeURIComponent(user.id), "PATCH", { status: "disabled" });
    }, () => complete(t("Pengguna dinonaktifkan.", "User deactivated.")));
  }

  const filtered = Boolean(q || role || status);
  const count = (value: number, padded = false) => value.toLocaleString(locale, { minimumIntegerDigits: padded ? 2 : 1 });
  const summaries = [
    { label: t("Total pengguna", "Total users"), icon: moduleIcons.users, value: summary?.total },
    { label: t("Pengguna aktif", "Active users"), icon: icons.active, value: summary?.active },
    { label: t("Pengguna nonaktif", "Inactive users"), icon: icons.inactive, value: summary?.inactive },
  ];

  return <section className="cms-users">
    <header className="cms-gallery-page-head">
      <div><h1>{t("Pengguna", "Users")}</h1><p>{t(...pageDescriptions.users)}</p></div>
      <button type="button" className="cms-primary cms-gallery-add" onClick={() => setDialog({ action: "create" })}>
        <Icon path={icons.add} size={17} />{t("Tambah pengguna", "Add user")}
      </button>
    </header>
    {!summary && !summaryError && <LoadingStatus id="Memuat ringkasan pengguna…" en="Loading user summary…" />}
    <dl className="cms-users-summary" aria-busy={!summary && !summaryError}>
      {summaries.map(item => <div key={item.label}>
        <dt>{item.label}</dt><dd>{item.value !== undefined ? count(item.value, true) : summaryError ? "–" : <SkeletonBlock width={34} height="1.06em" />}</dd><Icon path={item.icon} size={17} />
      </div>)}
    </dl>
    {Boolean(summaryError) && <LoadError error={summaryError} compact retained={!!summary}
      title={t("Ringkasan pengguna gagal dimuat", "Couldn’t load user summary")}
      refreshTitle={t("Ringkasan pengguna gagal diperbarui", "Could not refresh user summary")}
      retry={() => { setSummaryError(undefined); setSummaryRevision(value => value + 1); }} />}
    <div className="cms-users-toolbar">
      <div className="cms-users-search cms-composite-field">
        <Icon path={moduleIcons.seo} size={16} />
        <input ref={searchInput} type="search" aria-label={t("Cari pengguna", "Search users")} placeholder={t("Cari nama atau email...", "Search name or email...")}
          value={search} onChange={event => setSearch(event.target.value)} />
      </div>
      <div className="cms-users-filters">
        <div className="cms-users-select">
          <select aria-label={t("Filter peran", "Filter by role")} value={role} onChange={event => changeFilter("role", event.target.value)}>
            <option value="">{t("Semua peran", "All roles")}</option>
            <option value="admin">{roleLabel("admin", t)}</option>
            <option value="editor">{roleLabel("editor", t)}</option>
          </select>
          <Icon path={icons.chevron} size={13} />
        </div>
        <div className="cms-users-select">
          <select aria-label={t("Filter status", "Filter by status")} value={status} onChange={event => changeFilter("status", event.target.value)}>
            <option value="">{t("Semua status", "All statuses")}</option>
            <option value="active">{t("Aktif", "Active")}</option>
            <option value="inactive">{t("Nonaktif", "Inactive")}</option>
          </select>
          <Icon path={icons.chevron} size={13} />
        </div>
      </div>
    </div>
    {Boolean(error) && <LoadError error={error} compact retained={!!result} title={t("Daftar pengguna gagal dimuat", "Couldn’t load users")}
      refreshTitle={t("Daftar pengguna gagal diperbarui", "Could not refresh users")}
      retry={() => setRevision(value => value + 1)} />}
    {!result ? !error && <UsersSkeleton />
      : <div className="cms-users-list">
        {result.data.length ? <table className="cms-users-table" aria-busy={pending} inert={pending || !!error}>
          <thead><tr>
            <th scope="col">{t("Pengguna", "User")}</th><th scope="col">{t("Peran", "Role")}</th>
            <th scope="col">{t("Status", "Status")}</th><th scope="col">{t("Aksi", "Actions")}</th>
          </tr></thead>
          <tbody>{result.data.map(user => <tr key={user.id}>
            <td><UserIdentity user={user} self={user.id === self.id} /></td>
            <td>{roleLabel(user.role, t)}</td>
            <td><span className="cms-user-status" data-active={user.status === "active"}>{user.status === "active" ? t("Aktif", "Active") : t("Nonaktif", "Inactive")}</span></td>
            <td><UserActions user={user} isSelf={self.id === user.id} select={action => select(action, user)} /></td>
          </tr>)}</tbody>
        </table> : filtered ? <NoResults title={t("Tidak ada pengguna yang cocok.", "No users match your filters.")} clear={resetFilters} compact />
          : <WorkspaceState kind="empty" icon={moduleIcons.users} title={t("Belum ada pengguna.", "No users yet.")}
            description={t("Tambahkan pengguna untuk memberi akses ke CMS.", "Add a user to grant access to the CMS.")}
            action={{ label: t("Tambah pengguna", "Add user"), run: () => setDialog({ action: "create" }), primary: true }} compact />}
        {pagination && <footer className="cms-users-list-footer">
          <small role="status">{pending ? t("Memperbarui daftar pengguna…", "Updating users…")
            : t("Menampilkan " + count(result.data.length) + " dari " + count(pagination.total) + " pengguna.",
              "Showing " + count(result.data.length) + " of " + count(pagination.total) + (pagination.total === 1 ? " user." : " users."))}</small>
          {pagination.totalPages > 1 && <nav aria-label={t("Halaman pengguna", "User pages")}>
            <button type="button" disabled={pending || !!error || page <= 1} onClick={() => setFilters({ ...filters, page: page - 1 })}>{t("Sebelumnya", "Previous")}</button>
            <small>{count(page)} / {count(pagination.totalPages)}</small>
            <button type="button" disabled={pending || !!error || page >= pagination.totalPages} onClick={() => setFilters({ ...filters, page: page + 1 })}>{t("Berikutnya", "Next")}</button>
          </nav>}
        </footer>}
      </div>}
    {dialog && <UserForm dialog={dialog} self={self} close={() => setDialog(undefined)} complete={complete} />}
    {confirmation}
  </section>;
}

function UserIdentity({ user, self = false }: { user: User; self?: boolean }) {
  const { t } = useLanguage();
  return <div className="cms-user-identity">
    <span className="cms-user-avatar" aria-hidden="true">{initials(user.name)}</span>
    <div>
      <div className="cms-user-name"><strong title={user.name}>{user.name}</strong>{self && <small>{t("Anda", "You")}</small>}</div>
      <small className="cms-user-email" title={user.email}>{user.email}</small>
    </div>
  </div>;
}

type UserAction = "edit" | "reset" | "activate" | "deactivate";

function UserActions({ user, isSelf, select }: { user: User; isSelf: boolean; select: (action: UserAction) => void }) {
  const { t } = useLanguage();
  const id = useId();
  const anchor = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const canManageAccess = !isSelf && user.status !== "invited";
  const label = t("Aksi untuk " + user.name, "Actions for " + user.name);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event.target instanceof Node && menu.current?.contains(event.target)) return;
      menu.current?.hidePopover();
    };
    window.addEventListener("resize", close);
    document.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("resize", close);
      document.removeEventListener("scroll", close, true);
    };
  }, [open]);

  function show(last = false) {
    const element = menu.current;
    const trigger = anchor.current;
    if (!element || !trigger || element.matches(":popover-open")) return;
    element.showPopover({ source: trigger });
    const rect = trigger.getBoundingClientRect();
    const width = element.offsetWidth;
    const height = element.offsetHeight;
    element.style.left = Math.max(8, Math.min(rect.right - width, document.documentElement.clientWidth - width - 8)) + "px";
    const below = rect.bottom + 5;
    const above = rect.top - height - 5;
    element.style.top = Math.max(8, below + height <= window.innerHeight - 8 ? below : above) + "px";
    const buttons = element.querySelectorAll("button");
    buttons[last ? buttons.length - 1 : 0]?.focus({ preventScroll: true });
  }

  function hide(restore = false) {
    menu.current?.hidePopover();
    if (restore) anchor.current?.focus({ preventScroll: true });
  }

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    const buttons = [...event.currentTarget.querySelectorAll("button")];
    const index = buttons.findIndex(button => button === document.activeElement);
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      hide(true);
      return;
    }
    if (event.key === "Tab") {
      hide(true);
      return;
    }
    const next = { ArrowUp: (index + buttons.length - 1) % buttons.length, ArrowDown: (index + 1) % buttons.length, Home: 0, End: buttons.length - 1 }[event.key];
    if (next !== undefined) {
      event.preventDefault();
      buttons[next]?.focus({ preventScroll: true });
    }
  }

  function item(action: UserAction, title: string, icon: string) {
    return <button type="button" role="menuitem" tabIndex={-1} data-action={action}><Icon path={icon} size={15} />{title}</button>;
  }

  return <>
    <button ref={anchor} type="button" className="cms-user-menu-trigger" aria-label={label} title={label}
      aria-haspopup="menu" aria-expanded={open} aria-controls={id}
      onClick={() => menu.current?.matches(":popover-open") ? hide() : show()}
      onKeyDown={event => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          show(event.key === "ArrowUp");
        }
      }}><Icon path={icons.more} size={20} /></button>
    <div ref={menu} id={id} popover="auto" role="menu" aria-label={label} className="cms-user-menu"
      onToggle={event => setOpen(event.currentTarget.matches(":popover-open"))} onKeyDown={handleKeys}
      onClick={event => {
        const action = event.target instanceof Element
          ? event.target.closest<HTMLButtonElement>("button")?.dataset.action as UserAction | undefined
          : undefined;
        if (action) { hide(true); select(action); }
      }}>
      {item("edit", t("Edit pengguna", "Edit user"), icons.edit)}
      {canManageAccess && <>
        {item("reset", t("Atur ulang kata sandi", "Reset password"), icons.key)}
        <div role="separator" />
        {user.status === "active"
          ? item("deactivate", t("Nonaktifkan pengguna", "Deactivate user"), icons.inactive)
          : item("activate", t("Aktifkan pengguna", "Activate user"), icons.active)}
      </>}
    </div>
  </>;
}

function RoleCards({ role, disabled }: { role: User["role"]; disabled: boolean }) {
  const { t } = useLanguage();
  return <fieldset className="cms-user-roles" disabled={disabled}>
    <legend>{t("Peran", "Role")}</legend>
    <div>
      {([
        { value: "admin", icon: icons.admin, description: t("Akses penuh ke CMS", "Full CMS access") },
        { value: "editor", icon: icons.edit, description: t("Kelola konten website", "Manage website content") },
      ] as const).map(option => <label key={option.value} className="cms-composite-field">
        <input type="radio" name="role" value={option.value} defaultChecked={option.value === role} />
        <Icon path={option.icon} size={17} />
        <span><strong>{roleLabel(option.value, t)}</strong><small>{option.description}</small></span>
      </label>)}
    </div>
  </fieldset>;
}

function UserForm({ dialog, self, close, complete }: { dialog: UserDialog; self: User; close: () => void; complete: (message: string) => void }) {
  const { t } = useLanguage();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const locked = useRef(false);
  const { action } = dialog;
  const user = dialog.action === "create" ? undefined : dialog.user;
  const isSelf = self.id === user?.id;
  const path = "admin/users" + (user ? "/" + encodeURIComponent(user.id) : "");
  const copy = {
    create: [t("Tambah pengguna", "Add user"), t("Buat akun baru untuk anggota tim TERANG.", "Create a new account for a TERANG team member."), t("Buat pengguna", "Create user"), t("Pengguna aktif dibuat.", "Active user created.")],
    edit: [t("Edit pengguna", "Edit user"), t("Perbarui informasi pengguna.", "Update user information."), t("Simpan perubahan", "Save changes"), t("Informasi pengguna diperbarui.", "User information updated.")],
    reset: [t("Atur ulang kata sandi", "Reset password"), t("Tetapkan kata sandi baru untuk pengguna ini.", "Set a new password for this user."), t("Atur ulang kata sandi", "Reset password"), t("Kata sandi diatur ulang dan sesi pengguna dicabut.", "Password reset and user sessions revoked.")],
    activate: [t("Aktifkan pengguna?", "Activate user?"), t("Pengguna ini akan mendapatkan kembali akses ke CMS.", "This user will regain access to the CMS."), t("Aktifkan pengguna", "Activate user"), t("Pengguna diaktifkan.", "User activated.")],
  };
  const [title, description, submit, success] = copy[action];

  async function save(event: FormEvent<HTMLFormElement>, finish: () => void) {
    event.preventDefault();
    if (locked.current) return;
    setError(undefined);
    const form = event.currentTarget;
    const fields = new FormData(form);
    const name = String(fields.get("name") ?? "");
    const email = String(fields.get("email") ?? "");
    const role = fields.get("role");
    const password = String(fields.get(action === "create" ? "password" : "newPassword") ?? "");
    const issues: Record<string, string> = {};
    if ((action === "create" || action === "edit") && !name.trim()) issues.name = t("Masukkan nama lengkap.", "Enter a full name.");
    if (action === "create") {
      const input = form.elements.namedItem("email");
      if (!email || (input instanceof HTMLInputElement && input.validity.typeMismatch)) issues.email = t("Masukkan alamat email yang valid.", "Enter a valid email address.");
    }
    if (action === "create" || action === "reset") {
      const issue = passwordIssue(password, String(fields.get("confirmation") ?? ""), t);
      if (issue) issues[issue.field] = issue.message;
    }
    setErrors(issues);
    if (Object.keys(issues).length) {
      const first = Object.keys(issues)[0];
      const field = form.elements.namedItem(first === "password" && action === "reset" ? "newPassword" : first);
      if (field instanceof HTMLElement) field.focus();
      return;
    }

    locked.current = true;
    setBusy(true);
    try {
      if (action === "create") await api(path, "POST", { name, email, role, password });
      if (action === "edit") await api(path, "PATCH", { name, ...(!isSelf && role !== user?.role ? { role } : {}) });
      if (action === "reset") await api(path + "/reset-password", "POST", { newPassword: password });
      if (action === "activate") await api(path, "PATCH", { status: "active" });
      form.reset();
      finish();
    } catch (reason) {
      const emailConflict = reason instanceof CmsError && reason.code === "EMAIL_EXISTS";
      const passwordConflict = reason instanceof CmsError && reason.code === "VALIDATION_ERROR" &&
        reason.details.some(detail => detail.path === "password" || detail.path === "newPassword");
      if (emailConflict) setErrors({ email: t("Email sudah digunakan.", "This email is already in use.") });
      else if (passwordConflict) setErrors({ password: t("Kata sandi tidak boleh sama dengan email.", "The password must differ from the email address.") });
      else setError(reason);
      locked.current = false;
      setBusy(false);
    }
  }

  return <Modal title={title} description={description} className="cms-user-dialog" compactHeader closeDisabled={busy}
    animated initialFocus={action === "activate" ? ".cms-user-cancel" : ".cms-user-first"} close={close}
    onRequestClose={dismiss => { if (!locked.current) dismiss(); }}>
    {dismiss => <form method="post" noValidate className="cms-user-form" onSubmit={event => void save(event, () => dismiss(() => complete(success)))}
      onInput={event => {
        const field = event.target;
        if (!(field instanceof HTMLInputElement)) return;
        const key = field.name === "newPassword" ? "password" : field.name;
        if (errors[key] || ((key === "password" || key === "confirmation") && errors.confirmation)) {
          setErrors(current => ({ ...current, [key]: "", ...((key === "password" || key === "confirmation") ? { confirmation: "" } : {}) }));
        }
      }}>
      <div className="cms-user-form-body">
        <Feedback error={error} />
        {(action === "edit" || action === "create") && <>
          <div className="cms-user-field">
            <label htmlFor={id + "-name"}>{t("Nama lengkap", "Full name")}</label>
            <input id={id + "-name"} className="cms-user-first" name="name" required disabled={busy} defaultValue={user?.name}
              aria-invalid={errors.name ? true : undefined} aria-describedby={errors.name ? id + "-name-error" : undefined} />
            {errors.name && <small role="alert" id={id + "-name-error"} className="cms-user-field-error">{errors.name}</small>}
          </div>
          <div className="cms-user-field">
            <label htmlFor={id + "-email"}>{t("Email", "Email")}</label>
            <input id={id + "-email"} type="email" name="email" autoComplete="off" required disabled={busy}
              readOnly={action === "edit"} defaultValue={user?.email} aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? id + "-email-error" : undefined} />
            {errors.email && <small role="alert" id={id + "-email-error"} className="cms-user-field-error">{errors.email}</small>}
          </div>
          <RoleCards role={user?.role ?? "editor"} disabled={busy || isSelf} />
        </>}
        {(action === "activate" || action === "reset") && user && <div className="cms-user-record"><UserIdentity user={user} /></div>}
        {(action === "create" || action === "reset") && <>
          <InlinePasswordFields initial={action === "create"} disabled={busy} errors={errors} />
          <p className="cms-user-notice"><Icon path={icons.info} size={16} />
            {action === "create" ? t("Akun langsung aktif setelah dibuat.", "The account is active as soon as it is created.")
              : t("Sesi login pengguna ini akan dicabut setelah kata sandi diatur ulang.", "This user's existing sessions will be revoked after the reset.")}
          </p>
        </>}
      </div>
      <footer className="cms-user-form-footer">
        <button type="button" className="cms-user-cancel" disabled={busy} onClick={() => dismiss()}>{t("Batal", "Cancel")}</button>
        <PendingButton type="submit" className="cms-primary" pending={busy} pendingLabel={action === "activate" ? t("Mengaktifkan…", "Activating…") : action === "reset" ? t("Mengatur ulang…", "Resetting…") : action === "create" ? t("Membuat…", "Creating…") : t("Menyimpan…", "Saving…")}>{submit}</PendingButton>
      </footer>
    </form>}
  </Modal>;
}
