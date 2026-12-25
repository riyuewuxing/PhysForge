import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { opticsComboEngine, type OpticsComboParams } from './engine.js';
import { computeRayArrowGeometry, computeThinLensGeometry } from './lensGeometry.js';
import { opticsComboPlugin } from './plugin.js';

function makeParams(patch: Partial<OpticsComboParams>): OpticsComboParams {
  return resolvePluginParams(opticsComboPlugin.paramSchema, patch) as OpticsComboParams;
}

describe('gk-optics-thin-lens-mirror-combo physics engine', () => {
  it('computes exact TIR escape radius R = H/sqrt(n^2 - 1) and apparent depth H/n', () => {
    // n = sqrt(2) ~ 1.41421356 -> C = 45 deg, R = H
    const p = makeParams({ mode: 'water-tir-circle', refractiveIndexN: Math.SQRT2, sourceDepthM: 1.5 });
    const s = opticsComboEngine.createInitialState(p);
    expect(s.criticalAngleDeg).toBeCloseTo(45, 4);
    expect(s.escapeRadiusM).toBeCloseTo(1.5, 4);
    expect(s.apparentDepthM).toBeCloseTo(1.5 / Math.SQRT2, 5);
  });

  it('produces real magnified image when f < u < 2f', () => {
    const s = opticsComboEngine.createInitialState(
      makeParams({ mode: 'thin-lens-formula', focalLengthCm: 20, objectDistCm: 30 })
    );
    expect(s.imageType).toBe(1);
    expect(s.imageDistCm).toBeCloseTo(60, 5);
    expect(s.magnification).toBeCloseTo(2.0, 5);
  });

  it('produces virtual upright magnified image when u < f', () => {
    const s = opticsComboEngine.createInitialState(
      makeParams({ mode: 'thin-lens-formula', focalLengthCm: 20, objectDistCm: 12 })
    );
    expect(s.imageType).toBe(-1);
    expect(s.imageDistCm).toBeCloseTo(-30, 5);
    expect(s.magnification).toBeCloseTo(2.5, 5);
  });

  it('passes Snell critical angle and Gauss lens invariants', () => {
    const p = makeParams({ mode: 'thin-lens-formula', refractiveIndexN: 1.5, sourceDepthM: 1.0, focalLengthCm: 20, objectDistCm: 50 });
    const s = opticsComboEngine.createInitialState(p);
    expect(opticsComboEngine.checkInvariants!(s, s, p).every((i) => i.passed)).toBe(true);
  });

  it('matches the exact 5-case thin lens table with signed magnification and focus handling (J10 P0)', () => {
    const cases: Array<{
      f: number;
      u: number;
      expectedType: 1 | 0 | -1;
      expectedV: number | null;
      expectedSignedM: number | null;
    }> = [
      { f: 20, u: 18, expectedType: -1, expectedV: -180, expectedSignedM: 10 },
      { f: 20, u: 20, expectedType: 0, expectedV: null, expectedSignedM: null },
      { f: 20, u: 22, expectedType: 1, expectedV: 220, expectedSignedM: -10 },
      { f: 20, u: 30, expectedType: 1, expectedV: 60, expectedSignedM: -2 },
      { f: 10, u: 30, expectedType: 1, expectedV: 15, expectedSignedM: -0.5 },
    ];

    for (const c of cases) {
      const p = makeParams({ mode: 'thin-lens-formula', focalLengthCm: c.f, objectDistCm: c.u });
      const s = opticsComboEngine.createInitialState(p);
      const obs = opticsComboEngine.computeObservables(s, p);
      expect(s.imageType).toBe(c.expectedType);
      if (c.expectedType === 0) {
        expect(s.imageDistCm).toBeNull();
        expect((s as unknown as { signedMagnification?: number | null }).signedMagnification).toBeNull();
        expect('imageDistCm' in obs).toBe(false);
        expect('magnification' in obs).toBe(false);
        expect('signedMagnification' in obs).toBe(false);
        expect(Object.values(obs).every((val) => Number.isFinite(val) && val !== 999 && val !== 99)).toBe(true);
      } else {
        expect(s.imageDistCm).toBeCloseTo(c.expectedV!, 8);
        expect((s as unknown as { signedMagnification?: number | null }).signedMagnification).toBeCloseTo(c.expectedSignedM!, 8);
        expect(s.magnification).toBeCloseTo(Math.abs(c.expectedSignedM!), 8);
        expect(obs.imageDistCm).toBeCloseTo(c.expectedV!, 8);
        expect(obs.signedMagnification).toBeCloseTo(c.expectedSignedM!, 8);
        expect(obs.magnification).toBeCloseTo(Math.abs(c.expectedSignedM!), 8);
      }
    }
  });

  it('distinguishes near-focus finite images u = f ± 0.1 cm from exact focus (J10 P0)', () => {
    const pPlus = makeParams({ mode: 'thin-lens-formula', focalLengthCm: 20, objectDistCm: 20.1 });
    const sPlus = opticsComboEngine.createInitialState(pPlus);
    expect(sPlus.imageType).toBe(1);
    expect(sPlus.imageDistCm).toBeCloseTo((20 * 20.1) / 0.1, 6);
    expect((sPlus as unknown as { signedMagnification?: number | null }).signedMagnification).toBeCloseTo(-200, 6);

    const pMinus = makeParams({ mode: 'thin-lens-formula', focalLengthCm: 20, objectDistCm: 19.9 });
    const sMinus = opticsComboEngine.createInitialState(pMinus);
    expect(sMinus.imageType).toBe(-1);
    expect(sMinus.imageDistCm).toBeCloseTo((20 * 19.9) / -0.1, 6);
    expect((sMinus as unknown as { signedMagnification?: number | null }).signedMagnification).toBeCloseTo(200, 6);
  });

  it('clears thin-lens image observables when switching to water-tir-circle mode', () => {
    const pLens = makeParams({ mode: 'thin-lens-formula', focalLengthCm: 20, objectDistCm: 30 });
    const sLens = opticsComboEngine.createInitialState(pLens);
    const pWater = makeParams({ mode: 'water-tir-circle', refractiveIndexN: 1.33, sourceDepthM: 1.2 });
    const sWater = opticsComboEngine.step(sLens, pWater, 0.02).nextState;
    const obsWater = opticsComboEngine.computeObservables(sWater, pWater);
    expect('imageDistCm' in obsWater).toBe(false);
    expect('magnification' in obsWater).toBe(false);
    expect('signedMagnification' in obsWater).toBe(false);
  });

  it('verifies DOM-free ray geometry: collinearity, focal point passage, exact parallelism at u=f, intersections, and offscreen preservation', () => {
    // 1) u = f = 20 cm -> outgoing central ray and parallel-incident ray are strictly parallel (cross product = 0)
    const gFocus = computeThinLensGeometry({ focalLengthCm: 20, objectDistCm: 20, screenDistCm: 60 });
    expect(gFocus.imageType).toBe(0);
    expect(gFocus.screenStatus).toBe('parallel-no-image');
    expect(gFocus.focalRay).toBeNull();
    const pOutF = gFocus.parallelRay.outgoing!;
    const cOutF = gFocus.centralRay.outgoing!;
    const pVecF = { x: pOutF.to.x - pOutF.from.x, y: pOutF.to.y - pOutF.from.y };
    const cVecF = { x: cOutF.to.x - cOutF.from.x, y: cOutF.to.y - cOutF.from.y };
    const crossFocus = pVecF.x * cVecF.y - pVecF.y * cVecF.x;
    expect(Math.abs(crossFocus) / (Math.hypot(pVecF.x, pVecF.y) * Math.hypot(cVecF.x, cVecF.y))).toBeLessThan(1e-12);
    // Parallel ray passes strictly through (+f, 0) = (20, 0)
    const yAtF = pOutF.from.y + ((20 - pOutF.from.x) * pVecF.y) / pVecF.x;
    expect(yAtF).toBeCloseTo(0, 10);

    // 2) u = 22 cm, f = 20 cm -> offscreen real image at v = 220 cm, M = -10; NO slope distortion!
    const g22 = computeThinLensGeometry({ focalLengthCm: 20, objectDistCm: 22, screenDistCm: 60 });
    expect(g22.imageDistCm).toBeCloseTo(220, 8);
    expect(g22.signedMagnification).toBeCloseTo(-10, 8);
    expect(g22.imageInView).toBe(false);
    expect(g22.offscreenHint?.side).toBe('right');
    expect(g22.screenStatus).toBe('real-blurred');
    const g22Sharp = computeThinLensGeometry({ focalLengthCm: 20, objectDistCm: 22, screenDistCm: 220 });
    expect(g22Sharp.screenStatus).toBe('real-sharp');
    // Central ray incident (-22, 16)->(0, 0) and outgoing must remain strictly collinear
    const cInc22 = g22.centralRay.incident;
    const cOut22 = g22.centralRay.outgoing!;
    const cSlopeInc = (cInc22.to.y - cInc22.from.y) / (cInc22.to.x - cInc22.from.x);
    const cSlopeOut = (cOut22.to.y - cOut22.from.y) / (cOut22.to.x - cOut22.from.x);
    expect(cSlopeOut).toBeCloseTo(cSlopeInc, 12);
    // Parallel outgoing ray passes strictly through (+20, 0) and aims at (220, -160)
    const pOut22 = g22.parallelRay.outgoing!;
    const pSlope22 = (pOut22.to.y - pOut22.from.y) / (pOut22.to.x - pOut22.from.x);
    expect(pSlope22).toBeCloseTo(-g22.objectHeightCm / 20, 12);
    expect(pOut22.from.y + pSlope22 * (20 - pOut22.from.x)).toBeCloseTo(0, 10);
    expect(pOut22.from.y + pSlope22 * (220 - pOut22.from.x)).toBeCloseTo(-10 * g22.objectHeightCm, 10);

    // 3) u = 30 cm, f = 20 cm -> real image in view at (60, -32), all 3 rays intersect at (60, -32)
    const g30 = computeThinLensGeometry({ focalLengthCm: 20, objectDistCm: 30, screenDistCm: 60 });
    expect(g30.imageInView).toBe(true);
    expect(g30.screenStatus).toBe('real-sharp');
    expect(g30.focalRay).not.toBeNull();
    const imgPt = g30.imagePointCm!;
    expect(imgPt.x).toBeCloseTo(60, 8);
    expect(imgPt.y).toBeCloseTo(-2 * g30.objectHeightCm, 8);
    for (const bundle of [g30.parallelRay, g30.centralRay, g30.focalRay!]) {
      const seg = bundle.outgoing!;
      const dx = seg.to.x - seg.from.x;
      const dy = seg.to.y - seg.from.y;
      const yAtImg = seg.from.y + ((imgPt.x - seg.from.x) * dy) / dx;
      expect(yAtImg).toBeCloseTo(imgPt.y, 10);
    }

    // 4) u = 18 cm, f = 20 cm -> virtual image offscreen at (-180, +160), virtual extensions aim at (-180, +160)
    const g18 = computeThinLensGeometry({ focalLengthCm: 20, objectDistCm: 18, screenDistCm: 60 });
    expect(g18.imageType).toBe(-1);
    expect(g18.imageDistCm).toBeCloseTo(-180, 8);
    expect(g18.signedMagnification).toBeCloseTo(10, 8);
    expect(g18.screenStatus).toBe('virtual-unreceivable');
    expect(g18.offscreenHint?.side).toBe('left');
    const pVirt18 = g18.parallelRay.virtualExtension!;
    const cVirt18 = g18.centralRay.virtualExtension!;
    const pVSlope = (pVirt18.to.y - pVirt18.from.y) / (pVirt18.to.x - pVirt18.from.x);
    const cVSlope = (cVirt18.to.y - cVirt18.from.y) / (cVirt18.to.x - cVirt18.from.x);
    expect(pVirt18.from.y + pVSlope * (-180 - pVirt18.from.x)).toBeCloseTo(10 * g18.objectHeightCm, 10);
    expect(cVirt18.from.y + cVSlope * (-180 - cVirt18.from.x)).toBeCloseTo(10 * g18.objectHeightCm, 10);

    // 5) f = 10 cm, u = 30 cm -> real diminished image at (15, -8), M = -0.5
    const g10 = computeThinLensGeometry({ focalLengthCm: 10, objectDistCm: 30, screenDistCm: 15 });
    expect(g10.imageInView).toBe(true);
    expect(g10.imageDistCm).toBeCloseTo(15, 8);
    expect(g10.signedMagnification).toBeCloseTo(-0.5, 8);
    expect(g10.screenStatus).toBe('real-sharp');
  });

  it('draws ray arrowheads strictly on and collinear with ray segments under arbitrary translation, including TIR mode (J10 B)', () => {
    const createRecorder = () => {
      const lines: Array<{ x1: number; y1: number; x2: number; y2: number; color: string }> = [];
      const triangles: Array<{ pts: Array<{ x: number; y: number }>; color: string }> = [];
      const texts: Array<{ text: string; left: number; right: number; top: number; bottom: number }> = [];
      let cur: { x: number; y: number } | null = null;
      let pathPts: Array<{ x: number; y: number }> = [];
      let segs: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
      const state = {
        strokeStyle: '',
        fillStyle: '',
        lineWidth: 1,
        textAlign: 'left',
        textBaseline: 'alphabetic',
        font: '12px sans-serif',
      };
      const stack: Array<typeof state> = [];
      const ctx = new Proxy(
        {
          save: () => stack.push({ ...state }),
          restore: () => {
            const prev = stack.pop();
            if (prev) Object.assign(state, prev);
          },
          beginPath: () => {
            cur = null;
            pathPts = [];
            segs = [];
          },
          closePath: () => {},
          setLineDash: () => {},
          moveTo: (x: number, y: number) => {
            cur = { x, y };
            pathPts.push({ x, y });
          },
          lineTo: (x: number, y: number) => {
            const next = { x, y };
            if (cur) segs.push({ x1: cur.x, y1: cur.y, x2: next.x, y2: next.y });
            cur = next;
            pathPts.push(next);
          },
          quadraticCurveTo: () => {},
          arc: () => {},
          ellipse: () => {},
          roundRect: () => {},
          rect: () => {},
          fillRect: () => {},
          createLinearGradient: () => ({ addColorStop: () => {} }),
          createRadialGradient: () => ({ addColorStop: () => {} }),
          stroke: () => {
            for (const s of segs) lines.push({ ...s, color: String(state.strokeStyle).toLowerCase() });
          },
          fill: () => {
            if (pathPts.length === 3) {
              triangles.push({ pts: pathPts.map((p) => ({ ...p })), color: String(state.fillStyle).toLowerCase() });
            }
          },
          measureText: (txt: string) => {
            const m = String(state.font).match(/(\d+(?:\.\d+)?)px/);
            const px = m ? Number(m[1]) : 12;
            const w = [...txt].reduce((acc, ch) => acc + (ch.charCodeAt(0) > 255 ? px : px * 0.58), 0);
            return { width: w };
          },
          fillText: (txt: string, x: number, y: number) => {
            const m = String(state.font).match(/(\d+(?:\.\d+)?)px/);
            const px = m ? Number(m[1]) : 12;
            const w = [...txt].reduce((acc, ch) => acc + (ch.charCodeAt(0) > 255 ? px : px * 0.58), 0);
            const left = state.textAlign === 'center' ? x - w / 2 : state.textAlign === 'right' ? x - w : x;
            const top = state.textBaseline === 'middle' ? y - px / 2 : state.textBaseline === 'bottom' ? y - px : y;
            texts.push({ text: txt, left, right: left + w, top, bottom: top + px });
          },
        },
        {
          get: (target, prop) => (prop in target ? target[prop as keyof typeof target] : state[prop as keyof typeof state]),
          set: (target, prop, value) => {
            if (prop in state) {
              (state as Record<string, unknown>)[prop as string] = value;
              return true;
            }
            (target as Record<string, unknown>)[prop as string] = value;
            return true;
          },
        }
      ) as unknown as CanvasRenderingContext2D;
      return { ctx, lines, triangles, texts };
    };

    const distPointToSeg = (px: number, py: number, s: { x1: number; y1: number; x2: number; y2: number }) => {
      const dx = s.x2 - s.x1;
      const dy = s.y2 - s.y1;
      const len2 = dx * dx + dy * dy;
      if (len2 < 1e-12) return { dist: Infinity, t: -1 };
      const t = ((px - s.x1) * dx + (py - s.y1) * dy) / len2;
      const cx = s.x1 + t * dx;
      const cy = s.y1 + t * dy;
      return { dist: Math.hypot(px - cx, py - cy), t };
    };

    const assertTrianglesAligned = (
      lines: Array<{ x1: number; y1: number; x2: number; y2: number; color: string }>,
      triangles: Array<{ pts: Array<{ x: number; y: number }>; color: string }>
    ) => {
      expect(triangles.length).toBeGreaterThan(0);
      for (const tri of triangles) {
        const cx = (tri.pts[0]!.x + tri.pts[1]!.x + tri.pts[2]!.x) / 3;
        const cy = (tri.pts[0]!.y + tri.pts[1]!.y + tri.pts[2]!.y) / 3;
        const sameColor = lines.filter((l) => l.color === tri.color && Math.hypot(l.x2 - l.x1, l.y2 - l.y1) >= 16);
        let best = { dist: Infinity, t: -1 };
        for (const seg of sameColor) {
          const hit = distPointToSeg(cx, cy, seg);
          if (hit.t >= 0 && hit.t <= 1 && hit.dist < best.dist) {
            best = hit;
          }
        }
        expect(best.dist).toBeLessThan(1.5);
        expect(best.t).toBeGreaterThan(0);
        expect(best.t).toBeLessThan(1);
      }
    };

    const rectHitsSeg = (
      r: { left: number; right: number; top: number; bottom: number },
      s: { x1: number; y1: number; x2: number; y2: number }
    ) => {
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
    };

    const viewports = [
      { width: 1280, height: 720, scale: 160, offsetX: 0, offsetY: 0, theme: 'chalkboard' as const, dpr: 1 },
      { width: 1280, height: 720, scale: 160, offsetX: 140, offsetY: -65, theme: 'chalkboard' as const, dpr: 1 },
    ];
    const layers = new Set(['rays', 'annotations']);

    for (const vp of viewports) {
      for (const tc of [
        { mode: 'thin-lens-formula' as const, focalLengthCm: 20, objectDistCm: 30, screenDistCm: 60 },
        { mode: 'thin-lens-formula' as const, focalLengthCm: 10, objectDistCm: 30, screenDistCm: 15 },
        { mode: 'thin-lens-formula' as const, focalLengthCm: 20, objectDistCm: 20, screenDistCm: 60 },
        { mode: 'thin-lens-formula' as const, focalLengthCm: 20, objectDistCm: 22, screenDistCm: 220 },
        { mode: 'thin-lens-formula' as const, focalLengthCm: 20, objectDistCm: 18, screenDistCm: 60 },
        { mode: 'water-tir-circle' as const, refractiveIndexN: 1.33, sourceDepthM: 1.2 },
      ]) {
        const p = makeParams(tc);
        const s = opticsComboEngine.createInitialState(p);
        const rec = createRecorder();
        opticsComboPlugin.renderCanvas(rec.ctx, s, p, vp, layers);
        assertTrianglesAligned(rec.lines, rec.triangles);

        if (tc.mode === 'thin-lens-formula') {
          const rayLines = rec.lines.filter((l) => ['#fb7185', '#fb923c', '#a78bfa'].includes(l.color) && Math.hypot(l.x2 - l.x1, l.y2 - l.y1) >= 8);
          const magLabels = rec.texts.filter((t) => /M\s*=|倒立实像|正立虚像|出射光线严格平行/.test(t.text) && !t.text.includes('光具座'));
          for (const lbl of magLabels) {
            for (const seg of rayLines) {
              expect(rectHitsSeg(lbl, seg)).toBe(false);
            }
          }
        }
      }
    }
  });

  it('keeps computeRayArrowGeometry strictly collinear and on-segment for horizontal, vertical, diagonal, and translated rays (J10 B)', () => {
    const segs: Array<[number, number, number, number]> = [
      [100, 200, 300, 200], // horizontal
      [150, 80, 150, 280],  // vertical
      [120, 140, 280, 300], // diagonal
      [640, 420, 840, 420], // horizontal translated
      [790, 560, 790, 760], // vertical translated
      [520, 490, 680, 650], // diagonal translated
    ];
    for (const [x1, y1, x2, y2] of segs) {
      const arrow = computeRayArrowGeometry(x1, y1, x2, y2, 0.55, 7);
      expect(arrow).not.toBeNull();
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      const ux = dx / len;
      const uy = dy / len;
      // Anchor lies strictly at P1 + 0.55 * (P2 - P1)
      expect(arrow!.anchor.x).toBeCloseTo(x1 + 0.55 * dx, 10);
      expect(arrow!.anchor.y).toBeCloseTo(y1 + 0.55 * dy, 10);
      // Base midpoint to tip axis is strictly collinear and points along +(ux, uy)
      const baseMidX = (arrow!.left.x + arrow!.right.x) * 0.5;
      const baseMidY = (arrow!.left.y + arrow!.right.y) * 0.5;
      const axisX = arrow!.tip.x - baseMidX;
      const axisY = arrow!.tip.y - baseMidY;
      const axisLen = Math.hypot(axisX, axisY);
      const dot = (axisX * ux + axisY * uy) / axisLen;
      expect(dot).toBeCloseTo(1, 10);
      // Perpendicular distance of anchor, tip, and baseMid to host ray is 0
      for (const pt of [arrow!.anchor, arrow!.tip, { x: baseMidX, y: baseMidY }]) {
        const cross = Math.abs((pt.x - x1) * uy - (pt.y - y1) * ux);
        expect(cross).toBeLessThan(1e-9);
        const proj = ((pt.x - x1) * dx + (pt.y - y1) * dy) / (len * len);
        expect(proj).toBeGreaterThan(0);
        expect(proj).toBeLessThan(1);
      }
    }
  });
});
