"use client";

import useEmblaCarousel from "embla-carousel-react";
import Image from "next/image";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { GalleryItem } from "@/data/projectGallery";

type GalleryLabels = Readonly<{
  previous: string;
  next: string;
  close: string;
  placeholder: string;
}>;

const initialNavigation = {
  index: 0,
  previous: false,
  next: false,
  visible: null as number[] | null,
};

function formatNumber(number: number) {
  return String(number).padStart(2, "0");
}

export function ProjectCarousel({ items, labels }: {
  items: readonly GalleryItem[];
  labels: GalleryLabels;
}) {
  const [viewportRef, carousel] = useEmblaCarousel({
    align: "start",
    loop: true,
    slidesToScroll: 1,
    inViewThreshold: 0.5,
    watchFocus: false,
    breakpoints: { "(prefers-reduced-motion: reduce)": { duration: 0 } },
  });
  const [navigation, setNavigation] = useState(initialNavigation);
  const [preview, setPreview] = useState<GalleryItem | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!carousel) return;

    function update() {
      if (!carousel) return;
      setNavigation({
        index: carousel.selectedScrollSnap(),
        previous: carousel.canScrollPrev(),
        next: carousel.canScrollNext(),
        visible: carousel.slidesInView(),
      });
    }

    update();
    carousel.on("select", update).on("reInit", update).on("slidesInView", update);
    return () => {
      carousel.off("select", update).off("reInit", update).off("slidesInView", update);
    };
  }, [carousel]);

  const step = useCallback((direction: "previous" | "next") => {
    const jump = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (direction === "previous") carousel?.scrollPrev(jump);
    else carousel?.scrollNext(jump);
  }, [carousel]);

  useEffect(() => {
    if (!carousel) return;

    const viewport = carousel.rootNode();
    const touchpadLayout = window.matchMedia("(min-width: 681px)");
    let lastHorizontalEvent = -Infinity;
    let distance = 0;
    let advanced = false;

    function onWheel(event: WheelEvent) {
      if (!touchpadLayout.matches || event.ctrlKey || event.shiftKey || event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL) return;
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;

      if (event.timeStamp - lastHorizontalEvent > 160) {
        distance = 0;
        advanced = false;
      }
      lastHorizontalEvent = event.timeStamp;

      if (event.deltaX > 0 ? !carousel?.canScrollNext() : !carousel?.canScrollPrev()) return;
      if (event.cancelable) event.preventDefault();
      if (advanced) return;

      distance += event.deltaX;
      if (Math.abs(distance) < 32) return;

      // Ignore the momentum tail so one two-finger gesture advances one card.
      advanced = true;
      step(distance > 0 ? "next" : "previous");
    }

    viewport.addEventListener("wheel", onWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", onWheel);
  }, [carousel, step]);

  return (
    <div
      className="project-gallery__inner project-gallery__carousel"
      role="group"
      aria-labelledby="project-gallery-heading"
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        if (event.target instanceof HTMLElement && event.target.closest(".project-gallery__card")) {
          event.currentTarget.querySelector<HTMLElement>(".project-gallery__viewport")?.focus({ preventScroll: true });
        }
        step(event.key === "ArrowLeft" ? "previous" : "next");
      }}
    >
      <div ref={viewportRef} className="project-gallery__viewport" tabIndex={-1}>
        <div className="project-gallery__track">
          {items.map((item, index) => (
            <div className="project-gallery__slide" key={item.id}>
              <button
                type="button"
                className="project-gallery__card"
                tabIndex={navigation.visible?.includes(index) ? undefined : -1}
                onClick={(event) => {
                  if (!dialog.current || dialog.current.open) return;
                  opener.current = event.currentTarget;
                  setPreview(item);
                  dialog.current.showModal();
                }}
              >
                <span className="project-gallery__photo">
                  <Image
                    src={item.image}
                    unoptimized={!item.image.startsWith("/assets/")}
                    alt={item.alt}
                    fill
                    draggable={false}
                    sizes="(max-width: 600px) calc(100vw - 40px), (max-width: 680px) calc(100vw - 64px), (max-width: 1100px) 50vw, (max-width: 1440px) calc((100vw - 160px) / 4), 320px"
                    style={{ objectPosition: item.objectPosition }}
                  />
                </span>
                <span className="project-gallery__name">{item.title}</span>
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="project-gallery__rail">
        <span className="project-gallery__counter" aria-live="polite" aria-atomic="true">
          {formatNumber(Math.min(navigation.index + 1, items.length))} — {formatNumber(items.length)}
        </span>
        <div className="project-gallery__controls">
          <button
            type="button"
            className="project-gallery__arrow"
            aria-label={labels.previous}
            disabled={!navigation.previous}
            onClick={() => step("previous")}
          >
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M20 12H4m0 0 7-7m-7 7 7 7" />
            </svg>
          </button>
          <button
            type="button"
            className="project-gallery__arrow project-gallery__arrow--next"
            aria-label={labels.next}
            disabled={!navigation.next}
            onClick={() => step("next")}
          >
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M4 12h16m0 0-7-7m7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>

      <dialog
        ref={dialog}
        className="project-gallery__dialog"
        aria-labelledby={titleId}
        onKeyDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        onClose={() => opener.current?.focus({ preventScroll: true })}
      >
        <figure className="project-gallery__preview">
          <button type="button" className="project-gallery__close" aria-label={labels.close} onClick={() => dialog.current?.close()}>
            <span aria-hidden="true">×</span>
          </button>
          {preview && (
            <div className="project-gallery__preview-photo">
              <Image src={preview.image} unoptimized={!preview.image.startsWith("/assets/")} alt={preview.alt} fill sizes="(max-width: 600px) 90vw, 640px" />
            </div>
          )}
          <figcaption>
            <h3 id={titleId}>{preview?.title}</h3>
            {preview?.description && <p>{preview.description}</p>}
            {preview?.placeholder && <p>{labels.placeholder}</p>}
          </figcaption>
        </figure>
      </dialog>
    </div>
  );
}
