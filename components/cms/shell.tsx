"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import wordmark from "@/public/assets/branding/logo-wordmark.png";
import brandIcon from "@/public/assets/branding/logo-icon.png";
import { Feedback, InterfaceLanguage, Modal, labels, signOut, useLanguage } from "./core";
import type { Module, User } from "./core";
import { Icon, externalIcon, moduleIcons } from "./icons";

const groups: { id: string; en: string; modules: Module[] }[] = [
  { id: "Situs web", en: "Website", modules: ["content", "services", "projects", "gallery", "clients"] },
  { id: "Aset", en: "Assets", modules: ["media"] },
  { id: "Konfigurasi", en: "Configuration", modules: ["seo", "settings", "users"] },
];


const tabletWidth = "(min-width: 768px) and (max-width: 1100px)";
function sidebarCollapsed() {
  const preference = localStorage.getItem("terang-sidebar");
  return preference ? preference === "collapsed" : window.matchMedia(tabletWidth).matches;
}
function subscribeSidebar(change: () => void) {
  const media = window.matchMedia(tabletWidth);
  media.addEventListener("change", change);
  window.addEventListener("storage", change);
  window.addEventListener("terang-sidebar-change", change);
  return () => {
    media.removeEventListener("change", change);
    window.removeEventListener("storage", change);
    window.removeEventListener("terang-sidebar-change", change);
  };
}

const panelIcon = "M3 5h18v14H3zM9 5v14";
export function CmsBrand() {
  return <Link className="cms-brand-link" href="/cms" aria-label="TERANG">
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
      <span className="cms-account-identity"><strong>{user.name}</strong><small>{user.role === "admin" ? t("Administrator", "Administrator") : "Editor"}</small></span>
      <Icon path="m6 9 6 6 6-6" size={14} />
    </button>
    <div id="cms-profile-actions" className="cms-account-actions" data-open={open} inert={!open}>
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
  const current = (route.split("/")[2] || "overview") as Module;
  const collapsed = useSyncExternalStore(subscribeSidebar, sidebarCollapsed, () => false);
  const [animateSidebar, setAnimateSidebar] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [tip, setTip] = useState<{ label: string; top: number; target: HTMLAnchorElement }>();
  function toggleRail() {
    setAnimateSidebar(true);
    setTip(undefined);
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
  function navigation(desktop: boolean) {
    const viewWebsite = t("Buka situs", "View website");
    const nav = (module: Module) => {
      const [id, en] = labels[module];
      const label = t(id, en);
      return <Link key={module} href={module === "overview" ? "/cms" : "/cms/" + module}
        aria-current={current === module ? "page" : undefined} aria-label={label} {...tipEvents(label, desktop)}
        onClick={() => { setTip(undefined); setMobile(false); }}><Icon path={moduleIcons[module]} /><span>{label}</span></Link>;
    };
    return <nav id={desktop ? "cms-navigation" : undefined} className="cms-navigation" onScroll={event => {
      const bounds = event.currentTarget.getBoundingClientRect();
      setTip(currentTip => {
        if (!currentTip || document.activeElement !== currentTip.target) return undefined;
        const { top, height } = currentTip.target.getBoundingClientRect();
        const center = top + height / 2;
        return center >= bounds.top && center <= bounds.bottom ? { ...currentTip, top: center } : undefined;
      });
    }} aria-label={t("Navigasi utama", "Main navigation")}>
      {nav("overview")}
      {groups.map(group => <div key={group.en}><p>{t(group.id, group.en)}</p>{group.modules.filter(module => user.role === "admin" || !["settings", "users"].includes(module)).map(nav)}</div>)}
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
    {mobile && <Modal title={t("Navigasi", "Navigation")} close={() => setMobile(false)} drawer><div className="cms-mobile-nav"><CmsBrand />{navigation(false)}</div></Modal>}
    <div className="cms-workspace">
      <header className="cms-topbar">
        <div className="cms-topbar-nav">
          <button className="cms-icon-button cms-sidebar-toggle" type="button" onClick={toggleRail} aria-label={railLabel} title={railLabel} aria-expanded={!collapsed} aria-controls="cms-navigation"><Icon path={panelIcon + (collapsed ? "M13 9l3 3-3 3" : "M16 9l-3 3 3 3")} size={18} /></button>
        <button type="button" className="cms-icon-button cms-mobile-toggle" onClick={() => setMobile(true)} aria-label={t("Buka navigasi", "Open navigation")}><Icon path="M4 6h16M4 12h16M4 18h16" /></button>
        </div>
        <span className="cms-breadcrumb"><span>CMS</span>{" "}<span aria-hidden="true">/</span>{labels[current] && t(labels[current][0], labels[current][1])}</span>
        <div className="cms-topbar-actions"><InterfaceLanguage /><AccountMenu key={route} user={user} /></div>
      </header>
      <main id="cms-main" className="cms-main">{children}</main>
    </div>
  </div>;
}
