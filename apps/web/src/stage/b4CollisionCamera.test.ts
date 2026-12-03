import { describe, expect, it } from 'vitest';
import { b4CollisionMassesFit, fitB4CollisionCompactCamera } from './b4CollisionCamera.js';
import { getPixelsPerMeter, worldToScreen } from './ViewportController.js';

function world(x1 = -1.8, x2 = .6) {
  // Classroom fixture mirrored from the real apparatus: center x=±3.8,
  // thickness .30, height 4. Floor tails are outside the wall corridor.
  return [
    { id: 'left-wall', shape: 'box' as const, dynamic: false, x: -3.8, y: 0, halfW: .15, halfH: 2 },
    { id: 'right-wall', shape: 'box' as const, dynamic: false, x: 3.8, y: 0, halfW: .15, halfH: 2 },
    { id: 'floor', shape: 'box' as const, dynamic: false, x: 0, y: -1.35, halfW: 5, halfH: .15 },
    { id: 'b1', shape: 'ball' as const, dynamic: true, x: x1, y: -.95, halfW: .25, halfH: .25 },
    { id: 'b2', shape: 'ball' as const, dynamic: true, x: x2, y: -.95, halfW: .25, halfH: .25 }
  ];
}
const vp = { width: 944, height: 582, dpr: 1, scale: .58, offsetX: 47.2, offsetY: 0 };
const safeFor = (w: number, h: number) => ({ left: 28, right: w - 28, top: 28, bottom: h - 24 });
const safe = safeFor(vp.width, vp.height);

describe('B4 docked compact collision view', () => {
  it('grows the 720 presentation masses while keeping the full fixed walls', () => {
    const view = fitB4CollisionCompactCamera(world(), vp, safe, true)!;
    const leftTop = worldToScreen(-3.95, 2, view);
    const rightBottom = worldToScreen(3.95, -2, view);
    expect(leftTop.x).toBeGreaterThanOrEqual(safe.left - 1e-8);
    expect(rightBottom.x).toBeLessThanOrEqual(safe.right + 1e-8);
    expect(leftTop.y).toBeGreaterThanOrEqual(44 - 1e-8);
    expect(rightBottom.y).toBeLessThanOrEqual(safe.bottom + 1e-8);
    expect(getPixelsPerMeter(vp) * .5).toBeCloseTo(40.5072, 5);
    expect(getPixelsPerMeter(view) * .5).toBeCloseTo(56.202531646, 6);
    expect(worldToScreen(0, -.95, view).y).toBeLessThan(vp.height * .66);
  });

  it('does not follow the balls from first transfer through either later wall', () => {
    const initial = world();
    const original = structuredClone(initial);
    const view = fitB4CollisionCompactCamera(initial, vp, safe, true)!;
    for (const sample of [
      [ -1.8, .6 ], [ .10, .60 ], [ .10, 3.40 ], [ 2.90, 3.40 ], [ -3.40, -2.90 ]
    ] as const) {
      const b = world(sample[0], sample[1]);
      expect(fitB4CollisionCompactCamera(b, vp, safe, true)).toEqual(view);
      expect(b4CollisionMassesFit(b, view, safe)).toBe(true);
    }
    expect(initial).toEqual(original);
    expect(b4CollisionMassesFit(world(.1, 5), view, safe)).toBe(false);
  });

  it('keeps studio, unsuitable compact shapes, and wide/4K on the old camera path', () => {
    expect(fitB4CollisionCompactCamera(world(), vp, safe, false)).toBeNull();
    for (const [width, height] of [[360, 420], [680, 620], [944, 420], [1041, 620], [1462, 913], [2979, 1937]] as const) {
      expect(fitB4CollisionCompactCamera(world(), { ...vp, width, height }, safeFor(width, height), true)).toBeNull();
    }
    expect(fitB4CollisionCompactCamera(world().slice(1), vp, safe, true)).toBeNull();
    expect(fitB4CollisionCompactCamera(world(), vp, { ...safe, right: 40 }, true)).toBeNull();
  });
});
