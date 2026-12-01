"use client";

import Image from "next/image";
import { useMotionValue, useReducedMotion } from "motion/react";
import { useCallback, useId, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import type { GalleryItem } from "@/data/projectGallery";
import { backgroundExit, foregroundBuffer, foregroundExit, gallerySceneStyle, minimumPoolSize, readGalleryProjection } from "./diagonalGalleryGeometry";

type GalleryLabels = Readonly<{
  instruction: string;
  touchInstruction: string;
  instructionDetail: string;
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
const autoplay = { pixelsPerSecond: 60, rampSeconds: 0.6 };
const elasticMotion = {
  strength: 0.75,
  spread: 0.55,
  spacing: 0.1,
  perspectiveGain: 0.15,
  referenceSpeed: 7,
  verticalSteering: 0.35,
  recoveryRate: 22,
};
const sceneStyle = {
  ...gallerySceneStyle,
  "--gallery-wave-strength": elasticMotion.strength,
  "--gallery-wave-spread": elasticMotion.spread,
  "--gallery-elastic-spacing": elasticMotion.spacing,
  "--gallery-motion-perspective-gain": elasticMotion.perspectiveGain,
};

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
        sizes="(max-width: 680px) 28vw, (max-width: 1100px) 25vw, 19vw"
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
  samples: { x: number; y: number; time: number }[];
  waveInput: number;
  dragging: boolean;
};

function recordSample(drag: DragGesture, x: number, y: number, time: number) {
  const { samples } = drag;
  const previous = samples.at(-1);
  if (previous && (time < previous.time || (x === previous.x && y === previous.y))) return;
  if (previous?.time === time) Object.assign(previous, { x, y });
  else samples.push({ x, y, time });
  // Retain the sample immediately before the window so sparse events still have a baseline.
  while (samples.length > 2 && time - samples[1].time > releaseSampleWindow) samples.shift();
}

function estimateDragVelocity(drag: DragGesture, axis: "x" | "y", releaseTime?: number) {
  const { samples, pixelsPerItem } = drag;
  const last = samples.at(-1);
  if (!last) return 0;

  let first = last;
  let direction = 0;
  for (let index = samples.length - 2; index >= 0; index--) {
    const sample = samples[index];
    const movement = samples[index + 1][axis] - sample[axis];
    if (Math.abs(movement) > 1) {
      const sign = Math.sign(movement);
      if (direction && direction !== sign) break;
      direction = sign;
    }
    first = sample;
  }

  const speed = (last[axis] - first[axis]) * 1000 / (Math.max(12, last.time - first.time) * pixelsPerItem);
  const idle = releaseTime === undefined ? 0 : Math.max(0, releaseTime - last.time);
  if (idle >= releaseSampleWindow) return 0;
  return clamp(speed, -maxReleaseSpeed, maxReleaseSpeed) * Math.exp(-idle / releaseIdleDecay);
}

function getWaveInput(xSpeed: number, ySpeed: number) {
  const { referenceSpeed, verticalSteering } = elasticMotion;
  const mix = clamp(Math.abs(ySpeed) / (Math.abs(xSpeed) * verticalSteering + 0.01), 0, 1);
  const verticalWeight = mix * mix * (3 - 2 * mix);
  // Keep the existing horizontal response and steer the same wave with vertical motion.
  return clamp((-xSpeed * (1 - verticalWeight) + ySpeed * verticalWeight) / referenceSpeed, -1, 1);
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
  const coastWave = useRef(0);
  const wave = useRef({ offset: 0, speed: 0 });
  const frameId = useRef<number | null>(null);
  const lastFrame = useRef<number | null>(null);
  const inView = useRef(false);
  const autoplayElapsed = useRef(0);
  const autoplayPixelsPerSlot = useRef(0);
  const viewport = useRef<HTMLDivElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const renderProjection = useRef<(() => void) | null>(null);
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

  const stop = useCallback((resetWave = true) => {
    if (frameId.current !== null) cancelAnimationFrame(frameId.current);
    frameId.current = null;
    lastFrame.current = null;
    autoplayElapsed.current = 0;
    velocity.current = 0;
    coasting.current = false;
    coastWave.current = 0;
    target.current = progress.get();
    if (resetWave) {
      wave.current = { offset: 0, speed: 0 };
      renderProjection.current?.();
    }
  }, [progress]);

  const schedule = useCallback(() => {
    if (frameId.current !== null) return;
    const tick = (now: number) => {
      frameId.current = null;
      const current = progress.get();
      let destination = target.current;
      const elapsed = lastFrame.current === null ? 1 / 60 : Math.max(0, (now - lastFrame.current) / 1000);
      const drag = gesture.current;
      const dragging = drag?.dragging;
      const response = wave.current;
      const autoReady = canLoop && !reducedMotion && inView.current && !document.hidden
        && !dialog.current?.open && !drag && autoplayPixelsPerSlot.current > 0;
      const autoplaySpeed = autoReady ? autoplay.pixelsPerSecond / autoplayPixelsPerSlot.current : 0;
      const coastInput = coasting.current ? coastWave.current : 0;
      let next = destination;

      if (drag) {
        next = current;
      } else if (coasting.current) {
        // Keep release velocity at the handoff, then decay its difference from cruising speed.
        const speedDifference = velocity.current - autoplaySpeed;
        const decay = Math.exp(-friction * elapsed);
        destination += autoplaySpeed * elapsed + speedDifference * -Math.expm1(-friction * elapsed) / friction;
        target.current = destination;
        const remainingSpeed = speedDifference * decay;
        velocity.current = autoplaySpeed + remainingSpeed;
        coastWave.current *= decay;
        next = current + clamp(destination - current, -maxFrameStep, maxFrameStep);
        if (Math.abs(remainingSpeed) < (autoReady ? 0.001 : stopSpeed) && next === destination) {
          coasting.current = false;
          velocity.current = 0;
          if (autoReady) autoplayElapsed.current = autoplay.rampSeconds;
        }
      } else if (autoReady && current === destination) {
        // Integrate the speed ramp, including the steady portion if this frame crosses its end.
        const rampLeft = autoplay.rampSeconds - autoplayElapsed.current;
        const rampStep = Math.min(elapsed, rampLeft);
        const steadyStep = elapsed - rampStep;
        const rampAverage = (autoplayElapsed.current + rampStep / 2) / autoplay.rampSeconds;
        autoplayElapsed.current = Math.min(autoplay.rampSeconds, autoplayElapsed.current + rampStep);
        next = current + autoplaySpeed * (steadyStep + rampStep * rampAverage);
        destination = next;
        target.current = next;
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

      const previousOffset = response.offset;
      const input = reducedMotion ? 0 : dragging ? drag.waveInput : coastInput;
      if (!reducedMotion && elapsed > 0) {
        // Critically damped response to signed motion, integrated in the same frame as progress.
        const rate = elasticMotion.recoveryRate;
        const error = response.offset - input;
        const tangent = response.speed + rate * error;
        const decay = Math.exp(-rate * elapsed);
        response.offset = input + (error + tangent * elapsed) * decay;
        response.speed = (response.speed - rate * tangent * elapsed) * decay;
        if (Math.abs(response.offset - input) < 0.001 && Math.abs(response.speed) < 0.01) {
          response.offset = input;
          response.speed = 0;
        }
      } else if (reducedMotion) {
        response.offset = 0;
        response.speed = 0;
      }
      if (next !== current) progress.set(next);
      else if (response.offset !== previousOffset) renderProjection.current?.();
      const restingWave = dragging ? input : 0;
      if (autoReady || coasting.current || next !== destination || response.offset !== restingWave || response.speed !== 0) {
        lastFrame.current = now;
        frameId.current = requestAnimationFrame(tick);
      } else {
        lastFrame.current = null;
        velocity.current = 0;
      }
    };
    frameId.current = requestAnimationFrame(tick);
  }, [canLoop, progress, reducedMotion]);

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
      else if (entry.isIntersecting && canLoop && !reducedMotion && !document.hidden) schedule();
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
    const onVisibilityChange = () => {
      if (document.hidden) stop(!gesture.current);
      else if (inView.current && canLoop && !reducedMotion) schedule();
    };
    const finishPendingPress = (event: globalThis.PointerEvent) => {
      const drag = gesture.current;
      if (!drag || drag.dragging || drag.pointerId !== event.pointerId) return;
      gesture.current = null;
      schedule();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pointerup", finishPendingPress);
    window.addEventListener("pointercancel", finishPendingPress);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pointerup", finishPendingPress);
      window.removeEventListener("pointercancel", finishPendingPress);
      observer.disconnect();
      visibility.disconnect();
      warm.disconnect();
      stop();
    };
  }, [canLoop, items.length, reducedMotion, schedule, stop]);

  useLayoutEffect(() => {
    const element = scene.current;
    const viewportElement = viewport.current;
    if (!element || !viewportElement) return;
    const planes = Array.from(element.children) as HTMLButtonElement[];
    const focusVisibility = new IntersectionObserver((entries) => {
      entries.forEach(({ target, intersectionRatio }) => {
        (target as HTMLButtonElement).tabIndex = intersectionRatio > 0 ? 0 : -1;
      });
    }, { root: viewport.current });
    planes.forEach((plane) => focusVisibility.observe(plane));
    let firstSlot: number | undefined;
    let slots: number[] = [];
    const readProjection = () => {
      const { project, pixelsPerSlot } = readGalleryProjection(element, elasticMotion);
      autoplayPixelsPerSlot.current = pixelsPerSlot;
      return project;
    };
    let project = readProjection();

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
      planes.forEach((plane, index) => {
        const slot = slots[index];
        if (moved && plane.style.getPropertyValue("--gallery-index") !== String(slot)) {
          plane.style.setProperty("--gallery-index", String(slot));
        }
        const distance = slot - value;
        const hidden = distance <= -foregroundExit || distance >= backgroundExit;
        if (!hidden) plane.style.transform = project(distance, wave.current.offset);
        if (plane.hasAttribute("data-offscreen") === hidden) return;
        plane.style.display = hidden ? "none" : "";
        plane.toggleAttribute("data-offscreen", hidden);
      });
    };

    render();
    element.setAttribute("data-projected", "");
    renderProjection.current = render;
    const unsubscribe = progress.on("change", render);
    const resize = new ResizeObserver(() => {
      project = readProjection();
      render();
    });
    resize.observe(viewportElement);
    return () => {
      element.removeAttribute("data-projected");
      renderProjection.current = null;
      resize.disconnect();
      unsubscribe();
      focusVisibility.disconnect();
    };
  }, [canLoop, items, poolSize, progress]);

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || !canLoop || gesture.current) return;
    stop(false);
    dragged.current = false;
    gesture.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startProgress: progress.get(),
      pixelsPerItem: dragSensitivity.current,
      samples: [{ x: event.clientX, y: event.clientY, time: event.timeStamp }],
      waveInput: wave.current.offset,
      dragging: false,
    };
    if (wave.current.offset !== 0 || wave.current.speed !== 0) schedule();
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const drag = gesture.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (event.pointerType === "mouse" && (event.buttons & 1) === 0) return;
    for (const sample of event.nativeEvent.getCoalescedEvents?.() ?? []) {
      recordSample(drag, sample.clientX, sample.clientY, sample.timeStamp);
    }
    recordSample(drag, event.clientX, event.clientY, event.timeStamp);
    const offset = event.clientX - drag.startX;

    if (!drag.dragging) {
      const verticalTouch = event.pointerType === "touch" && Math.abs(offset) < Math.abs(event.clientY - drag.startY);
      if (Math.abs(offset) < dragThreshold || verticalTouch) {
        return;
      }
      drag.startX += Math.sign(offset) * dragThreshold;
      drag.dragging = true;
      dragged.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.dataset.dragging = "true";
    }

    target.current = drag.startProgress - (event.clientX - drag.startX) / drag.pixelsPerItem;
    if (target.current !== progress.get()) progress.set(target.current);
    // Keep the last pull while the pointer is held. Only release uses sample age.
    drag.waveInput = getWaveInput(estimateDragVelocity(drag, "x"), estimateDragVelocity(drag, "y"));
    if (!reducedMotion) schedule();
  }

  function finishGesture(event: PointerEvent<HTMLDivElement>) {
    const drag = gesture.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    gesture.current = null;
    delete event.currentTarget.dataset.dragging;
    if (!drag.dragging) {
      schedule();
      return;
    }

    if (event.type !== "pointerup") {
      stop(false);
      schedule();
      return;
    }

    const xSpeed = estimateDragVelocity(drag, "x", event.timeStamp);
    const ySpeed = estimateDragVelocity(drag, "y", event.timeStamp);
    velocity.current = reducedMotion ? 0 : -xSpeed;
    coastWave.current = reducedMotion ? 0 : getWaveInput(xSpeed, ySpeed);
    coasting.current = velocity.current !== 0 || coastWave.current !== 0;
    lastFrame.current = performance.now();
    schedule();
  }

  function step(direction: -1 | 1) {
    if (gesture.current) return;
    if (coasting.current) stop(false);
    autoplayElapsed.current = 0;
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
        onClickCapture={(event) => {
          if (!dragged.current || event.detail === 0) return;
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        <div ref={scene} className="project-gallery__scene" style={sceneStyle}>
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
              <span className="project-gallery__indicator-track" aria-hidden="true">
                <span className="project-gallery__indicator-line" />
                <span className="project-gallery__indicator-hand">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M8 13V6a1.5 1.5 0 0 1 3 0v5-2a1.5 1.5 0 0 1 3 0v2-1a1.5 1.5 0 0 1 3 0v2a1.5 1.5 0 0 1 3 0v2a7 7 0 0 1-7 7h-1a6 6 0 0 1-4.5-2L4 15a1.5 1.5 0 0 1 2-2.2l2 1.7" />
                  </svg>
                </span>
              </span>
              <span className="project-gallery__indicator-copy">
                <strong className="project-gallery__mouse-instruction">{labels.instruction}</strong>
                <strong className="project-gallery__touch-instruction">{labels.touchInstruction}</strong>
                <span>{labels.instructionDetail}</span>
              </span>
            </p>
            <span className="project-gallery__keyboard-instruction" id={keyboardInstructionId}>
              {labels.keyboardInstruction}
            </span>
          </>
        )}
        {/* {hasPlaceholders && <p className="project-gallery__placeholder">{labels.placeholder}</p>} */}
      </div>

      <dialog
        ref={dialog}
        className="project-gallery__dialog"
        aria-labelledby={titleId}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        onClose={() => {
          opener.current?.focus({ preventScroll: true });
          schedule();
        }}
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
