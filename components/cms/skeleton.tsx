"use client";

import type { CSSProperties, ReactNode } from "react";
import { useLanguage } from "./core";

export function SkeletonBlock({ width, height, className = "" }: {
  width?: string | number; height?: string | number; className?: string;
}) {
  return <span className={"cms-skel-block " + className} style={{ width, height }} aria-hidden="true" />;
}

export function LoadingStatus({ visible = false, id = "Memuat…", en = "Loading…" }: {
  visible?: boolean; id?: string; en?: string;
}) {
  const { t } = useLanguage();
  return <span className={visible ? "cms-skel-feedback" : "cms-skel-sr"} role="status">{t(id, en)}</span>;
}

function SkeletonRegion({ kind, className, collection, children }: {
  kind: string; className?: string; collection?: string; children: ReactNode;
}) {
  return <><LoadingStatus /><div className={className} data-skeleton={kind} data-collection={collection} aria-busy="true" aria-hidden="true">{children}</div></>;
}

function Lines({ widths = ["58%", "82%"] }: { widths?: string[] }) {
  return <div className="cms-skel-lines">{widths.map((width, index) => <SkeletonBlock key={index} width={width} />)}</div>;
}

function Repeat({ count, children }: { count: number; children: (index: number) => ReactNode }) {
  return Array.from({ length: count }, (_, index) => children(index));
}

function Field({ height = 42 }: { height?: number }) {
  return <div className="cms-skel-lines"><SkeletonBlock width="36%" /><SkeletonBlock height={height} /></div>;
}

function Card({ className, children }: { className: string; children: ReactNode }) {
  return <section className={className}><header className="cms-skel-card-head"><SkeletonBlock width={28} height={28} /><Lines /></header>{children}</section>;
}

export function CollectionSkeleton({ kind }: { kind: "services" | "projects" | "gallery" | "clients" | "picker" }) {
  const visual = kind === "services" || kind === "projects";
  const picker = kind === "picker";
  return <SkeletonRegion kind={kind} collection={kind} className={picker ? "cms-grid" : visual ? "cms-visual-collection-grid" : "cms-gallery-grid cms-collection-grid"}>
    <Repeat count={visual ? 4 : 6}>{index => picker
      ? <div className="cms-panel cms-skel-lines" key={index}><SkeletonBlock className="cms-image" /><Lines /></div>
      : <article className={visual ? "cms-visual-card" : "cms-gallery-card"} key={index}>
        <div className={visual ? "cms-visual-card-image" : "cms-gallery-card-image"}><SkeletonBlock className="cms-skel-fill" /></div>
        <div className={(visual ? "cms-visual-card-body" : "cms-gallery-card-content") + " cms-skel-card-body"}>
          {visual && <SkeletonBlock width="22%" />}
          <SkeletonBlock width={index % 2 ? "58%" : "76%"} height={16} />
          <SkeletonBlock width={visual ? "92%" : "34%"} />
          <footer className="cms-skel-card-foot"><SkeletonBlock width={22} /><SkeletonBlock width={visual ? 60 : 52} height={28} /></footer>
        </div>
      </article>}
    </Repeat>
  </SkeletonRegion>;
}

export function AssetSkeleton({ list = false }: { list?: boolean }) {
  return <><LoadingStatus /><div className="cms-asset-grid" data-list={list} data-skeleton="media" aria-busy="true" aria-hidden="true">
    <Repeat count={list ? 5 : 8}>{index => <article className="cms-asset-card" key={index}>
      <div className="cms-asset-cover"><SkeletonBlock className="cms-skel-fill" /></div>
      <div className="cms-asset-name"><Lines widths={["72%", "48%"]} /></div>
      <div className="cms-asset-card-foot"><SkeletonBlock width="30%" /><SkeletonBlock width={48} height={24} /></div>
    </article>}</Repeat>
  </div></>;
}

export function EditorSkeleton({ groupCount = 3 }: { groupCount?: number }) {
  return <SkeletonRegion kind="editor" className="cms-content-form">
    <header><Lines widths={["45%", "26%"]} /></header>
    <div className="cms-skel-editor-body">
      <div className="cms-content-group cms-skel-editor-group"><SkeletonBlock width="52%" height={20} /><Field /><Field height={80} /></div>
      <Repeat count={Math.max(0, groupCount - 1)}>{index => <div key={index} className="cms-content-group cms-skel-editor-group"><SkeletonBlock width="58%" height={20} /></div>}</Repeat>
    </div>
  </SkeletonRegion>;
}

export function PreviewSkeleton() {
  return <SkeletonRegion kind="preview" className="cms-skel-browser">
    <div className="cms-skel-card-foot"><SkeletonBlock width="24%" /><SkeletonBlock width="36%" /></div>
    <SkeletonBlock className="cms-skel-browser-image" />
    <Lines widths={["40%", "67%"]} />
  </SkeletonRegion>;
}

export function SeoSkeleton() {
  return <SkeletonRegion kind="seo" className="cms-seo-workspace">
    <div className="cms-seo-column">
      <Card className="cms-seo-card"><Field /><Field height={92} /></Card>
      <Card className="cms-seo-card"><Field /><Field height={72} /><SkeletonBlock className="cms-seo-image cms-seo-edit-image" /></Card>
    </div>
    <div className="cms-seo-column">
      <Card className="cms-seo-card"><div className="cms-seo-search-result"><Lines widths={["38%", "75%", "94%", "66%"]} /></div></Card>
      <Card className="cms-seo-card"><div className="cms-seo-social-result"><SkeletonBlock className="cms-seo-image cms-seo-social-image" /><div className="cms-seo-social-text"><Lines /></div></div></Card>
      <Card className="cms-seo-card"><Lines widths={["71%", "84%", "68%", "77%"]} /></Card>
    </div>
  </SkeletonRegion>;
}

