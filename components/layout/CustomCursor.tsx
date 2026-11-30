"use client";

import { useEffect, useRef } from "react";

export function CustomCursor() {
  const cursorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const cursor = cursorRef.current;
    const dot = cursor?.querySelector<HTMLElement>(".custom-cursor__dot");
    const outline = cursor?.querySelector<HTMLElement>(".custom-cursor__outline");
    if (!cursor || !dot || !outline) return;

    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine) and (min-width: 681px)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!finePointer.matches || reducedMotion.matches) return;

    let pointerX = 0;
    let pointerY = 0;
    let outlineX = 0;
    let outlineY = 0;
    let hasPointer = false;
    let frame = 0;
    const isEnabled = () => finePointer.matches && !reducedMotion.matches;
    const root = document.documentElement;
    root.classList.add("custom-cursor-enabled");

    const animateOutline = () => {
      if (!isEnabled()) {
        frame = 0;
        return;
      }
      outlineX += (pointerX - outlineX) * 0.16;
      outlineY += (pointerY - outlineY) * 0.16;
      outline.style.transform = `translate3d(${outlineX}px, ${outlineY}px, 0) translate(-50%, -50%)`;

      if (Math.abs(pointerX - outlineX) > 0.1 || Math.abs(pointerY - outlineY) > 0.1) {
        frame = window.requestAnimationFrame(animateOutline);
      } else {
        frame = 0;
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!isEnabled()) return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      dot.style.transform = `translate3d(${pointerX}px, ${pointerY}px, 0) translate(-50%, -50%)`;

      if (!hasPointer) {
        hasPointer = true;
        outlineX = pointerX;
        outlineY = pointerY;
        outline.style.transform = `translate3d(${outlineX}px, ${outlineY}px, 0) translate(-50%, -50%)`;
      }

      cursor.classList.add("custom-cursor--visible");
      if (!frame) frame = window.requestAnimationFrame(animateOutline);
    };

    const onPointerLeave = () => cursor.classList.remove("custom-cursor--visible");
    const updateHover = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return;
      const link = target.closest("a, [role='link']");
      const button = target.closest("button, [role='button'], input[type='button'], input[type='submit']");
      cursor.classList.toggle("custom-cursor--link", Boolean(link));
      cursor.classList.toggle("custom-cursor--button", Boolean(button));
    };
    const onPointerOver = (event: PointerEvent) => updateHover(event.target);
    const onPointerOut = (event: PointerEvent) => {
      if (event.relatedTarget instanceof Element && cursor.contains(event.relatedTarget)) return;
      updateHover(event.relatedTarget);
    };
    const onCapabilityChange = () => {
      const enabled = isEnabled();
      root.classList.toggle("custom-cursor-enabled", enabled);
      if (!enabled) {
        cursor.classList.remove("custom-cursor--visible");
        window.cancelAnimationFrame(frame);
        frame = 0;
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerover", onPointerOver, { passive: true });
    window.addEventListener("pointerout", onPointerOut, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave);
    finePointer.addEventListener("change", onCapabilityChange);
    reducedMotion.addEventListener("change", onCapabilityChange);

    return () => {
      window.cancelAnimationFrame(frame);
      root.classList.remove("custom-cursor-enabled");
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerover", onPointerOver);
      window.removeEventListener("pointerout", onPointerOut);
      window.removeEventListener("pointerleave", onPointerLeave);
      finePointer.removeEventListener("change", onCapabilityChange);
      reducedMotion.removeEventListener("change", onCapabilityChange);
    };
  }, []);

  return (
    <div ref={cursorRef} className="custom-cursor" aria-hidden="true">
      <span className="custom-cursor__outline" />
      <span className="custom-cursor__dot" />
    </div>
  );
}
