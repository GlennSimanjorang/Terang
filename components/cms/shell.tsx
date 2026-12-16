"use client";
import Link, { type LinkProps } from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import wordmark from "@/public/assets/branding/logo-wordmark.png";
import brandIcon from "@/public/assets/branding/logo-icon.png";
import { Feedback, InterfaceLanguage, Modal, labels, signOut, useLanguage } from "./core";
import type { Module, User } from "./core";
import { Icon, externalIcon, moduleIcons } from "./icons";

const groups: { id: string; en: string; modules: Module[] }[] = [
  { id: "Situs web", en: "Website", modules: ["content", "services", "projects", "gallery", "clients"] },
  { id: "Aset", en: "Assets", modules: ["media"] },
  { id: "Keuangan", en: "Finance", modules: ["invoices"] },
  { id: "Konfigurasi", en: "Configuration", modules: ["seo", "settings", "users"] },
];


const tabletRail = "(min-width: 768px) and (max-width: 1100px) and (orientation: landscape)";
const compactNavigation = "(width < 768px), (width <= 1100px) and (orientation: portrait)";
function sidebarCollapsed() {
  return localStorage.getItem("terang-sidebar") === "collapsed";
}
function subscribeSidebar(change: () => void) {
  window.addEventListener("storage", change);
  window.addEventListener("terang-sidebar-change", change);
  return () => {
    window.removeEventListener("storage", change);
    window.removeEventListener("terang-sidebar-change", change);
  };
}

function subscribeTabletRail(change: () => void) {
  const media = window.matchMedia(tabletRail);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
}

const panelIcon = "M3 5h18v14H3zM9 5v14";
export function CmsBrand({ onNavigate }: { onNavigate?: LinkProps["onNavigate"] }) {
  return <Link className="cms-brand-link" href="/cms" aria-label="TERANG" onNavigate={onNavigate}>
    <Image className="cms-brand-wordmark" src={wordmark} alt="" unoptimized />
    <Image className="cms-brand-icon" src={brandIcon} alt="" unoptimized />
  </Link>;
}

function AccountMenu({ user }: { user: User }) {
  const { t } = useLanguage();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const parts = user.name.trim().split(/\s+/);
  const initials = [parts[0], parts.length > 1 ? parts.at(-1) : undefined]
    .map(part => Array.from(part ?? "")[0] ?? "").join("").toUpperCase();
  const role = user.role === "admin" ? t("Administrator", "Administrator") : "Editor";

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: Event) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return <div className="cms-account-menu" ref={root}>
    <button type="button" ref={trigger} className="cms-account-trigger" aria-label={t("Menu akun", "Account menu") + " — " + user.name} aria-expanded={open} aria-controls="cms-profile-actions" onClick={() => setOpen(value => !value)}>
      <span className="cms-avatar" aria-hidden="true">{initials}</span>
      <span className="cms-account-identity"><strong>{user.name}</strong><small>{role}</small></span>
      <Icon path="m6 9 6 6 6-6" size={14} />
    </button>
    <div id="cms-profile-actions" className="cms-account-actions" data-open={open} inert={!open}>
      <div className="cms-compact-account-identity"><strong>{user.name}</strong><small>{role}</small></div>
      <Link href="/cms/account" onClick={() => { setOpen(false); trigger.current?.focus(); }}><Icon path={moduleIcons.account} size={18} />{t(...labels.account)}</Link>
      <button type="button" className="cms-sign-out" disabled={busy} onClick={async () => {
        setBusy(true);
        setError(undefined);
        try { await signOut(); }
        catch (reason) { setError(reason); setBusy(false); }
      }}><Icon path="M10 4H4v16h6m4-12 4 4-4 4m-5-4h11" size={18} />{t("Keluar", "Sign out")}</button>
      <Feedback error={error} />
    </div>
  </div>;
}