export function SettingsSkeleton() {
  return <SkeletonRegion kind="settings" className="cms-settings-form cms-skel-stack">
    <Card className="cms-settings-card"><div className="cms-settings-pair"><Field /><Field /></div></Card>
    <Card className="cms-settings-card"><div className="cms-settings-number"><Field /><Lines widths={["80%"]} /></div>
      <div className="cms-settings-message"><Field height={103} /></div></Card>
    <Card className="cms-settings-card"><div className="cms-settings-social"><div className="cms-settings-pair"><Field /><Field /></div><Field /></div></Card>
  </SkeletonRegion>;
}

export function UsersSkeleton() {
  return <SkeletonRegion kind="users" className="cms-users-list">
    <table className="cms-users-table">
      <thead><tr><Repeat count={4}>{index => <th key={index}><SkeletonBlock width="54%" /></th>}</Repeat></tr></thead>
      <tbody><Repeat count={5}>{index => <tr key={index}>
        <td><div className="cms-user-identity"><SkeletonBlock className="cms-user-avatar cms-skel-avatar" /><Lines /></div></td>
        <td><SkeletonBlock width="70%" /></td><td><SkeletonBlock width="60%" /></td>
        <td><SkeletonBlock className="cms-skel-table-action" width={24} height={24} /></td>
      </tr>}</Repeat></tbody>
    </table>
    <footer className="cms-users-list-footer"><SkeletonBlock width="36%" /></footer>
  </SkeletonRegion>;
}

export function UserSummarySkeleton() {
  return <dl className="cms-users-summary" aria-hidden="true">
    <Repeat count={3}>{index => <div key={index}>
      <dt><SkeletonBlock width="66%" /></dt><dd><SkeletonBlock width={34} height="1.06em" /></dd>
    </div>}</Repeat>
  </dl>;
}

export function AccountSkeleton() {
  return <SkeletonRegion kind="account" className="cms-account-grid">
    <Card className="cms-settings-card cms-account-profile">
      <div className="cms-account-profile-identity cms-skel-account-identity">
        <SkeletonBlock className="cms-skel-avatar" width={68} height={68} />
        <SkeletonBlock width="52%" height={16} /><SkeletonBlock width="62%" /><SkeletonBlock width={76} height={20} />
      </div>
      <div className="cms-account-status"><SkeletonBlock width="30%" /><SkeletonBlock width="18%" /></div>
    </Card>
    <Card className="cms-settings-card cms-account-security">
      <div className="cms-account-passwords"><Field /><Field /><Field /></div>
      <SkeletonBlock height={36} />
      <div className="cms-account-security-actions"><SkeletonBlock width={124} height={40} /></div>
    </Card>
    <Card className="cms-settings-card cms-account-sessions">
      <Repeat count={2}>{index => <div className="cms-account-session" key={index}><Lines /><SkeletonBlock width={90} height={36} /></div>}</Repeat>
    </Card>
  </SkeletonRegion>;
}

export function ContentOverviewSkeleton() {
  return <SkeletonRegion kind="content" className="cms-content-grid">
    <Repeat count={6}>{index => <div className="cms-content-card" key={index}><SkeletonBlock width={36} height={36} /><Lines widths={["58%", "84%", "73%"]} /></div>}</Repeat>
  </SkeletonRegion>;
}

export function DashboardSkeleton() {
  return <SkeletonRegion kind="dashboard" className="cms-overview">
    <div className="cms-overview-grid"><Repeat count={4}>{index => <div className="cms-overview-card cms-overview-metric" key={index}><Lines widths={["63%"]} /><SkeletonBlock width={54} height={40} /><Lines widths={["45%"]} /></div>}</Repeat></div>
    <div className="cms-overview-middle">{["publication", "sections"].map(key => <div className="cms-overview-card cms-overview-panel cms-skel-stack" key={key}>
      <Lines widths={["43%", "68%"]} /><Lines widths={["69%", "72%", "57%"]} />
    </div>)}</div>
    <div className="cms-overview-grid"><Repeat count={4}>{index => <div className="cms-overview-card cms-overview-metric" key={index}><SkeletonBlock width={34} height={34} /><Lines /></div>}</Repeat></div>
  </SkeletonRegion>;
}

export function RouteEditorSkeleton() {
  return <div className="cms-content-split" data-view="form"
    style={{ "--content-form-track": "40fr", "--content-preview-track": "60fr" } as CSSProperties}>
    <div className="cms-content-form-slot"><EditorSkeleton /></div>
    <div aria-hidden="true" />
    <div className="cms-content-preview-slot"><div className="cms-section-preview"><PreviewSkeleton /></div></div>
  </div>;
}

export function TableSkeleton({ columns = 6, rows = 5 }: { columns?: number; rows?: number }) {
  return <SkeletonRegion kind="table" className="cms-table">
    <table>
      <thead><tr><Repeat count={columns}>{index => <th key={index}><SkeletonBlock width="62%" /></th>}</Repeat></tr></thead>
      <tbody><Repeat count={rows}>{rIdx => <tr key={rIdx}>
        <Repeat count={columns}>{cIdx => <td key={cIdx}><SkeletonBlock width={cIdx === 0 ? "78%" : "64%"} /></td>}</Repeat>
      </tr>}</Repeat></tbody>
    </table>
  </SkeletonRegion>;
}
