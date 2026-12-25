/**
 * Pure, DOM-free geometric optics model for the thin convex lens bench (J10).
 *
 * Coordinate convention (in cm, isotropic scaling to world units):
 * - Origin (0, 0): optical center of the thin convex lens.
 * - +x: right (image side for real images); -x: left (object side).
 * - +y: upward; object stands upright at (-u, 0) -> (-u, h), h > 0.
 * - Object focal point F = (-f, 0), image focal point F' = (+f, 0).
 *
 * All rays are constructed from exact analytical directions and clipped against
 * the visible bench rectangle without ever clamping image x/y independently.
 */

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export interface Segment2D {
  readonly from: Point2D;
  readonly to: Point2D;
}

export interface Rect2D {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

export type ScreenReceiveStatus =
  | 'real-sharp'
  | 'real-blurred'
  | 'virtual-unreceivable'
  | 'parallel-no-image';

export interface ThinLensRayBundle {
  /** Incident ray segment from object tip to lens plane (or clipped). */
  readonly incident: Segment2D;
  /** Outgoing real ray segment for x >= 0, clipped to viewRectCm along true direction. */
  readonly outgoing: Segment2D | null;
  /** Exact outgoing direction vector (unnormalized analytical direction). */
  readonly outgoingDir: Point2D;
  /** Dashed backward extension for virtual images (u < f), clipped to viewRectCm. */
  readonly virtualExtension: Segment2D | null;
}

export interface ThinLensGeometry {
  readonly focalLengthCm: number;
  readonly objectDistCm: number;
  readonly objectHeightCm: number;
  readonly screenDistCm: number;
  readonly imageType: 1 | 0 | -1;
  readonly imageDistCm: number | null;
  readonly signedMagnification: number | null;
  readonly magnificationAbs: number | null;
  readonly imageHeightCm: number | null;
  readonly imagePointCm: Point2D | null;
  readonly imageInView: boolean;
  readonly screenInView: boolean;
  readonly screenStatus: ScreenReceiveStatus;
  /** Non-null when image exists (real or virtual) but lies outside viewRectCm. */
  readonly offscreenHint: {
    readonly side: 'left' | 'right';
    readonly imageType: 1 | -1;
    readonly imageDistCm: number;
    readonly signedMagnification: number;
  } | null;
  readonly viewRectCm: Rect2D;
  readonly worldPerCm: number;
  readonly objectBaseCm: Point2D;
  readonly objectTipCm: Point2D;
  readonly focalLeftCm: Point2D;
  readonly focalRightCm: Point2D;
  /** Ray 1: parallel to axis (-u,h)->(0,h), refracts along (f,-h) through (+f,0). */
  readonly parallelRay: ThinLensRayBundle;
  /** Ray 2: through optical center (-u,h)->(0,0), continues straight along (u,-h). */
  readonly centralRay: ThinLensRayBundle;
  /** Ray 3: through object focus (-f,0) when definable within lens aperture, exits parallel. */
  readonly focalRay: ThinLensRayBundle | null;
}

export interface ScreenBox {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export interface ScreenSegment {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

export interface RayArrowTriangle {
  readonly tip: Point2D;
  readonly left: Point2D;
  readonly right: Point2D;
  readonly anchor: Point2D;
  readonly dir: Point2D;
}

/**
 * Computes a ray direction arrowhead centered at P(t) = P1 + t * (P2 - P1).
 * Strictly translation-invariant and collinear with segment (x1, y1) -> (x2, y2).
 */
export function computeRayArrowGeometry(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  t = 0.55,
  headSize = 7
): RayArrowTriangle | null {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (!Number.isFinite(len) || len < 16) return null;
  const ux = dx / len;
  const uy = dy / len;
  const mx = x1 + t * dx;
  const my = y1 + t * dy;
  return {
    tip: { x: mx + ux * headSize * 0.5, y: my + uy * headSize * 0.5 },
    left: { x: mx - ux * headSize * 0.6 - uy * headSize * 0.45, y: my - uy * headSize * 0.6 + ux * headSize * 0.45 },
    right: { x: mx - ux * headSize * 0.6 + uy * headSize * 0.45, y: my - uy * headSize * 0.6 - ux * headSize * 0.45 },
    anchor: { x: mx, y: my },
    dir: { x: ux, y: uy },
  };
}

export function expandScreenBox(b: ScreenBox, pad: number): ScreenBox {
  return { left: b.left - pad, right: b.right + pad, top: b.top - pad, bottom: b.bottom + pad };
}

export function screenBoxesOverlap(a: ScreenBox, b: ScreenBox): boolean {
  return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
}

export function screenBoxIntersectsSegment(r: ScreenBox, s: ScreenSegment): boolean {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  let t0 = 0;
  let t1 = 1;
  const p = [-dx, dx, -dy, dy];
  const q = [s.x1 - r.left, r.right - s.x1, s.y1 - r.top, r.bottom - s.y1];
  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]!) < 1e-12) {
      if (q[i]! < 0) return false;
    } else {
      const t = q[i]! / p[i]!;
      if (p[i]! < 0) {
        if (t > t1) return false;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
    }
  }
  return t0 <= t1;
}

