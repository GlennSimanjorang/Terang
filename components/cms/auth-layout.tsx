"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";
import wordmark from "@/public/assets/branding/logo-wordmark.png";
import { InterfaceLanguage, useHydrated, useLanguage } from "./core";
import { Icon } from "./icons";

export function AuthLayout({ children }: { children: ReactNode }) {
  const { t } = useLanguage();
  const hydrated = useHydrated();
  const [paused, setPaused] = useState(false);
  const motionLabel = paused
    ? t("Lanjutkan animasi karya", "Resume artwork motion")
    : t("Jeda animasi karya", "Pause artwork motion");

  return <div className="cms-auth-layout">
    <div className="cms-auth-editorial" data-paused={paused}>
      <header className="cms-auth-art-header">
        <Image className="cms-auth-wordmark" src={wordmark} alt="TERANG" unoptimized />
        <span aria-hidden="true">STUDIO — 01</span>
      </header>
      <div className="cms-auth-stage" id="cms-auth-artwork" aria-hidden="true">
        <svg className="cms-auth-orbits" viewBox="0 0 680 680" focusable="false" fill="none">
          <circle cx="345" cy="337" r="303" strokeOpacity=".3" />
          <path d="M345 25v18m0 588v18M32 337h18m590 0h18" strokeOpacity=".55" />
          <path d="M555 116h16m-8-8v16M115 553h16m-8-8v16" strokeOpacity=".65" />
          <circle cx="345" cy="337" r="285" strokeOpacity=".15" strokeDasharray="2 6" />
          <g className="cms-auth-orbit cms-auth-orbit-primary">
            <g transform="translate(340 337) rotate(-35) scale(1 .53)">
              <circle r="282" vectorEffect="non-scaling-stroke" strokeOpacity=".82" />
              <g className="cms-auth-orbit-marker cms-auth-orbit-marker-primary"><circle cx="282" r="5" /></g>
            </g>
            <ellipse cx="356" cy="357" rx="256" ry="101" transform="rotate(16 356 357)" strokeOpacity=".36" />
          </g>
          <g className="cms-auth-orbit cms-auth-orbit-secondary">
            <g transform="translate(351 327) rotate(52) scale(1 .64)">
              <circle r="262" vectorEffect="non-scaling-stroke" strokeOpacity=".62" />
              <g className="cms-auth-orbit-marker cms-auth-orbit-marker-secondary"><circle cx="262" r="4" /></g>
            </g>
            <ellipse cx="328" cy="324" rx="181" ry="272" transform="rotate(28 328 324)" strokeOpacity=".27" />
          </g>
        </svg>
        <div className="cms-auth-kinetic" lang="id">
          <span>CAHAYA.</span>
          <span>MANUSIA.</span>
          <span>MOMEN.</span>
        </div>
      </div>
      <footer className="cms-auth-art-footer">
        <span aria-hidden="true">CREATIVE WORKSPACE</span>
        <button type="button" className="cms-auth-motion" aria-label={motionLabel} title={motionLabel}
          aria-controls="cms-auth-artwork" disabled={!hydrated} onClick={() => setPaused(value => !value)}>
          <Icon path={paused ? "m8 5 11 7-11 7z" : "M9 5v14m6-14v14"} size={15} />
        </button>
      </footer>
    </div>
    <div className="cms-auth-panel">
      <header className="cms-auth-panel-header">
        <Image className="cms-auth-wordmark cms-auth-mobile-brand" src={wordmark} alt="TERANG" unoptimized />
        <InterfaceLanguage />
      </header>
      <main className="cms-auth-main">{children}</main>
      <footer className="cms-auth-panel-footer">TERANG CMS</footer>
    </div>
  </div>;
}
