import type { Viewport } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import {
  chooseNiceMeterStep,
  drawInfiniteParallaxShaft,
  drawInfiniteParallaxTrack,
  resolveDeadZoneCamera1D,
} from './motionCameraKit.js';

function makeStubCtx(): { ctx: CanvasRenderingContext2D; drawCalls: number } {
  let drawCalls = 0;
  const noop = () => {
    drawCalls += 1;
  };
  const ctx = {
    save: () => {},
    restore: () => {},
    beginPath: () => {},
    closePath: () => {},
    stroke: noop,
    fill: noop,
    setLineDash: () => {},
    measureText: (t: string) => ({ width: t.length * 7 }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    moveTo: () => {},
    lineTo: () => {},
    rect: () => {},
    roundRect: () => {},
    fillRect: noop,
    strokeRect: noop,
    fillText: noop,
    globalAlpha: 1,
  } as unknown as CanvasRenderingContext2D;
  return { ctx, get drawCalls() { return drawCalls; } };
}

describe('motionCameraKit (死区跟拍相机与开放视差无限轨道)', () => {
  it('keeps camera completely stationary inside the dead zone while the body moves freely', () => {
    const cfg = {
      originWorld: -2.0,
      scaleWorldPerM: 0.4,
      deadZoneMaxWorld: -1.0, // 正向死区行程 = 2.5 m
      deadZoneMinWorld: -2.2, // 负向死区行程 = -0.5 m
    };

    const atOrigin = resolveDeadZoneCamera1D(0, cfg);
    expect(atOrigin.camM).toBe(0);
    expect(atOrigin.isFollowing).toBe(false);
    expect(atOrigin.followDir).toBe(0);
    expect(atOrigin.bodyWorld).toBeCloseTo(-2.0, 8);

    const mid = resolveDeadZoneCamera1D(1.5, cfg);
    expect(mid.camM).toBe(0);
    expect(mid.isFollowing).toBe(false);
    expect(mid.bodyWorld).toBeCloseTo(-2.0 + 1.5 * 0.4, 8);
    expect(mid.mapMeterToWorld(0)).toBeCloseTo(-2.0, 8);
    expect(mid.mapMeterToWorld(1.5)).toBeCloseTo(mid.bodyWorld, 8);
  });

  it('transitions seamlessly into forward follow mode at deadZoneMaxWorld with zero discontinuity', () => {
    const cfg = {
      originWorld: -2.0,
      scaleWorldPerM: 0.4,
      deadZoneMaxWorld: -1.0, // 边界位于 x = 2.5 m
    };

    const justBefore = resolveDeadZoneCamera1D(2.4999, cfg);
    const exactEdge = resolveDeadZoneCamera1D(2.5, cfg);
    const justAfter = resolveDeadZoneCamera1D(2.5001, cfg);
    const farRun = resolveDeadZoneCamera1D(15.0, cfg);

    expect(justBefore.isFollowing).toBe(false);
    expect(exactEdge.camM).toBeCloseTo(0, 8);
    expect(exactEdge.bodyWorld).toBeCloseTo(-1.0, 8);
    expect(Math.abs(justAfter.bodyWorld - justBefore.bodyWorld)).toBeLessThan(1e-3);
    expect(Math.abs(justAfter.camM - justBefore.camM)).toBeLessThan(1e-3);

    expect(farRun.isFollowing).toBe(true);
    expect(farRun.followDir).toBe(1);
    expect(farRun.bodyWorld).toBeCloseTo(-1.0, 8);
    expect(farRun.camM).toBeCloseTo(12.5, 8);
    // 0m 起跑标志桩应已向左远移出视野
    expect(farRun.mapMeterToWorld(0)).toBeCloseTo(-2.0 - 12.5 * 0.4, 8);
    expect(farRun.mapMeterToWorld(15.0)).toBeCloseTo(-1.0, 8);
  });

  it('supports symmetric negative-direction turnaround dead zone and reverse following', () => {
    const cfg = {
      originWorld: -1.8,
      scaleWorldPerM: 0.2,
      deadZoneMinWorld: -2.1, // 负向死区 = -1.5 m
      deadZoneMaxWorld: -0.4, // 正向死区 = +7.0 m
    };

    const revInside = resolveDeadZoneCamera1D(-1.0, cfg);
    expect(revInside.isFollowing).toBe(false);
    expect(revInside.camM).toBe(0);
    expect(revInside.bodyWorld).toBeCloseTo(-2.0, 8);

    const revFollow = resolveDeadZoneCamera1D(-8.0, cfg);
    expect(revFollow.isFollowing).toBe(true);
    expect(revFollow.followDir).toBe(-1);
    expect(revFollow.bodyWorld).toBeCloseTo(-2.1, 8);
    expect(revFollow.camM).toBeCloseTo(-6.5, 8);
    expect(revFollow.mapMeterToWorld(-8.0)).toBeCloseTo(-2.1, 8);
  });

  it('maintains exact round-trip inverse coordinate mapping across all regimes', () => {
    const cfg = {
      originWorld: -1.5,
      scaleWorldPerM: 0.35,
      deadZoneMinWorld: -2.0,
      deadZoneMaxWorld: 0.6,
    };
    for (const pos of [-25, -1.2, 0, 3.1, 6.0, 42.7]) {
      const cam = resolveDeadZoneCamera1D(pos, cfg);
      for (const probe of [-10, 0, pos, pos + 3.7]) {
        const w = cam.mapMeterToWorld(probe);
        expect(cam.mapWorldToMeter(w)).toBeCloseTo(probe, 8);
      }
    }
  });

  it('selects clean 1-2-5 meter tick steps and renders track/shaft headlessly without errors', () => {
    expect(chooseNiceMeterStep(6)).toBe(1);
    expect(chooseNiceMeterStep(14)).toBe(2);
    expect(chooseNiceMeterStep(35)).toBe(5);
    expect(chooseNiceMeterStep(70)).toBe(10);

    const vp: Viewport = { width: 960, height: 540, dpr: 1, scale: 1, offsetX: 0, offsetY: 0, theme: 'chalkboard' };
    const camX = resolveDeadZoneCamera1D(12.4, { originWorld: -2.0, scaleWorldPerM: 0.4, deadZoneMaxWorld: -1.0 });
    const stubX = makeStubCtx();
    const trackGeom = drawInfiniteParallaxTrack(stubX.ctx, vp, camX, {
      leftWorldX: -2.5,
      rightWorldX: 0.5,
      trackWorldY: -0.35,
      thicknessPx: 12,
      isPaper: false,
      bodyPosM: 12.4,
    });
    expect(trackGeom.rightScreenX).toBeGreaterThan(trackGeom.leftScreenX);
    expect(stubX.drawCalls).toBeGreaterThan(10);

    const camY = resolveDeadZoneCamera1D(18.5, { originWorld: -0.6, scaleWorldPerM: 0.12, deadZoneMaxWorld: 0.4 });
    const stubY = makeStubCtx();
    const shaftGeom = drawInfiniteParallaxShaft(stubY.ctx, vp, camY, {
      centerWorldX: -0.8,
      widthWorld: 1.4,
      bottomWorldY: -1.1,
      topWorldY: 1.3,
      isPaper: true,
      bodyPosM: 18.5,
    });
    expect(shaftGeom.bottomScreenY).toBeGreaterThan(shaftGeom.topScreenY);
    expect(stubY.drawCalls).toBeGreaterThan(10);
  });

  it('keeps follow-mode badge strictly inside viewport bounds even when track or shaft sits near bottom edge', () => {
    const rects: Array<{ x: number; y: number; w: number; h: number }> = [];
    const ctx = {
      save: () => {},
      restore: () => {},
      beginPath: () => {},
      closePath: () => {},
      stroke: () => {},
      fill: () => {},
      setLineDash: () => {},
      measureText: (t: string) => ({ width: t.length * 7 }),
      createLinearGradient: () => ({ addColorStop: () => {} }),
      moveTo: () => {},
      lineTo: () => {},
      rect: () => {},
      roundRect: (x: number, y: number, w: number, h: number) => rects.push({ x, y, w, h }),
      fillRect: () => {},
      strokeRect: () => {},
      fillText: () => {},
      globalAlpha: 1,
    } as unknown as CanvasRenderingContext2D;

    const vp: Viewport = { width: 960, height: 540, dpr: 1, scale: 1, offsetX: 0, offsetY: 0, theme: 'chalkboard' };
    // Track placed very close to bottom edge (should flip badge cleanly above track)
    const camX = resolveDeadZoneCamera1D(20, { originWorld: -2.0, scaleWorldPerM: 0.4, deadZoneMaxWorld: -1.0 });
    drawInfiniteParallaxTrack(ctx, vp, camX, {
      leftWorldX: -2.5,
      rightWorldX: 2.5,
      trackWorldY: -2.5,
      thicknessPx: 10,
      isPaper: false,
      bodyPosM: 20,
    });
    const trackBadge = rects[rects.length - 1]!;
    expect(trackBadge.x).toBeGreaterThanOrEqual(8);
    expect(trackBadge.x + trackBadge.w).toBeLessThanOrEqual(vp.width - 8);
    expect(trackBadge.y).toBeGreaterThanOrEqual(8);
    expect(trackBadge.y + trackBadge.h).toBeLessThanOrEqual(vp.height - 6);

    // Shaft placed close to bottom edge (badge stays inside bottom inner margin)
    const camY = resolveDeadZoneCamera1D(20, { originWorld: -1.2, scaleWorldPerM: 0.24, deadZoneMaxWorld: -0.6 });
    drawInfiniteParallaxShaft(ctx, vp, camY, {
      centerWorldX: -0.4,
      widthWorld: 2.2,
      bottomWorldY: -2.4,
      topWorldY: 2.1,
      isPaper: false,
      bodyPosM: 20,
    });
    const shaftBadge = rects[rects.length - 1]!;
    expect(shaftBadge.x).toBeGreaterThanOrEqual(8);
    expect(shaftBadge.x + shaftBadge.w).toBeLessThanOrEqual(vp.width - 8);
    expect(shaftBadge.y).toBeGreaterThanOrEqual(0);
    expect(shaftBadge.y + shaftBadge.h).toBeLessThanOrEqual(vp.height - 4);
  });
});