export interface LabelPlacementResult {
  readonly box: ScreenBox;
  readonly mode: 'candidate' | 'readout';
  readonly hits: number;
}

/**
 * Picks the first collision-free candidate box inside `bounds` avoiding all
 * ray/structure segments and obstacle boxes. Falls back to the dedicated
 * readout area (or minimum-collision position inside `bounds`).
 */
export function placeOpticsLabel(input: {
  width: number;
  height: number;
  bounds: ScreenBox;
  candidates: ReadonlyArray<{ x: number; y: number }>;
  obstacleSegments: readonly ScreenSegment[];
  obstacleBoxes: readonly ScreenBox[];
  fallbackReadoutTopLeft?: { x: number; y: number };
  pad?: number;
}): LabelPlacementResult {
  const pad = input.pad ?? 4;
  const maxL = Math.max(input.bounds.left, input.bounds.right - input.width);
  const maxT = Math.max(input.bounds.top, input.bounds.bottom - input.height);
  const clampBox = (x: number, y: number): ScreenBox => {
    const left = Math.max(input.bounds.left, Math.min(maxL, x));
    const top = Math.max(input.bounds.top, Math.min(maxT, y));
    return { left, top, right: left + input.width, bottom: top + input.height };
  };
  const countHits = (box: ScreenBox): number => {
    const padded = expandScreenBox(box, pad);
    let hits = 0;
    for (const ob of input.obstacleBoxes) {
      if (screenBoxesOverlap(padded, ob)) hits++;
    }
    for (const seg of input.obstacleSegments) {
      if (screenBoxIntersectsSegment(padded, seg)) hits++;
    }
    return hits;
  };

  let best: { box: ScreenBox; hits: number } | null = null;
  for (const cand of input.candidates) {
    const box = clampBox(cand.x, cand.y);
    const hits = countHits(box);
    if (hits === 0) return { box, mode: 'candidate', hits: 0 };
    if (!best || hits < best.hits) best = { box, hits };
  }
  if (input.fallbackReadoutTopLeft) {
    const fb = clampBox(input.fallbackReadoutTopLeft.x, input.fallbackReadoutTopLeft.y);
    const fbHits = countHits(fb);
    if (fbHits === 0) return { box: fb, mode: 'readout', hits: 0 };
    if (!best || fbHits <= best.hits) return { box: fb, mode: 'readout', hits: fbHits };
  }
  return {
    box: best ? best.box : clampBox(input.bounds.left, input.bounds.top),
    mode: 'readout',
    hits: best ? best.hits : 0,
  };
}

export const THIN_LENS_FOCUS_EPS_CM = 1e-6;
export const THIN_LENS_WORLD_PER_CM = 1 / 32;
export const THIN_LENS_OBJECT_HEIGHT_CM = 16;
export const THIN_LENS_APERTURE_HALF_CM = 34;

export const DEFAULT_LENS_VIEW_RECT_CM: Rect2D = {
  minX: -76.8,
  maxX: 76.8,
  minY: -36.48,
  maxY: 36.48,
};

