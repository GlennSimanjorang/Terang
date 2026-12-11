import { LogoMarquee, type MarqueeLogo } from "@/components/ui/LogoMarquee";
import type { getDictionary } from "@/lib/i18n";
import type { Locale } from "@/types/i18n";

type ClientsTrustProps = Readonly<{
  locale: Locale;
  content: ReturnType<typeof getDictionary>["clientsTrust"];
  logos?: MarqueeLogo[];
}>;

// These are illustrative demo marks only. They do not imply a client or partner relationship.
const demoLogos = [
  { name: "Metallica", src: "/assets/demo-logos/metallica.png", alt: "Metallica logo", width: 124 },
  { name: "Linkin Park", src: "/assets/demo-logos/linkin-park.png", alt: "Linkin Park logo", width: 250 },
  { name: "Coldplay", src: "/assets/demo-logos/coldplay.png", alt: "Coldplay logo", width: 188 },
  { name: "The Beatles", src: "/assets/demo-logos/beatles.png", alt: "The Beatles logo", width: 94 },
  { name: "Nirvana", src: "/assets/demo-logos/nirvana.svg", alt: "Nirvana logo", width: 120 },
  { name: "Nike", src: "/assets/demo-logos/nike.svg", alt: "Nike logo", width: 84 },
  { name: "Adidas", src: "/assets/demo-logos/adidas.svg", alt: "Adidas logo", width: 66 },
  { name: "Apple", src: "/assets/demo-logos/apple.svg", alt: "Apple logo", width: 42 },
  { name: "Spotify", src: "/assets/demo-logos/spotify.svg", alt: "Spotify logo", width: 108 },
  { name: "Sony", src: "/assets/demo-logos/sony.svg", alt: "Sony logo", width: 128 },
  { name: "Netflix", src: "/assets/demo-logos/netflix.svg", alt: "Netflix logo", width: 104 },
  { name: "Coca-Cola", src: "/assets/demo-logos/coca-cola.svg", alt: "Coca-Cola logo", width: 120 },
] as const;

export function ClientsTrust({ locale, content, logos = [...demoLogos] }: ClientsTrustProps) {
  const pivot = Math.ceil(logos.length / 2);
  const alternateLogos = [...logos.slice(pivot), ...logos.slice(0, pivot)];

  return (
    <section
      id="clients-trust"
      className={`clients-trust clients-trust--${locale}`}
      aria-labelledby="clients-trust-heading"
    >
      <div className="clients-trust__inner">
        <p className="clients-trust__eyebrow">{content.eyebrow}</p>
        <h2 className="clients-trust__heading" id="clients-trust-heading">{content.heading}</h2>
        <p className="clients-trust__introduction">{content.introduction}</p>
        <p className="clients-trust__logos-label">{content.logosLabel}</p>
        <div className="clients-trust__divider" aria-hidden="true" />
      </div>

      <div className="clients-trust__logos" aria-label={content.logosLabel}>
        <LogoMarquee
          logos={logos}
          direction="left"
          duration="35s"
          ariaLabel={`${content.logosLabel} moving left`}
        />
        <LogoMarquee
          logos={alternateLogos}
          direction="right"
          duration="43s"
          ariaLabel={`${content.logosLabel} moving right`}
        />
      </div>
    </section>
  );
}
