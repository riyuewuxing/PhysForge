import { describe, expect, it } from 'vitest';
import type { Viewport } from '@physforge/sim-sdk';
import { fitAtomicCamera, type AtomicCameraContent, type AtomicCameraSafeRect } from './atomicCamera.js';

const viewport: Viewport = { width: 976, height: 720, dpr: 1, scale: 1, offsetX: 0, offsetY: 0 };
const compact: AtomicCameraSafeRect = { left: 24, right: 676, top: 24, bottom: 636 };
const bounds = { minX: -2.58, maxX: 2.42, minY: -1.6, maxY: 1.58 };
const compactBohrContent: readonly AtomicCameraContent[] = [
  { x: 1.29, y: -0.95, leftPx: 0, rightPx: 210, topPx: -8, bottomPx: 8 },
  { x: 1.64948, y: -1.19, leftPx: -15, rightPx: 84, topPx: -15, bottomPx: 15 }
];

describe('F04 atomic camera safe framing', () => {
  it('fits level labels, long ledger text, and the real probe hit target beside the control panel', () => {
    const fit = fitAtomicCamera(viewport, bounds, compactBohrContent, compact);

    expect(fit).not.toBeNull();
    expect(fit!.camera.scale).toBeLessThan(viewport.scale);
    expect(fit!.contentBounds.left).toBeGreaterThanOrEqual(compact.left - 1e-6);
    expect(fit!.contentBounds.right).toBeLessThanOrEqual(compact.right + 1e-6);
    expect(fit!.contentBounds.top).toBeGreaterThanOrEqual(compact.top - 1e-6);
    expect(fit!.contentBounds.bottom).toBeLessThanOrEqual(compact.bottom + 1e-6);
    expect(viewport.scale).toBe(1);
    expect(viewport.offsetX).toBe(0);
    expect(viewport.offsetY).toBe(0);
  });

  it('keeps the same world scale on both axes and preserves the wider initial camera when it fits', () => {
    const wide: Viewport = { width: 1360, height: 820, dpr: 1, scale: 0.8, offsetX: 0, offsetY: 0 };
    const safe: AtomicCameraSafeRect = { left: 24, right: 1280, top: 24, bottom: 760 };
    const fit = fitAtomicCamera(wide, bounds, compactBohrContent, safe);

    expect(fit).not.toBeNull();
    expect(fit!.camera.scale).toBeLessThanOrEqual(wide.scale);
    expect(fit!.camera.scale).toBeGreaterThan(0.1);
    expect(fit!.contentBounds.right - fit!.contentBounds.left).toBeLessThanOrEqual(safe.right - safe.left);
    expect(fit!.contentBounds.bottom - fit!.contentBounds.top).toBeLessThanOrEqual(safe.bottom - safe.top);
  });

  it('declines a fit when the safe stage is too small instead of returning non-finite camera values', () => {
    const impossible: AtomicCameraSafeRect = { left: 24, right: 100, top: 24, bottom: 80 };
    expect(fitAtomicCamera(viewport, bounds, compactBohrContent, impossible)).toBeNull();
  });
});
