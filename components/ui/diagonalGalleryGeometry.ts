import type { CSSProperties } from "react";

export const galleryGeometry = {
  maxTurn: 45,
  foregroundTurn: 45,
  backgroundTurn: -23,
  rotateX: 0,
  perspective: 1000,
  transformOriginX: 0.5,
  diagonalSlope: 70,
  progressiveCompression: 0.2,
  backgroundCompression: 0.3,
  spacing: 108,
  depth: 0.13,
  imageSize: 1,
  imageWidth: 0.82,
  visibleImageCount: 8,
  verticalOffset: -10,
  distribution: "full-viewport",
  fullBleed: true,
  fadeOut: false,
  infiniteLoop: true,
  wheelNavigation: false,
  dragMomentum: true,
} as const;

// Past these distances the complete projected photo clears the canvas.
export const foregroundExit = 1.1;
export const backgroundExit = 12;
export const foregroundBuffer = 2;
export const minimumPoolSize = backgroundExit + foregroundBuffer + 2;
export const maxWaveDisplacement = 135;

export function readGalleryProjection(scene: HTMLElement, wave: { strength: number; spread: number; spacing: number; perspectiveGain: number }) {
  const style = getComputedStyle(scene);
  const read = (name: string) => Number(style.getPropertyValue(`--gallery-${name}`));
  const span = read("span");
  const curveEnd = read("curve-end");
  const curveWeight = read("curve-weight");
  const start = read("start-center");
  const travel = read("travel");
  const lens = read("lens");
  const halfWidth = read("half-width");
  const maxTurn = parseFloat(style.getPropertyValue("--gallery-responsive-turn"));
  const foregroundTurn = Math.min(galleryGeometry.foregroundTurn, maxTurn);
  const height = read("reference-height");
  const { width, height: viewportHeight } = scene.getBoundingClientRect();
  const unit = width / 850;
  const perspective = lens * unit;
  const slope = galleryGeometry.diagonalSlope * 2.75;
  const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const smooth = (value: number) => value * value * (3 - 2 * value);

  const compressedTrack = (relative: number) => {
    const position = relative / span;
    const curvePosition = clamp(relative, -3, span);
    const tail = Math.max(0, relative - span);
    const curvedTrack = (curvePosition / (1 + curvePosition * galleryGeometry.progressiveCompression)
      + tail / (curveEnd * curveEnd)) * curveEnd / span;
    const track = curvedTrack * curveWeight + position * (1 - curveWeight);
    const ramp = clamp((track - 0.4) / 0.6);
    const backgroundDistance = 0.6 * ramp ** 3 * (1 - ramp / 2) + Math.max(0, track - 1);
    return track - galleryGeometry.backgroundCompression * backgroundDistance;
  };

  // A single progress speed preserves the track's progressive spacing. Calibrate it at screen center.
  let near = 0;
  let far = span;
  for (let step = 0; step < 16; step++) {
    const middle = (near + far) / 2;
    if (start + travel * compressedTrack(middle) < 425) near = middle;
    else far = middle;
  }
  const middle = (near + far) / 2;
  const pixelsPerSlot = travel * unit * (compressedTrack(middle + 0.01) - compressedTrack(middle - 0.01)) / 0.02;

  // Same projection as the initial CSS layout, with only numeric transforms updated during motion.
  const project = (relative: number, waveOffset: number) => {
    const position = relative / span;
    const compressed = compressedTrack(relative);
    const center = start + travel * compressed;
    const wavePosition = clamp(center / 850);
    const inset = clamp((Math.min(wavePosition, 1 - wavePosition) - 0.14) / 0.14);
    // Only spacing and perspective use the original normalized range. Vertical travel uses pixels.
    const boundedWave = clamp(waveOffset / 100, -1, 1);
    const gain = wave.perspectiveGain * boundedWave ** 2 * smooth(inset);
    const baseTurn = foregroundTurn
      + (galleryGeometry.backgroundTurn - foregroundTurn) * smooth(clamp(position));
    const turn = clamp(baseTurn * (1 + gain), -maxTurn, maxTurn);
    const radians = turn * Math.PI / 180;
    const depth = 1 + galleryGeometry.depth * relative;
    const wingDepth = halfWidth * Math.sin(radians) / lens;
    const wingWidth = halfWidth * Math.cos(radians);
    const left = wingWidth / (depth + wingDepth);
    const right = wingWidth / (depth - wingDepth);
    const projectedHeight = height / (depth - Math.abs(wingDepth));
    const spacingPosition = clamp((wavePosition - 0.18) / 0.64);
    const spacingOffset = boundedWave * wave.strength * wave.spacing * 850 * 0.64 / Math.PI
      * Math.sin(spacingPosition * Math.PI) ** 2;
    const waveY = waveOffset * Math.sin(wavePosition * Math.PI) ** (1 / wave.spread);
    const x = (center + (left - right) / 2 + spacingOffset) * unit - width / 2;
    const restWingDepth = gain === 0 ? wingDepth : halfWidth * Math.sin(baseTurn * Math.PI / 180) / lens;
    const restHeight = height / (depth - Math.abs(restWingDepth));
    const restY = (slope * (1 - compressed) + restHeight / 2) * unit - viewportHeight / 2;
    const projectionOffset = ((projectedHeight - restHeight) / 2 - slope * spacingOffset / travel) * unit;
    const displacement = clamp(waveY + projectionOffset, -maxWaveDisplacement, maxWaveDisplacement);

    // Keep the projected lower edge inside the rail boundary. Cards already
    // clipped at rest retain their resting clearance as the wave pushes down.
    const restBottom = restY + viewportHeight / 2 + restHeight * unit / 2;
    const bottomAtRestCenter = restY + viewportHeight / 2 + projectedHeight * unit / 2;
    const downwardLimit = Math.max(0, Math.max(viewportHeight, restBottom) - bottomAtRestCenter);
    const knee = Math.min(downwardLimit * 0.25, 12);
    const remaining = Math.max(0, downwardLimit + knee - displacement);
    const visibleDisplacement = knee > 0 && displacement > downwardLimit - knee
      ? downwardLimit - remaining ** 2 / (4 * knee)
      : Math.min(displacement, downwardLimit);
    const y = restY + visibleDisplacement;
    return `translate3d(${x}px,${y}px,0) perspective(${perspective}px) translateZ(${perspective * (1 - depth)}px) rotateY(${-turn}deg) rotateX(${galleryGeometry.rotateX}deg)`;
  };
  return { project, pixelsPerSlot };
}

export const gallerySceneStyle = {
  "--gallery-progress": 0,
  "--gallery-max-turn": `${galleryGeometry.maxTurn}deg`,
  "--gallery-foreground-turn": `${galleryGeometry.foregroundTurn}deg`,
  "--gallery-background-turn": `${galleryGeometry.backgroundTurn}deg`,
  "--gallery-tilt": `${galleryGeometry.rotateX}deg`,
  "--gallery-origin-x": `${galleryGeometry.transformOriginX * 100}%`,
  "--gallery-camera-distance": galleryGeometry.perspective,
  "--gallery-slope": galleryGeometry.diagonalSlope,
  "--gallery-compression": galleryGeometry.progressiveCompression,
  "--gallery-background-compression": galleryGeometry.backgroundCompression,
  "--gallery-spacing": galleryGeometry.spacing / 100,
  "--gallery-depth": galleryGeometry.depth,
  "--gallery-size": galleryGeometry.imageSize,
  "--gallery-width-scale": galleryGeometry.imageWidth,
  "--gallery-visible-count": galleryGeometry.visibleImageCount,
  "--gallery-vertical-offset": galleryGeometry.verticalOffset,
} as CSSProperties;
