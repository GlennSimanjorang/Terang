import { HeroMedia } from "@/sections/HeroMedia";
import { HeroHeading } from "./HeroHeading";
import type { getDictionary } from "@/lib/i18n";
import type { Locale } from "@/types/i18n";

type HeroProps = Readonly<{
  locale: Locale;
  content: ReturnType<typeof getDictionary>["hero"];
  heading?: (string | undefined)[];
  imageUrl?: string | null;
}>;

export function Hero({ locale, content, heading, imageUrl }: HeroProps) {
  return (
    <section className={`hero hero--${locale}`} aria-labelledby="hero-title">
      <div className="hero__layout">
        <p className="hero__eyebrow">{content.eyebrow}</p>
        <span className="hero__media-label">{content.mediaLabel}</span>

        <HeroMedia
          imageUrl={imageUrl}
          imageAlt={content.imageAlt}
          annotationDesktop={content.annotationDesktop}
          annotationTablet={content.annotationTablet}
          annotationMobile={content.annotationMobile}
        />

        <p className="hero__caption hero__caption--desktop">{content.captionDesktop}</p>
        <div className="hero__copy">
          <HeroHeading heading={heading} />
          <p className="hero__body hero__body--desktop">{content.bodyDesktop}</p>
          <p className="hero__body hero__body--responsive">{content.bodyResponsive}</p>
          <div className="hero__actions">
            <a className="hero__button hero__button--primary" href="#work">
              {content.workCta}
            </a>
            <a className="hero__button hero__button--secondary" href="#contact">
              {content.contactCta}
            </a>
          </div>
          <a className="hero__scroll" href="#introduction">
            {content.scrollCue}
          </a>
        </div>
        <p className="hero__caption hero__caption--responsive">{content.captionResponsive}</p>
        <span className="hero__bottom-rule" aria-hidden="true" />
      </div>
    </section>
  );
}
