"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";

export type MarqueeLogo = Readonly<{
  name: string;
  src?: string;
  alt?: string;
  width?: number;
}>;

type LogoMarqueeProps = Readonly<{
  logos: readonly MarqueeLogo[];
  direction: "left" | "right";
  duration: string;
  ariaLabel: string;
  logoWidth?: string;
  logoHeight?: string;
  gap?: string;
  pauseOnHover?: boolean;
}>;

type MarqueeStyles = CSSProperties & {
  "--marquee-duration": string;
  "--marquee-cycle-shift": string;
  "--logo-width"?: string;
  "--logo-height"?: string;
  "--logo-gap"?: string;
};

export function LogoMarquee({
  logos,
  direction,
  duration,
  ariaLabel,
  logoWidth,
  logoHeight,
  gap,
  pauseOnHover = true,
}: LogoMarqueeProps) {
  const marqueeRef = useRef<HTMLDivElement>(null);
  const [copyCount, setCopyCount] = useState(6);
  const styles: MarqueeStyles = {
    "--marquee-duration": duration,
    "--marquee-cycle-shift": `${-100 / copyCount}%`,
    ...(logoWidth ? { "--logo-width": logoWidth } : {}),
    ...(logoHeight ? { "--logo-height": logoHeight } : {}),
    ...(gap ? { "--logo-gap": gap } : {}),
  };

  useEffect(() => {
    const marquee = marqueeRef.current;
    const viewport = marquee?.querySelector<HTMLElement>(".logo-marquee__viewport");
    const sequence = marquee?.querySelector<HTMLElement>(".logo-marquee__sequence--primary");
    if (!viewport || !sequence) return;

    const updateCopies = () => {
      const sequenceWidth = sequence.getBoundingClientRect().width;
      if (!sequenceWidth) return;
      const requiredCopies = Math.max(2, Math.ceil(viewport.clientWidth / sequenceWidth) + 1);
      setCopyCount((current) => (current === requiredCopies ? current : requiredCopies));
    };

    const resizeObserver = new ResizeObserver(updateCopies);
    resizeObserver.observe(viewport);
    resizeObserver.observe(sequence);
    updateCopies();

    return () => resizeObserver.disconnect();
  }, []);

  const renderLogos = (copyIndex: number) => (
    <div
      key={copyIndex}
      className={`logo-marquee__sequence ${copyIndex === 0 ? "logo-marquee__sequence--primary" : "logo-marquee__sequence--duplicate"}`}
      aria-hidden={copyIndex === 0 ? undefined : true}
      inert={copyIndex === 0 ? undefined : true}
    >
      {logos.map((logo, index) => (
        <div
          className={`clients-trust__logo-placeholder${logo.src ? " clients-trust__logo-placeholder--image" : ""}`}
          style={logo.width ? { width: `${logo.width}px`, flexBasis: `${logo.width}px` } : undefined}
          key={`${logo.src ?? logo.name}-${index}`}
        >
          {logo.src ? (
            <span className="clients-trust__logo-image-frame">
              <Image
                className="clients-trust__logo-image"
                src={logo.src}
                unoptimized={!logo.src.startsWith("/assets/")}
                alt={copyIndex === 0 ? (logo.alt ?? logo.name) : ""}
                fill
                sizes={logo.width ? `${logo.width}px` : "180px"}
              />
            </span>
          ) : (
            <span>{logo.name}</span>
          )}
        </div>
      ))}
    </div>
  );

  return (
    <div
      ref={marqueeRef}
      className={`logo-marquee logo-marquee--${direction}${pauseOnHover ? " logo-marquee--pause-on-hover" : ""}`}
      style={styles}
      role="group"
      aria-label={ariaLabel}
    >
      <div className="logo-marquee__viewport">
        <div className="logo-marquee__track">
          {Array.from({ length: copyCount }, (_, index) => renderLogos(index))}
        </div>
      </div>
    </div>
  );
}
