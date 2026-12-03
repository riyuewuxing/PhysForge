import type { Viewport } from '@physforge/sim-sdk';
import { fitAtomicCamera, type AtomicCameraSafeRect } from './atomicCamera.js';
import { getPixelsPerMeter, worldToScreen } from './ViewportController.js';

interface CollisionCameraBody {
  id: string;
  shape: 'box' | 'ball';
  dynamic: boolean;
  x: number;
  y: number;
  halfW: number;
  halfH: number;
}

const finiteBody = (b: CollisionCameraBody) =>
  [b.x, b.y, b.halfW, b.halfH].every(Number.isFinite) && b.halfW > 0 && b.halfH > 0;

/** The two fixed barriers, not the first-impact neighborhood, determine
 * this compact docked view. The floor extensions outside the solid walls
 * are not reachable parts of the experiment. No current ball pose is fitted. */
export function fitB4CollisionCompactCamera(
  bodies: readonly CollisionCameraBody[], viewport: Viewport, safe: AtomicCameraSafeRect, docked: boolean
): Viewport | null {
  const { width, height } = viewport;
  if (!docked || !(width >= 680 && width <= 1040 && height >= 430 && height <= 660) ||
    width / height < 1.45) return null;
  const part = (id: string) => bodies.find(b => b.id === id && !b.dynamic && b.shape === 'box');
  const left = part('left-wall'), right = part('right-wall'), floor = part('floor');
  const balls = bodies.filter(b => b.dynamic);
  if (!left || !right || !floor || balls.length !== 2 ||
    !balls.some(b => b.id === 'b1' && b.shape === 'ball') ||
    !balls.some(b => b.id === 'b2' && b.shape === 'ball') ||
    ![left, right, floor, ...balls].every(finiteBody) ||
    left.x + left.halfW >= right.x - right.halfW) return null;
  const bounds = {
    minX: left.x - left.halfW, maxX: right.x + right.halfW,
    minY: Math.min(left.y - left.halfH, right.y - right.halfH, floor.y - floor.halfH),
    maxY: Math.max(left.y + left.halfH, right.y + right.halfH, floor.y + floor.halfH)
  };
  if (floor.x - floor.halfW > bounds.minX || floor.x + floor.halfW < bounds.maxX) return null;
  const lane = { ...safe, top: Math.max(44, safe.top) }; // no contact with the status line
  if (![lane.left, lane.right, lane.top, lane.bottom].every(Number.isFinite) ||
    lane.left < 0 || lane.right > width || lane.bottom > height) return null;
  const ppm = Math.min((lane.right - lane.left) / (bounds.maxX - bounds.minX),
    (lane.bottom - lane.top) / (bounds.maxY - bounds.minY));
  const scale = ppm / getPixelsPerMeter({ ...viewport, scale: 1 });
  if (!(scale > .58)) return null; // keep the original small-stage fallback when there is no gain
  const fit = fitAtomicCamera({ ...viewport, scale }, bounds, [], lane);
  if (!fit) return null;

  // Keep the fixed rail in the familiar lower-middle teaching band; only
  // spend available vertical slack, never crop either physical wall.
  const railY = floor.y + floor.halfH + Math.max(...balls.map(b => b.halfH));
  const railPixel = worldToScreen(0, railY, fit.camera).y;
  const shift = Math.max(lane.top - fit.contentBounds.top,
    Math.min(lane.bottom - fit.contentBounds.bottom, height * .64 - railPixel));
  return { ...fit.camera, offsetY: fit.camera.offsetY + shift };
}

/** A violation is exceptional (e.g. a changed solver/shape). Do not hide a
 * ball in that case: the caller can fall back to the existing tracking view.
 * Ordinary contact with either wall stays inside this fixed envelope. */
export function b4CollisionMassesFit(
  bodies: readonly CollisionCameraBody[], viewport: Viewport, safe: AtomicCameraSafeRect
): boolean {
  const dynamic = bodies.filter(b => b.dynamic);
  return dynamic.length === 2 && dynamic.every(b => {
    if (b.shape !== 'ball' || !finiteBody(b)) return false;
    const a = worldToScreen(b.x - b.halfW, b.y + b.halfH, viewport);
    const z = worldToScreen(b.x + b.halfW, b.y - b.halfH, viewport);
    return a.x >= safe.left && z.x <= safe.right && a.y >= safe.top && z.y <= safe.bottom;
  });
}
