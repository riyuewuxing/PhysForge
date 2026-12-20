import { describe, expect, it } from 'vitest';
import {
  computeSafeViewBox,
  createDefaultCamera2D,
  fitPointsBounds,
  resetCameraPanZoom,
  resolveDeadZoneCamera2D,
  toSvgPoint,
  zoomCameraAt,
} from './Camera2D.js';

describe('V5 Camera2D', () => {
  it('maps physics Y-up coordinates into SVG Y-down viewBox with safe margins', () => {
    const bounds = { minX: -5, maxX: 5, minY: -2, maxY: 4 };
    const cam = createDefaultCamera2D(bounds);
    const vb = computeSafeViewBox(cam, 1440, 900, { left: 40, right: 1120, top: 40, bottom: 720 }, bounds);
    expect(vb.pixelsPerUnit).toBeGreaterThan(0);
    expect(vb.width).toBeGreaterThan(10);
    expect(vb.height).toBeGreaterThan(6);
    const svgTop = toSvgPoint({ x: 0, y: 4 });
    expect(svgTop.y).toBe(-4);
  });

  it('keeps camera still inside dead-zone and follows smoothly once outside', () => {
    const inside = resolveDeadZoneCamera2D({ x: 0, y: 0 }, { x: 1, y: 0.5 }, {
      visibleWidth: 10,
      visibleHeight: 6,
      deadZoneRatioX: 0.3,
      deadZoneRatioY: 0.3,
    });
    expect(inside.isFollowing).toBe(false);
    expect(inside.center).toEqual({ x: 0, y: 0 });

    const outside = resolveDeadZoneCamera2D({ x: 0, y: 0 }, { x: 5, y: 0 }, {
      visibleWidth: 10,
      visibleHeight: 6,
      deadZoneRatioX: 0.3,
      deadZoneRatioY: 0.3,
    });
    expect(outside.isFollowing).toBe(true);
    expect(outside.center.x).toBeCloseTo(2, 10);
    expect(outside.center.y).toBeCloseTo(0, 10);
  });

  it('zooms around pivot and resets cleanly', () => {
    const cam = createDefaultCamera2D({ minX: -4, maxX: 4, minY: -3, maxY: 3 });
    const zoomed = zoomCameraAt(cam, 2, { x: 2, y: 1 }, { x: 0, y: 0 });
    expect(zoomed.zoom).toBeCloseTo(2, 8);
    expect(zoomed.panX).toBeCloseTo(1, 8);
    expect(zoomed.panY).toBeCloseTo(0.5, 8);
    const reset = resetCameraPanZoom(zoomed);
    expect(reset.zoom).toBe(1);
    expect(reset.panX).toBe(0);
    expect(reset.panY).toBe(0);
  });

  it('handles empty or non-finite points in fitPointsBounds', () => {
    expect(fitPointsBounds([]).maxX).toBeGreaterThan(0);
    const b = fitPointsBounds([{ x: -2, y: 1 }, { x: Number.NaN, y: 5 }, { x: 3, y: -1 }], 0.5);
    expect(b).toEqual({ minX: -2.5, maxX: 3.5, minY: -1.5, maxY: 1.5 });
  });
});
