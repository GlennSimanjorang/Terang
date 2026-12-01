import type { CSSProperties } from "react";

export const galleryGeometry = {
  foregroundTurn: 26,
  backgroundTurn: -23,
  rotateX: 0,
  perspective: 1200,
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

export const gallerySceneStyle = {
  "--gallery-progress": 0,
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
