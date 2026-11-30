"use client";

import Image from "next/image";
import Link from "next/link";
import logoWordmark from "@/public/assets/branding/logo-wordmark.png";
import logoIcon from "@/public/assets/branding/logo-icon.png";
import type { getDictionary } from "@/lib/i18n";
import type { Locale } from "@/types/i18n";
import { DesktopNavigation } from "@/components/navigation/DesktopNavigation";
import { LanguageSwitcher } from "@/components/navigation/LanguageSwitcher";
import { MobileMenu } from "@/components/navigation/MobileMenu";
import { useActiveSection } from "@/components/navigation/useActiveSection";

type Dictionary = ReturnType<typeof getDictionary>;

type HeaderProps = Readonly<{
  locale: Locale;
  dictionary: Dictionary;
}>;

export function Header({ locale, dictionary }: HeaderProps) {
  const activeId = useActiveSection(dictionary.navigation.items);

  return (
    <header className="site-header">
      <div className="site-header__inner">
        <Link className="brand-link site-header__brand" href={`/${locale}`} aria-label={`TERANG — ${dictionary.homeLabel}`} aria-current={activeId === "home" ? "location" : undefined}>
          <Image className="site-header__wordmark" src={logoWordmark} alt="" unoptimized />
          <Image className="site-header__icon" src={logoIcon} alt="" unoptimized />
        </Link>
        <DesktopNavigation items={dictionary.navigation.items} label={dictionary.navigation.label} activeId={activeId} />
        <div className="site-header__controls">
          <LanguageSwitcher locale={locale} dictionary={dictionary} />
          <MobileMenu locale={locale} dictionary={dictionary} activeId={activeId} />
        </div>
        <a className="header-cta" href="#contact">{dictionary.headerCta}</a>
      </div>
    </header>
  );
}
