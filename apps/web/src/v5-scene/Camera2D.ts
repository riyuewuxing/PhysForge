export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export interface WorldBounds2D {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

export interface SafeViewportRect {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export interface Camera2DState {
  readonly centerX: number;
  readonly centerY: number;
  readonly spanY: number;
  readonly zoom: number;
  readonly panX: number;
  readonly panY: number;
  readonly isFollowing: boolean;
}

export interface DeadZoneFollow2DConfig {
  /** World X/Y half-width of the stationary dead-zone around current camera center (fraction 0..0.45). */
  readonly deadZoneRatioX?: number;
  readonly deadZoneRatioY?: number;
  /** Visible world width / height at current zoom. */
  readonly visibleWidth: number;
  readonly visibleHeight: number;
}

export function createDefaultCamera2D(bounds: WorldBounds2D, padding = 1.18): Camera2DState {
  const cx = (bounds.minX + bounds.maxX) * 0.5;
  const cy = (bounds.minY + bounds.maxY) * 0.5;
  const h = Math.max(0.5, (bounds.maxY - bounds.minY) * padding);
  return {
    centerX: cx,
    centerY: cy,
    spanY: h,
    zoom: 1,
    panX: 0,
    panY: 0,
    isFollowing: false,
  };
}

/**
 * Computes an isotropic SVG viewBox (`minX minY width height`) using physics Y-up coordinates
 * mapped onto SVG Y-down coordinates via `svgY = -worldY`.
 * Accounts for a safe content rectangle (e.g. excluding the 272px right panel and bottom scope dock).
 */
export function computeSafeViewBox(
  camera: Camera2DState,
  viewportW: number,
  viewportH: number,
  safe: SafeViewportRect,
  worldBounds?: WorldBounds2D,
  padding = 1.14
): { minX: number; minY: number; width: number; height: number; pixelsPerUnit: number } {
  const vw = Math.max(120, viewportW);
  const vh = Math.max(120, viewportH);
  const safeW = Math.max(80, safe.right - safe.left);
  const safeH = Math.max(80, safe.bottom - safe.top);

  let basePpu: number;
  if (worldBounds) {
    const bw = Math.max(0.5, (worldBounds.maxX - worldBounds.minX) * padding);
    const bh = Math.max(0.5, (worldBounds.maxY - worldBounds.minY) * padding);
    basePpu = Math.min(safeW / bw, safeH / bh);
  } else {
    basePpu = safeH / Math.max(0.5, camera.spanY);
  }

  const ppu = Math.max(1e-4, basePpu * Math.max(0.25, Math.min(8, camera.zoom)));
  const worldW = vw / ppu;
  const worldH = vh / ppu;

  const safeCenterX = (safe.left + safe.right) * 0.5;
  const safeCenterY = (safe.top + safe.bottom) * 0.5;

  const targetWorldX = camera.centerX + camera.panX;
  const targetWorldY = camera.centerY + camera.panY;

  // Map physics (targetWorldX, targetWorldY) onto screen pixel (safeCenterX, safeCenterY)
  const svgCenterX = targetWorldX;
  const svgCenterY = -targetWorldY;

  const minX = svgCenterX - (safeCenterX / vw) * worldW;
  const minY = svgCenterY - (safeCenterY / vh) * worldH;

  return { minX, minY, width: worldW, height: worldH, pixelsPerUnit: ppu };
}

/**
 * Stateless dead-zone follow camera in 2D matching the motionCameraKit contract:
 * inside the inner dead-zone the camera stays still; when the tracked body reaches
 * the dead-zone border, the camera translates 1:1 with zero jump.
 */
export function resolveDeadZoneCamera2D(
  currentCenter: Point2D,
  trackedBody: Point2D,
  config: DeadZoneFollow2DConfig
): { center: Point2D; isFollowing: boolean } {
  const rx = Math.max(0.05, Math.min(0.45, config.deadZoneRatioX ?? 0.28));
  const ry = Math.max(0.05, Math.min(0.45, config.deadZoneRatioY ?? 0.28));
  const halfX = config.visibleWidth * rx;
  const halfY = config.visibleHeight * ry;

  let nextX = currentCenter.x;
  let nextY = currentCenter.y;
  let isFollowing = false;

  if (trackedBody.x > currentCenter.x + halfX) {
    nextX = trackedBody.x - halfX;
    isFollowing = true;
  } else if (trackedBody.x < currentCenter.x - halfX) {
    nextX = trackedBody.x + halfX;
    isFollowing = true;
  }

  if (trackedBody.y > currentCenter.y + halfY) {
    nextY = trackedBody.y - halfY;
    isFollowing = true;
  } else if (trackedBody.y < currentCenter.y - halfY) {
    nextY = trackedBody.y + halfY;
    isFollowing = true;
  }

  return { center: { x: nextX, y: nextY }, isFollowing };
}

/** Converts physics world coords (Y-up) to SVG coords (Y-down). */
export function toSvgPoint(p: Point2D): Point2D {
  return { x: p.x, y: -p.y };
}

/** Converts client pointer position to physics world coords using the live SVG viewBox. */
export function clientToWorld(
  clientX: number,
  clientY: number,
  svgEl: SVGSVGElement,
  viewBox: { minX: number; minY: number; width: number; height: number }
): Point2D {
  const rect = svgEl.getBoundingClientRect();
  const rw = Math.max(1, rect.width);
  const rh = Math.max(1, rect.height);
  const nx = (clientX - rect.left) / rw;
  const ny = (clientY - rect.top) / rh;
  const svgX = viewBox.minX + nx * viewBox.width;
  const svgY = viewBox.minY + ny * viewBox.height;
  return { x: svgX, y: -svgY };
}

/** Zooms camera smoothly around a world pivot point without jumping. */
export function zoomCameraAt(
  camera: Camera2DState,
  factor: number,
  pivotWorld: Point2D,
  centerBefore: Point2D
): Camera2DState {
  const nextZoom = Math.max(0.25, Math.min(8, camera.zoom * factor));
  const actualFactor = nextZoom / camera.zoom;
  if (Math.abs(actualFactor - 1) < 1e-6) return camera;

  // Keep pivot anchored relative to the camera center
  const dx = pivotWorld.x - centerBefore.x;
  const dy = pivotWorld.y - centerBefore.y;
  const shiftX = dx - dx / actualFactor;
  const shiftY = dy - dy / actualFactor;

  return {
    ...camera,
    zoom: nextZoom,
    panX: camera.panX + shiftX,
    panY: camera.panY + shiftY,
  };
}

export function resetCameraPanZoom(camera: Camera2DState): Camera2DState {
  return { ...camera, zoom: 1, panX: 0, panY: 0 };
}

/** Computes a bounding box that encloses all provided points plus a margin. */
export function fitPointsBounds(points: readonly Point2D[], margin = 0.8): WorldBounds2D {
  if (points.length === 0) {
    return { minX: -5, maxX: 5, minY: -3, maxY: 3 };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  if (!Number.isFinite(minX)) {
    return { minX: -5, maxX: 5, minY: -3, maxY: 3 };
  }
  return {
    minX: minX - margin,
    maxX: maxX + margin,
    minY: minY - margin,
    maxY: maxY + margin,
  };
}
