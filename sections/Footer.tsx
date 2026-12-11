import Image from "next/image";
import Link from "next/link";
import logoWordmark from "@/public/assets/branding/logo-wordmark.png";
import { LanguageSwitcher } from "@/components/navigation/LanguageSwitcher";
import type { getDictionary } from "@/lib/i18n";
import type { Locale } from "@/types/i18n";

type FooterProps = Readonly<{
  locale: Locale;
  dictionary: ReturnType<typeof getDictionary>;
  settings?: { navigation?: { id?: string; label?: string }[]; contact: { email: string; phone: string; whatsappUrl: string }; socialLinks: { url: string; label: string }[] };
}>;

const footerDestinations = ["work", "services", "about", "contact"] as const;
const footerContact = {
  email: "Workboxradio@gmail.com",
  phone: "+62 813-1863-5758",
  whatsapp: "https://wa.me/6281318635758",
  instagram: "@officialtele.id",
  instagramUrl: "https://www.instagram.com/officialtele.id/",
} as const;

export function Footer({ locale, dictionary, settings }: FooterProps) {
  const content = dictionary.footer;
  const contact = settings?.contact;
  const socials = settings?.socialLinks ?? [{ url: footerContact.instagramUrl, label: footerContact.instagram }];
  const navigation = settings?.navigation ?? footerDestinations.map((id, index) => ({ id, label: content.navigation[index] }));

  return (
    <footer className={`site-footer site-footer--${locale}`}>
      <div className="site-footer__inner">
        <div className="site-footer__top-row">
          <Link className="brand-link site-footer__wordmark" href={`/${locale}`} aria-label={`TERANG — ${dictionary.homeLabel}`}>
            <Image src={logoWordmark} alt="" unoptimized />
          </Link>
          <nav className="site-footer__navigation" aria-label={content.navigationLabel}>
          {navigation.map((item, index) => (
              <a className="site-footer__text-link" href={`#${item.id ?? footerDestinations[index] ?? "contact"}`} key={index}>
                <span className="site-footer__link-label">{item.label ?? content.navigation[index]}</span>
              </a>
            ))}
          </nav>
        </div>

        <div className="site-footer__middle-row">
          <div className="site-footer__group">
            <h2 className="site-footer__label site-footer__label--accent">{content.contactTitle}</h2>
            <address className="site-footer__contact">
              <a className="site-footer__text-link" href={`mailto:${contact?.email ?? footerContact.email}`}>
                <span className="site-footer__link-label">{contact?.email ?? footerContact.email}</span>
              </a>
              <a className="site-footer__text-link" href={contact?.whatsappUrl ?? footerContact.whatsapp} target="_blank" rel="noopener noreferrer">
                <span className="site-footer__link-label">{contact?.phone ?? footerContact.phone}</span>
              </a>
            </address>
          </div>
          <div className="site-footer__group">
            <h2 className="site-footer__label">{content.socialLabel}</h2>
            {socials.filter(link => link.url.startsWith("https://")).map(link => <a key={link.url} className="site-footer__text-link" href={link.url} target="_blank" rel="noopener noreferrer">
              <span className="site-footer__link-label">{link.label}</span>
              <span className="site-footer__external-arrow" aria-hidden="true">↗</span>
            </a>)}
          </div>
          <div className="site-footer__group">
            <h2 className="site-footer__label">{dictionary.language.label}</h2>
            <LanguageSwitcher locale={locale} dictionary={dictionary} />
          </div>
        </div>

        <div className="site-footer__divider" aria-hidden="true" />

        <div className="site-footer__bottom-row">
          <p className="site-footer__copyright">{content.copyright}</p>
          <p className="site-footer__tagline">{content.tagline}</p>
        </div>
      </div>
    </footer>
  );
}