export function Shell({ user, children }: { user: User; children: React.ReactNode }) {
  const { t, locale } = useLanguage();
  const route = usePathname();
  const router = useRouter();
  const current = (route.split("/")[2] || "overview") as Module;
  const desktopCollapsed = useSyncExternalStore(subscribeSidebar, sidebarCollapsed, () => false);
  const tablet = useSyncExternalStore(subscribeTabletRail, () => window.matchMedia(tabletRail).matches, () => false);
  const [tabletCollapsed, setTabletCollapsed] = useState(true);
  const collapsed = tablet ? tabletCollapsed : desktopCollapsed;
  const [animateSidebar, setAnimateSidebar] = useState(false);
  const [drawerRoute, setDrawerRoute] = useState<string>();
  const mobile = drawerRoute === route;
  if (drawerRoute !== undefined && !mobile) setDrawerRoute(undefined);
  const sidebarToggle = useRef<HTMLButtonElement>(null);
  const restoreRailFocus = useRef(false);
  const [tip, setTip] = useState<{ label: string; top: number; target: HTMLAnchorElement }>();
  useEffect(() => {
    if (!mobile) {
      if (restoreRailFocus.current) {
        restoreRailFocus.current = false;
        sidebarToggle.current?.focus({ preventScroll: true });
      }
      return;
    }
    const media = window.matchMedia(compactNavigation);
    const closeOnRail = () => {
      if (media.matches) return;
      restoreRailFocus.current = true;
      setDrawerRoute(undefined);
    };
    media.addEventListener("change", closeOnRail);
    return () => media.removeEventListener("change", closeOnRail);
  }, [mobile]);
  function toggleRail() {
    setAnimateSidebar(true);
    setTip(undefined);
    if (tablet) {
      setTabletCollapsed(value => !value);
      return;
    }
    localStorage.setItem("terang-sidebar", collapsed ? "expanded" : "collapsed");
    window.dispatchEvent(new Event("terang-sidebar-change"));
  }
  function tipEvents(label: string, desktop: boolean) {
    if (!collapsed || !desktop) return {};
    const show = (event: React.SyntheticEvent<HTMLAnchorElement>) => {
      const target = event.currentTarget;
      const { top, height } = target.getBoundingClientRect();
      setTip({ label, top: top + height / 2, target });
    };
    return { onFocus: show, onMouseEnter: show, onBlur: () => setTip(undefined),
      onMouseLeave: (event: React.MouseEvent<HTMLAnchorElement>) => { if (document.activeElement !== event.currentTarget) setTip(undefined); },
      onKeyDown: (event: React.KeyboardEvent) => { if (event.key === "Escape") setTip(undefined); } };
  }
  function followScroll(event: React.UIEvent<HTMLElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    setTip(currentTip => {
      if (!currentTip || document.activeElement !== currentTip.target) return undefined;
      const { top, height } = currentTip.target.getBoundingClientRect();
      const center = top + height / 2;
      return center >= bounds.top && center <= bounds.bottom ? { ...currentTip, top: center } : undefined;
    });
  }
  function navigateAfterExit(href: string, dismiss: (afterExit: () => void) => void): LinkProps["onNavigate"] {
    return event => {
      event.preventDefault();
      dismiss(() => {
        setDrawerRoute(undefined);
        router.push(href);
      });
    };
  }
  function navigation(desktop: boolean, onDrawerNavigate?: (href: string) => LinkProps["onNavigate"]) {
    const viewWebsite = t("Buka situs", "View website");
    const nav = (module: Module) => {
      const [id, en] = labels[module];
      const label = t(id, en);
      const href = module === "overview" ? "/cms" : "/cms/" + module;
      return <Link key={module} href={href}
        aria-current={current === module ? "page" : undefined} aria-label={label} {...tipEvents(label, desktop)}
        onNavigate={onDrawerNavigate ? onDrawerNavigate(href) : () => setTip(undefined)}><Icon path={moduleIcons[module]} /><span>{label}</span></Link>;
    };
    return <nav id={desktop ? "cms-navigation" : "cms-mobile-navigation"} className="cms-navigation"
      onScroll={desktop ? followScroll : undefined} aria-label={t("Navigasi utama", "Main navigation")}>
      {nav("overview")}
      {groups.map(group => {
        const visible = group.modules.filter(module => user.role === "admin" || !["settings", "users", "invoices"].includes(module));
        return visible.length ? <div key={group.en}><p>{t(group.id, group.en)}</p>{visible.map(nav)}</div> : null;
      })}
      <div className="cms-nav-bottom">{nav("account")}<a href={"/" + locale} target="_blank" rel="noreferrer" aria-label={viewWebsite} {...tipEvents(viewWebsite, desktop)}><Icon path={externalIcon} /><span>{viewWebsite}</span></a></div>
    </nav>;
  }
  const railLabel = collapsed ? t("Perluas navigasi", "Expand sidebar") : t("Ciutkan navigasi", "Collapse sidebar");
  return <div className={"cms-shell" + (collapsed ? " cms-rail" : "")} data-animate-sidebar={animateSidebar}>
    <a className="cms-skip" href="#cms-main">{t("Lewati ke konten", "Skip to content")}</a>
    <aside className="cms-sidebar"><div className="cms-rail-brand"><CmsBrand /></div>
      {navigation(true)}
    </aside>
    {collapsed && tip && <span className="cms-sidebar-tip" aria-hidden="true" style={{ top: tip.top }}>{tip.label}</span>}
    {mobile && <Modal title={t("Navigasi", "Navigation")} close={() => setDrawerRoute(undefined)} drawer
      className="cms-mobile-drawer" compactHeader initialFocus=".cms-dialog-head button"
      headerTitle={dismiss => <CmsBrand onNavigate={navigateAfterExit("/cms", dismiss)} />}>
      {dismiss => navigation(false, href => navigateAfterExit(href, dismiss))}
    </Modal>}
    <div className="cms-workspace">
      <header className="cms-topbar">
        <div className="cms-topbar-nav">
          <button ref={sidebarToggle} className="cms-icon-button cms-sidebar-toggle" type="button" onClick={toggleRail} aria-label={railLabel} title={railLabel} aria-expanded={!collapsed} aria-controls="cms-navigation"><Icon path={panelIcon + (collapsed ? "M13 9l3 3-3 3" : "M16 9l-3 3 3 3")} size={18} /></button>
          <button type="button" className="cms-icon-button cms-mobile-toggle" onClick={() => setDrawerRoute(route)}
            aria-label={t("Buka navigasi", "Open navigation")} aria-haspopup="dialog" aria-expanded={mobile}
            aria-controls={mobile ? "cms-mobile-navigation" : undefined}><Icon path="M4 6h16M4 12h16M4 18h16" /></button>
          <div className="cms-mobile-brand"><CmsBrand /></div>
        </div>
        <span className="cms-breadcrumb"><span>CMS</span>{" "}<span aria-hidden="true">/</span>{labels[current] && t(labels[current][0], labels[current][1])}</span>
        <div className="cms-topbar-actions"><InterfaceLanguage /><AccountMenu key={route} user={user} /></div>
      </header>
      <main id="cms-main" className="cms-main" tabIndex={-1}>{children}</main>
    </div>
  </div>;
}
