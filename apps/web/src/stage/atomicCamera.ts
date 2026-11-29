import type { Viewport } from '@physforge/sim-sdk';
import { getPixelsPerMeter, worldToScreen } from './ViewportController.js';

export interface AtomicCameraWorldBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface AtomicCameraContent {
  x: number;
  y: number;
  leftPx: number;
  rightPx: number;
  topPx: number;
  bottomPx: number;
}

export interface AtomicCameraSafeRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface AtomicCameraFit {
  camera: Viewport;
  contentBounds: AtomicCameraSafeRect;
}

interface RelativeBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function relativeBoundsAtScale(
  scale: number,
  viewport: Viewport,
  world: AtomicCameraWorldBounds,
  content: readonly AtomicCameraContent[]
): RelativeBounds {
  const ppm = getPixelsPerMeter({ ...viewport, scale, offsetX: 0, offsetY: 0 });
  let left = world.minX * ppm;
  let right = world.maxX * ppm;
  let top = -world.maxY * ppm;
  let bottom = -world.minY * ppm;
  for (const item of content) {
    left = Math.min(left, item.x * ppm + item.leftPx);
    right = Math.max(right, item.x * ppm + item.rightPx);
    top = Math.min(top, -item.y * ppm + item.topPx);
    bottom = Math.max(bottom, -item.y * ppm + item.bottomPx);
  }
  return { left, right, top, bottom };
}

function isWithinSafeRect(bounds: RelativeBounds, safe: AtomicCameraSafeRect): boolean {
  return bounds.right - bounds.left <= safe.right - safe.left
    && bounds.bottom - bounds.top <= safe.bottom - safe.top;
}

/** Fits F04's real levels, fixed-pixel text, and probe hit target in the uncovered canvas. */
export function fitAtomicCamera(
  viewport: Viewport,
  world: AtomicCameraWorldBounds,
  content: readonly AtomicCameraContent[],
  safe: AtomicCameraSafeRect
): AtomicCameraFit | null {
  const finiteInputs = [
    viewport.width, viewport.height, viewport.scale, world.minX, world.maxX, world.minY, world.maxY,
    safe.left, safe.right, safe.top, safe.bottom,
    ...content.flatMap((item) => [item.x, item.y, item.leftPx, item.rightPx, item.topPx, item.bottomPx])
  ].every(Number.isFinite);
  if (!finiteInputs || viewport.width <= 0 || viewport.height <= 0 || viewport.scale < 0.1
    || world.minX >= world.maxX || world.minY >= world.maxY
    || safe.left >= safe.right || safe.top >= safe.bottom) return null;

  const minScale = 0.1;
  let scale = viewport.scale;
  let relative = relativeBoundsAtScale(scale, viewport, world, content);
  if (!isWithinSafeRect(relative, safe)) {
    const minimumBounds = relativeBoundsAtScale(minScale, viewport, world, content);
    if (!isWithinSafeRect(minimumBounds, safe)) return null;
    let low = minScale;
    let high = scale;
    for (let iteration = 0; iteration < 48; iteration++) {
      const middle = (low + high) * 0.5;
      if (isWithinSafeRect(relativeBoundsAtScale(middle, viewport, world, content), safe)) low = middle;
      else high = middle;
    }
    scale = low;
    relative = relativeBoundsAtScale(scale, viewport, world, content);
  }

  const origin = worldToScreen(0, 0, { ...viewport, scale, offsetX: 0, offsetY: 0 });
  const offsetX = (safe.left + safe.right) * 0.5 - origin.x - (relative.left + relative.right) * 0.5;
  const offsetY = (safe.top + safe.bottom) * 0.5 - origin.y - (relative.top + relative.bottom) * 0.5;
  const camera = { ...viewport, scale, offsetX, offsetY };
  const contentBounds = {
    left: origin.x + offsetX + relative.left,
    right: origin.x + offsetX + relative.right,
    top: origin.y + offsetY + relative.top,
    bottom: origin.y + offsetY + relative.bottom
  };
  if (![camera.scale, camera.offsetX, camera.offsetY, contentBounds.left, contentBounds.right, contentBounds.top, contentBounds.bottom].every(Number.isFinite)
    || contentBounds.left < safe.left - 1e-6 || contentBounds.right > safe.right + 1e-6
    || contentBounds.top < safe.top - 1e-6 || contentBounds.bottom > safe.bottom + 1e-6) return null;
  return { camera, contentBounds };
}