export function cmToWorld(pt: Point2D, worldPerCm = THIN_LENS_WORLD_PER_CM): Point2D {
  return { x: pt.x * worldPerCm, y: pt.y * worldPerCm };
}

export function isPointInRect(pt: Point2D, rect: Rect2D, eps = 1e-9): boolean {
  return (
    pt.x >= rect.minX - eps &&
    pt.x <= rect.maxX + eps &&
    pt.y >= rect.minY - eps &&
    pt.y <= rect.maxY + eps
  );
}

/**
 * Clips the parametric ray P(t) = origin + t * dir for t in [tMin, tMax]
 * against an axis-aligned rectangle using exact Liang-Barsky intervals.
 */
export function clipRayToRect(
  origin: Point2D,
  dir: Point2D,
  rect: Rect2D,
  tMin = 0,
  tMax = Number.POSITIVE_INFINITY
): Segment2D | null {
  let lo = tMin;
  let hi = tMax;

  const axes: ReadonlyArray<{ o: number; d: number; min: number; max: number }> = [
    { o: origin.x, d: dir.x, min: rect.minX, max: rect.maxX },
    { o: origin.y, d: dir.y, min: rect.minY, max: rect.maxY },
  ];

  for (const { o, d, min, max } of axes) {
    if (Math.abs(d) < 1e-12) {
      if (o < min - 1e-12 || o > max + 1e-12) return null;
      continue;
    }
    const inv = 1 / d;
    let t1 = (min - o) * inv;
    let t2 = (max - o) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > lo) lo = t1;
    if (t2 < hi) hi = t2;
    if (lo > hi + 1e-12) return null;
  }

  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi < lo - 1e-12) {
    return null;
  }
  const tStart = lo;
  const tEnd = Math.max(lo, hi);
  return {
    from: { x: origin.x + dir.x * tStart, y: origin.y + dir.y * tStart },
    to: { x: origin.x + dir.x * tEnd, y: origin.y + dir.y * tEnd },
  };
}

/**
 * Evaluates screen reception status at screen position x = screenDistCm > 0.
 */
export function evaluateScreenStatus(
  imageType: 1 | 0 | -1,
  imageDistCm: number | null,
  screenDistCm: number
): ScreenReceiveStatus {
  if (imageType === 0 || imageDistCm === null) return 'parallel-no-image';
  if (imageType < 0) return 'virtual-unreceivable';
  const sharpTolCm = Math.max(1.0, 0.02 * Math.abs(imageDistCm));
  return Math.abs(screenDistCm - imageDistCm) <= sharpTolCm ? 'real-sharp' : 'real-blurred';
}

