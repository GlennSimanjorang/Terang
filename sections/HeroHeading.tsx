"use client";

import { Fragment, useLayoutEffect, useRef } from "react";

const defaultLines = ["WE SHAPE", "THE LIGHT."];

export function HeroHeading({ heading }: { heading?: (string | undefined)[] }) {
  const title = useRef<HTMLHeadingElement>(null);
  const lines = defaultLines.map((fallback, index) => heading?.[index] || fallback);
  const [first, second] = lines;

  useLayoutEffect(() => {
    const custom = title.current?.querySelectorAll<HTMLElement>("[data-fit-title]");
    if (!custom?.length) return;
    const fit = () => {
      for (const text of custom) {
        const available = text.parentElement?.clientWidth ?? 0;
        if (available && text.offsetWidth) {
          text.style.transform = `scale(${Math.min(1, available / text.offsetWidth)})`;
        }
      }
    };
    const observer = new ResizeObserver(fit);
    observer.observe(title.current!);
    for (const text of custom) observer.observe(text);
    fit();
    return () => observer.disconnect();
  }, [first, second]);

  return <h1 ref={title} className="hero__title" id="hero-title">
    {lines.map((line, index) => {
      const words = line.split(/ +(.*)/, 2).filter(Boolean).map((word, part) =>
        <Fragment key={part}>{part > 0 && " "}<span className="hero__word">{word}</span></Fragment>);
      const custom = line !== defaultLines[index];
      return <span className="hero__title-line" key={index} style={custom ? { overflowX: "clip" } : undefined}>{!custom ? words :
        <span data-fit-title="" style={{ display: "inline-block", transformOrigin: "left center" }}>{words}</span>}</span>;
    })}
  </h1>;
}
