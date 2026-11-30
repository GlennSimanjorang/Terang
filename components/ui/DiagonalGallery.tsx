"use client";

import Image from "next/image";
import { useMotionValue, useReducedMotion } from "motion/react";
import { useCallback, useId, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import type { GalleryItem } from "@/data/projectGallery";
import { backgroundExit, foregroundBuffer, foregroundExit, gallerySceneStyle, minimumPoolSize } from "./diagonalGalleryGeometry";

type GalleryLabels = Readonly<{
  instruction: string;
  touchInstruction: string;
  keyboardInstruction: string;
  close: string;
  placeholder: string;
}>;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const dragThreshold = 7;
const maxFrameStep = 0.9;
const dampingRate = 22;
const maxSettleSpeed = 14;
const releaseSampleWindow = 100;
const releaseIdleDecay = 70;
const maxReleaseSpeed = 10;
const friction = 7;
const stopSpeed = 0.05;

const slotInWindow = (index: number, firstSlot: number, size: number) =>
  index + Math.ceil((firstSlot - index) / size) * size;

function GalleryPlane({ item, initialSlot, warm, onOpen }: {
  item: GalleryItem;
  initialSlot: number;
  warm: boolean;
  onOpen: (item: GalleryItem, trigger: HTMLButtonElement) => void;
}) {
  const offscreen = initialSlot <= -foregroundExit || initialSlot >= backgroundExit;
  return (
    <button
      type="button"
      className="project-gallery__plane project-gallery__photo"
      style={{
        "--gallery-index": initialSlot,
        display: offscreen ? "none" : undefined,
      } as CSSProperties}
      data-offscreen={offscreen || undefined}
      aria-haspopup="dialog"
      aria-label={item.title}
      onClick={(event) => onOpen(item, event.currentTarget)}
    >
      <Image
        src={item.image}
        alt={item.alt}
        fill
        sizes="(max-width: 680px) 24vw, (max-width: 1100px) 21vw, 19vw"
        loading={warm ? "eager" : "lazy"}
        draggable={false}
        style={{ objectPosition: item.objectPosition }}
      />
    </button>
  );
}

type DragGesture = {
  pointerId: number;
  startX: number;
  startY: number;
  startProgress: number;
  pixelsPerItem: number;
  samples: { x: number; time: number }[];
  dragging: boolean;
};

function recordSample(drag: DragGesture, x: number, time: number) {
  const { samples } = drag;
  const previous = samples.at(-1);
  if (previous && time < previous.time) return;
  if (previous?.time === time) previous.x = x;
  else samples.push({ x, time });
  // Retain the sample immediately before the window so sparse events still have a baseline.
  while (samples.length > 2 && time - samples[1].time > releaseSampleWindow) samples.shift();
}

function estimateReleaseVelocity(drag: DragGesture, releaseTime: number) {
  const { samples, pixelsPerItem } = drag;
  const last = samples.at(-1);
  if (!last) return 0;

  let first = last;
  let direction = 0;
  for (let index = samples.length - 2; index >= 0; index--) {
    const sample = samples[index];
    const movement = samples[index + 1].x - sample.x;
    if (Math.abs(movement) > 1) {
      const sign = Math.sign(movement);
      if (direction && direction !== sign) break;
      direction = sign;
    }
    first = sample;
  }

  const speed = (first.x - last.x) * 1000 / (Math.max(12, last.time - first.time) * pixelsPerItem);
  const idle = Math.max(0, releaseTime - last.time);
  return clamp(speed, -maxReleaseSpeed, maxReleaseSpeed) * Math.exp(-idle / releaseIdleDecay);
}

export function DiagonalGallery({ items, labels }: {
  items: readonly GalleryItem[];
  labels: GalleryLabels;
}) {
  const progress = useMotionValue(0);
  const reducedMotion = useReducedMotion();
  const gesture = useRef<DragGesture | null>(null);
  const dragged = useRef(false);
  const target = useRef(0);
  const velocity = useRef(0);
  const coasting = useRef(false);
  const frameId = useRef<number | null>(null);
  const lastFrame = useRef<number | null>(null);
  const inView = useRef(true);
  const viewport = useRef<HTMLDivElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const dragSensitivity = useRef(76);
  const [warmImages, setWarmImages] = useState(false);
  const [preview, setPreview] = useState<GalleryItem | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const instructionId = useId();
  const keyboardInstructionId = useId();
  const canLoop = items.length > 1;
  const poolSize = canLoop ? Math.ceil(minimumPoolSize / items.length) * items.length : items.length;
  const hasPlaceholders = items.some((item) => item.placeholder);

  const stop = useCallback(() => {
    if (frameId.current !== null) cancelAnimationFrame(frameId.current);
    frameId.current = null;
    lastFrame.current = null;
    velocity.current = 0;
    coasting.current = false;
    target.current = progress.get();
  }, [progress]);

  const schedule = useCallback(() => {
    if (frameId.current !== null) return;
    const tick = (now: number) => {
      frameId.current = null;
      const current = progress.get();
      let destination = target.current;
      const elapsed = lastFrame.current === null ? 1 / 60 : Math.max(0, (now - lastFrame.current) / 1000);
      let next = destination;

      if (gesture.current?.dragging) {
        next = current + clamp(destination - current, -maxFrameStep, maxFrameStep);
      } else if (coasting.current) {
        // Integrate the same exponential over any frame interval. Keep any
        // pending pointer distance in the shared target when release starts.
        const decay = Math.exp(-friction * elapsed);
        destination += velocity.current * -Math.expm1(-friction * elapsed) / friction;
        target.current = destination;
        velocity.current *= decay;
        next = current + clamp(destination - current, -maxFrameStep, maxFrameStep);
        if (Math.abs(velocity.current) < stopSpeed && next === destination) {
          coasting.current = false;
        }
      } else if (!reducedMotion && inView.current && elapsed > 0) {
        const dt = Math.min(elapsed, 0.04);
        // Exact critically damped step toward a fractional target.
        const offset = current - destination;
        const acceleration = velocity.current + dampingRate * offset;
        const decay = Math.exp(-dampingRate * dt);
        const remainder = (offset + acceleration * dt) * decay;
        const speed = (velocity.current - dampingRate * acceleration * dt) * decay;
        const distance = destination + remainder - current;
        const limit = Math.min(maxFrameStep, maxSettleSpeed * dt);
        const step = clamp(distance, -limit, limit);

        if (Math.abs(remainder) > 0.0003 || Math.abs(speed) > 0.008 || distance !== step) {
          next = current + step;
          velocity.current = step === distance ? speed : step / dt;
        }
      }

      progress.set(next);
      if (coasting.current || next !== destination) {
        lastFrame.current = now;
        frameId.current = requestAnimationFrame(tick);
      } else {
        lastFrame.current = null;
        velocity.current = 0;
      }
    };
    frameId.current = requestAnimationFrame(tick);
  }, [progress, reducedMotion]);

  useLayoutEffect(() => {
    const viewportElement = viewport.current;
    if (!viewportElement) return;
    const updateSensitivity = () => {
      dragSensitivity.current = clamp(viewportElement.clientWidth * 0.18, 64, 245);
    };
    const observer = new ResizeObserver(updateSensitivity);
    const visibility = new IntersectionObserver(([entry]) => {
      inView.current = entry.isIntersecting;
      if (!entry.isIntersecting && !gesture.current) stop();
    });
    const warm = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setWarmImages(true);
      warm.disconnect();
    }, { rootMargin: "640px 0px" });
    updateSensitivity();
    observer.observe(viewportElement);
    visibility.observe(viewportElement);
    warm.observe(viewportElement);
    return () => {
      observer.disconnect();
      visibility.disconnect();
      warm.disconnect();
      stop();
    };
  }, [items.length, stop]);

  useLayoutEffect(() => {
    const element = scene.current;
    if (!element) return;
    const planes = Array.from(element.children) as HTMLButtonElement[];
    const focusVisibility = new IntersectionObserver((entries) => {
      entries.forEach(({ target, intersectionRatio }) => {
        (target as HTMLButtonElement).tabIndex = intersectionRatio > 0 ? 0 : -1;
      });
    }, { root: viewport.current });
    planes.forEach((plane) => focusVisibility.observe(plane));
    let firstSlot: number | undefined;
    let slots: number[] = [];

    // Both ends of the slot window sit beyond the visible path. Recycled
    // planes have no box until they return near the clipped viewport.
    const render = () => {
      const value = progress.get();
      const windowStart = Math.floor(value) - foregroundBuffer;
      const moved = firstSlot !== windowStart;
      if (moved) {
        firstSlot = windowStart;
        slots = planes.map((_, index) => canLoop ? slotInWindow(index, windowStart, poolSize) : index);
      }
      element.style.setProperty("--gallery-progress", String(value));
      planes.forEach((plane, index) => {
        const slot = slots[index];
        if (moved && plane.style.getPropertyValue("--gallery-index") !== String(slot)) {
          plane.style.setProperty("--gallery-index", String(slot));
        }
        const distance = slot - value;
        const hidden = distance <= -foregroundExit || distance >= backgroundExit;
        if (plane.hasAttribute("data-offscreen") === hidden) return;
        plane.style.display = hidden ? "none" : "";
        plane.toggleAttribute("data-offscreen", hidden);
      });
    };

    render();
    const unsubscribe = progress.on("change", render);
    return () => {
      unsubscribe();
      focusVisibility.disconnect();
    };
  }, [canLoop, items, poolSize, progress]);

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || !canLoop || gesture.current) return;
    stop();
    dragged.current = false;
    gesture.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startProgress: progress.get(),
      pixelsPerItem: dragSensitivity.current,
      samples: [{ x: event.clientX, time: event.timeStamp }],
      dragging: false,
    };
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const drag = gesture.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (event.pointerType === "mouse" && (event.buttons & 1) === 0) {
      finishGesture(event);
      return;
    }
    for (const sample of event.nativeEvent.getCoalescedEvents?.() ?? []) {
      recordSample(drag, sample.clientX, sample.timeStamp);
    }
    recordSample(drag, event.clientX, event.timeStamp);
    const offset = event.clientX - drag.startX;

    if (!drag.dragging) {
      if (Math.abs(offset) < dragThreshold || Math.abs(offset) < Math.abs(event.clientY - drag.startY)) {
        return;
      }
      drag.startX += Math.sign(offset) * dragThreshold;
      drag.dragging = true;
      dragged.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.dataset.dragging = "true";
    }

    target.current = drag.startProgress - (event.clientX - drag.startX) / drag.pixelsPerItem;
    schedule();
  }

  function finishGesture(event: PointerEvent<HTMLDivElement>) {
    const drag = gesture.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    gesture.current = null;
    delete event.currentTarget.dataset.dragging;
    if (!drag.dragging) return;

    if (event.type !== "pointerup") {
      stop();
      return;
    }

    velocity.current = reducedMotion ? 0 : estimateReleaseVelocity(drag, event.timeStamp);
    coasting.current = !reducedMotion;
    lastFrame.current = performance.now();
    schedule();
  }

  function step(direction: -1 | 1) {
    if (gesture.current) return;
    if (coasting.current) stop();
    target.current += direction;
    if (reducedMotion) progress.set(target.current);
    else schedule();
  }

  function openPreview(item: GalleryItem, trigger: HTMLButtonElement) {
    if (!dialog.current || dialog.current.open) return;
    stop();
    opener.current = trigger;
    setPreview(item);
    dialog.current.showModal();
  }

  if (!items.length) return null;

  return (
    <>
      <div
        ref={viewport}
        className="project-gallery__viewport"
        role="group"
        aria-labelledby="project-gallery-heading"
        aria-describedby={canLoop ? [instructionId, keyboardInstructionId].join(" ") : undefined}
        tabIndex={canLoop ? 0 : undefined}
        onKeyDown={(event) => {
          if (!canLoop || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          step(event.key === "ArrowRight" ? 1 : -1);
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishGesture}
        onPointerCancel={finishGesture}
        onLostPointerCapture={(event) => {
          // Touch starts with capture on the tapped child before the viewport takes over.
          if (event.target === event.currentTarget) finishGesture(event);
        }}
        onPointerLeave={(event) => {
          if (!gesture.current?.dragging) finishGesture(event);
        }}
        onClickCapture={(event) => {
          if (!dragged.current || event.detail === 0) return;
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        <div ref={scene} className="project-gallery__scene" style={gallerySceneStyle}>
          {Array.from({ length: poolSize }, (_, index) => {
            const item = items[index % items.length];
            const initialSlot = canLoop ? slotInWindow(index, -foregroundBuffer, poolSize) : index;
            return (
              <GalleryPlane
                key={`${Math.floor(index / items.length)}:${item.id}`}
                item={item}
                initialSlot={initialSlot}
                warm={warmImages}
                onOpen={openPreview}
              />
            );
          })}
        </div>
      </div>

      <div className="project-gallery__rail">
        {canLoop && (
          <>
            <p className="project-gallery__instruction" id={instructionId}>
              <span className="project-gallery__mouse-instruction">{labels.instruction}</span>
              <span className="project-gallery__touch-instruction">{labels.touchInstruction}</span>
            </p>
            <span className="project-gallery__keyboard-instruction" id={keyboardInstructionId}>
              {labels.keyboardInstruction}
            </span>
          </>
        )}
        {hasPlaceholders && <p className="project-gallery__placeholder">{labels.placeholder}</p>}
      </div>

      <dialog
        ref={dialog}
        className="project-gallery__dialog"
        aria-labelledby={titleId}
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
              <Image src={preview.image} alt={preview.alt} fill sizes="(max-width: 600px) 90vw, 640px" />
            </div>
          )}
          <figcaption>
            <h3 id={titleId}>{preview?.title}</h3>
            {preview?.description && <p>{preview.description}</p>}
            {preview?.placeholder && <p>{labels.placeholder}</p>}
          </figcaption>
        </figure>
      </dialog>
    </>
  );
}
