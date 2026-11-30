import type { CSSProperties } from "react";

export const galleryGeometry = {
  rotateY: 35,
  rotateX: 0,
  perspective: 400,
  transformOriginX: 0.5,
  diagonalSlope: 70,
  progressiveCompression: 0.22,
  spacing: 93,
  depth: 0.09,
  imageSize: 1.4,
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
export const backgroundExit = 10;
export const foregroundBuffer = 2;
export const minimumPoolSize = backgroundExit + foregroundBuffer + 2;

export const gallerySceneStyle = {
  "--gallery-progress": 0,
  "--gallery-turn": `${galleryGeometry.rotateY}deg`,
  "--gallery-tilt": `${galleryGeometry.rotateX}deg`,
  "--gallery-origin-x": `${galleryGeometry.transformOriginX * 100}%`,
  "--gallery-camera-distance": galleryGeometry.perspective / 2.5,
  "--gallery-slope": galleryGeometry.diagonalSlope,
  "--gallery-compression": galleryGeometry.progressiveCompression,
  "--gallery-spacing": galleryGeometry.spacing / 93,
  "--gallery-depth": galleryGeometry.depth,
  "--gallery-size": galleryGeometry.imageSize,
  "--gallery-visible-count": galleryGeometry.visibleImageCount,
  "--gallery-vertical-offset": galleryGeometry.verticalOffset,
} as CSSProperties;