export function computeThinLensGeometry(input: {
  focalLengthCm: number;
  objectDistCm: number;
  screenDistCm: number;
  objectHeightCm?: number;
  viewRectCm?: Rect2D;
  worldPerCm?: number;
}): ThinLensGeometry {
  const f = Math.max(5, input.focalLengthCm);
  const u = Math.max(2, input.objectDistCm);
  const s = Math.max(5, input.screenDistCm);
  const h = input.objectHeightCm ?? THIN_LENS_OBJECT_HEIGHT_CM;
  const viewRectCm = input.viewRectCm ?? DEFAULT_LENS_VIEW_RECT_CM;
  const worldPerCm = input.worldPerCm ?? THIN_LENS_WORLD_PER_CM;

  const denom = u - f;
  const isAtFocus = Math.abs(denom) <= THIN_LENS_FOCUS_EPS_CM;

  const imageDistCm = isAtFocus ? null : (f * u) / denom;
  const signedMagnification = imageDistCm === null ? null : -imageDistCm / u;
  const magnificationAbs = signedMagnification === null ? null : Math.abs(signedMagnification);
  const imageHeightCm = signedMagnification === null ? null : signedMagnification * h;
  const imageType: 1 | 0 | -1 = imageDistCm === null ? 0 : imageDistCm > 0 ? 1 : -1;
  const imagePointCm: Point2D | null =
    imageDistCm !== null && imageHeightCm !== null ? { x: imageDistCm, y: imageHeightCm } : null;

  const imageInView = imagePointCm !== null && isPointInRect(imagePointCm, viewRectCm);
  const screenInView = s >= viewRectCm.minX && s <= viewRectCm.maxX;
  const screenStatus = evaluateScreenStatus(imageType, imageDistCm, s);

  const offscreenHint =
    imageType !== 0 && imageDistCm !== null && signedMagnification !== null && !imageInView
      ? {
          side: (imageDistCm > 0 ? 'right' : 'left') as 'left' | 'right',
          imageType: imageType as 1 | -1,
          imageDistCm,
          signedMagnification,
        }
      : null;

  const objectBaseCm: Point2D = { x: -u, y: 0 };
  const objectTipCm: Point2D = { x: -u, y: h };
  const focalLeftCm: Point2D = { x: -f, y: 0 };
  const focalRightCm: Point2D = { x: f, y: 0 };

  const rightHalfRect: Rect2D = {
    minX: Math.max(0, viewRectCm.minX),
    maxX: viewRectCm.maxX,
    minY: viewRectCm.minY,
    maxY: viewRectCm.maxY,
  };
  const leftHalfRect: Rect2D = {
    minX: viewRectCm.minX,
    maxX: Math.min(0, viewRectCm.maxX),
    minY: viewRectCm.minY,
    maxY: viewRectCm.maxY,
  };

  // Ray 1: Parallel incident (-u, h) -> (0, h), refracts along (f, -h) through (+f, 0)
  const pLensHit: Point2D = { x: 0, y: h };
  const pOutDir: Point2D = { x: f, y: -h };
  const parallelRay: ThinLensRayBundle = {
    incident: { from: objectTipCm, to: pLensHit },
    outgoing: clipRayToRect(pLensHit, pOutDir, rightHalfRect, 0),
    outgoingDir: pOutDir,
    virtualExtension:
      imageType === -1 && imageDistCm !== null
        ? clipRayToRect(pLensHit, { x: -f, y: h }, leftHalfRect, 0, Math.abs(imageDistCm) / f)
        : null,
  };

  // Ray 2: Through optical center (-u, h) -> (0, 0), continues along (u, -h)
  const cOrigin: Point2D = { x: 0, y: 0 };
  const cOutDir: Point2D = { x: u, y: -h };
  const centralRay: ThinLensRayBundle = {
    incident: { from: objectTipCm, to: cOrigin },
    outgoing: clipRayToRect(cOrigin, cOutDir, rightHalfRect, 0),
    outgoingDir: cOutDir,
    virtualExtension:
      imageType === -1 && imageDistCm !== null
        ? clipRayToRect(
            objectTipCm,
            { x: -u, y: h },
            leftHalfRect,
            0,
            Math.max(0, (Math.abs(imageDistCm) - u) / u)
          )
        : null,
  };

  // Ray 3: Through object focal point (-f, 0), hits lens at (0, yLens), exits horizontally (+1, 0)
  let focalRay: ThinLensRayBundle | null = null;
  if (!isAtFocus) {
    const yLens = (-h * f) / (u - f);
    if (Number.isFinite(yLens) && Math.abs(yLens) <= THIN_LENS_APERTURE_HALF_CM) {
      const fLensHit: Point2D = { x: 0, y: yLens };
      const fOutDir: Point2D = { x: 1, y: 0 };
      focalRay = {
        incident: { from: objectTipCm, to: fLensHit },
        outgoing: clipRayToRect(fLensHit, fOutDir, rightHalfRect, 0),
        outgoingDir: fOutDir,
        virtualExtension:
          imageType === -1 && imageDistCm !== null
            ? clipRayToRect(fLensHit, { x: -1, y: 0 }, leftHalfRect, 0, Math.abs(imageDistCm))
            : null,
      };
    }
  }

  return {
    focalLengthCm: f,
    objectDistCm: u,
    objectHeightCm: h,
    screenDistCm: s,
    imageType,
    imageDistCm,
    signedMagnification,
    magnificationAbs,
    imageHeightCm,
    imagePointCm,
    imageInView,
    screenInView,
    screenStatus,
    offscreenHint,
    viewRectCm,
    worldPerCm,
    objectBaseCm,
    objectTipCm,
    focalLeftCm,
    focalRightCm,
    parallelRay,
    centralRay,
    focalRay,
  };
}
