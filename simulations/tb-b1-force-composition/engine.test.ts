import { describe, expect, it } from 'vitest';
import { getPixelsPerMeter, resolvePluginParams } from '@physforge/sim-sdk';
import { forceCompositionEngine, type ForceCompositionParams } from './engine.js';
import { forceCompositionPlugin } from './plugin.js';

function makeParams(patch: Partial<ForceCompositionParams>): ForceCompositionParams {
  return resolvePluginParams(forceCompositionPlugin.paramSchema, patch) as ForceCompositionParams;
}

describe('tb-b1-force-composition (力的合成与分解) physics engine', () => {
  it('computes exact parallelogram resultant F = sqrt(F1^2 + F2^2 + 2*F1*F2*cos(theta))', () => {
    const params = makeParams({ mode: 'composition', f1N: 10, f2N: 10, angleDeg: 60 });
    const state = forceCompositionEngine.createInitialState(params);
    expect(state.resultantN).toBeCloseTo(10 * Math.sqrt(3), 6);
    expect(state.resultantAngleDeg).toBeCloseTo(30, 6);
    const invs = forceCompositionEngine.checkInvariants!(state, state, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('verifies equal-magnitude 120 deg composition yields resultant equal to each component', () => {
    const params = makeParams({ mode: 'composition', f1N: 12, f2N: 12, angleDeg: 120 });
    const state = forceCompositionEngine.createInitialState(params);
    expect(state.resultantN).toBeCloseTo(12, 6);
    expect(state.resultantAngleDeg).toBeCloseTo(60, 6);
  });

  it('verifies orthogonal incline decomposition G1^2 + G2^2 = G^2', () => {
    const params = makeParams({ mode: 'incline-decompose', inclineDeg: 30, massKg: 5 });
    const state = forceCompositionEngine.createInitialState(params);
    expect(state.gravityN).toBeCloseTo(49, 6);
    expect(state.gParallelN).toBeCloseTo(24.5, 6);
    expect(state.gPerpN).toBeCloseTo(49 * Math.cos(Math.PI / 6), 6);
    const invs = forceCompositionEngine.checkInvariants!(state, state, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('handles 0 deg, 180 deg (equal and unequal), 175 deg, and dt=0 boundaries cleanly without NaN', () => {
    const p180 = makeParams({ mode: 'composition', f1N: 10, f2N: 10, angleDeg: 180 });
    const s180 = forceCompositionEngine.createInitialState(p180);
    expect(s180.resultantN).toBeCloseTo(0, 6);
    expect(s180.resultantDirectionDefined).toBe(false);
    const next = forceCompositionEngine.step(s180, p180, 0).nextState;
    const obs = forceCompositionEngine.computeObservables(next, p180);
    expect(Object.values(obs).every(Number.isFinite)).toBe(true);
    expect(obs.resultantDirectionDefined).toBe(0);
    const formulas180 = forceCompositionPlugin.formatFormulas?.(s180, p180) ?? [];
    expect(formulas180[0]?.substitutedLatex).toContain('无定义');
    const vectors180 = forceCompositionPlugin.getForceVectors?.(s180, p180) ?? [];
    expect(vectors180.find((v) => v.id === 'force-net')?.label).toContain('无定义');

    // Unequal opposite forces at 180 deg MUST have well-defined direction (0° or 180°)
    const sPos = forceCompositionEngine.createInitialState(makeParams({ mode: 'composition', f1N: 15, f2N: 10, angleDeg: 180 }));
    expect(sPos.resultantN).toBeCloseTo(5, 6);
    expect(sPos.resultantDirectionDefined).toBe(true);
    expect(sPos.resultantAngleDeg).toBeCloseTo(0, 6);

    const sNeg = forceCompositionEngine.createInitialState(makeParams({ mode: 'composition', f1N: 8, f2N: 14, angleDeg: 180 }));
    expect(sNeg.resultantN).toBeCloseTo(6, 6);
    expect(sNeg.resultantDirectionDefined).toBe(true);
    expect(Math.abs(sNeg.resultantAngleDeg)).toBeCloseTo(180, 6);

    // Near-opposite 175 deg remains defined
    const s175 = forceCompositionEngine.createInitialState(makeParams({ mode: 'composition', f1N: 10, f2N: 10, angleDeg: 175 }));
    expect(s175.resultantDirectionDefined).toBe(true);
    expect(s175.resultantN).toBeGreaterThan(0.5);
  });

  it('declares static-analytic classroom semantics across all presets', () => {
    expect(forceCompositionPlugin.timeSemantics).toBe('static-analytic');
    for (const preset of forceCompositionPlugin.presets) {
      const params = makeParams(preset.params);
      expect(forceCompositionPlugin.classroomStatic?.(params)).toBe(true);
    }
  });

  it('places vector label badges without pairwise overlap across presets, angles, and viewports', () => {
    const createMockCtx = () => {
      const rects: Array<{ label: string; x: number; y: number; w: number; h: number }> = [];
      let lastFontPx = 11.5;
      const noop = () => {};
      const grad = { addColorStop: noop };
      const ctx = {
        save: noop,
        restore: noop,
        beginPath: noop,
        closePath: noop,
        moveTo: noop,
        lineTo: noop,
        arc: noop,
        rect: noop,
        roundRect: noop,
        fill: noop,
        stroke: noop,
        fillRect: noop,
        strokeRect: noop,
        clearRect: noop,
        setLineDash: noop,
        createLinearGradient: () => grad,
        createRadialGradient: () => grad,
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        lineCap: 'butt',
        lineJoin: 'miter',
        globalAlpha: 1,
        textAlign: 'left',
        textBaseline: 'alphabetic',
        get font() {
          return `${lastFontPx}px sans-serif`;
        },
        set font(v: string) {
          const m = v.match(/([\d.]+)px/);
          if (m) lastFontPx = Number(m[1]);
        },
        measureText: (text: string) => ({ width: text.length * lastFontPx * 0.62 }),
        fillText: (text: string, x: number, y: number) => {
          if (!/^(F₁=|F₂=|F_合=|G =|G₁ =|G₂ =)/.test(text)) return;
          const w = text.length * lastFontPx * 0.62 + 12;
          const h = Math.round(lastFontPx * 1.55);
          rects.push({ label: text, x: x - w * 0.5, y: y - h * 0.5, w, h });
        },
      } as unknown as CanvasRenderingContext2D;
      return { ctx, rects };
    };

    const viewports = [
      { width: 1232, height: 672, dpr: 1 },
      { width: 1392, height: 852, dpr: 1 },
      { width: 1872, height: 1032, dpr: 1 },
    ];
    const cases: Partial<ForceCompositionParams>[] = [
      ...forceCompositionPlugin.presets.map((pr) => pr.params),
      { mode: 'composition', f1N: 10, f2N: 10, angleDeg: 0 },
      { mode: 'composition', f1N: 10, f2N: 10, angleDeg: 30 },
      { mode: 'composition', f1N: 10, f2N: 10, angleDeg: 90 },
      { mode: 'composition', f1N: 13, f2N: 12, angleDeg: 90 },
      { mode: 'composition', f1N: 10, f2N: 10, angleDeg: 175 },
      { mode: 'composition', f1N: 10, f2N: 10, angleDeg: 180 },
      { mode: 'composition', f1N: 15, f2N: 10, angleDeg: 180 },
      { mode: 'composition', f1N: 8, f2N: 14, angleDeg: 180 },
      { mode: 'composition', f1N: 15, f2N: 3, angleDeg: 20 },
      { mode: 'composition', f1N: 10.1, f2N: 10, angleDeg: 179 },
      { mode: 'incline-decompose', inclineDeg: 10, massKg: 5 },
      { mode: 'incline-decompose', inclineDeg: 55, massKg: 8 },
    ];
    const layers = new Set(forceCompositionPlugin.layers.map((l) => l.id));

    for (const vpSize of viewports) {
      for (const patch of cases) {
        const params = makeParams(patch);
        const state = forceCompositionEngine.createInitialState(params);
        const { ctx, rects } = createMockCtx();
        const dv = forceCompositionPlugin.defaultView;
        const scale = typeof dv?.scale === 'function' ? dv.scale(params, vpSize) : (dv?.scale ?? 120);
        const offsetRatioX = typeof dv?.offsetRatioX === 'function' ? dv.offsetRatioX(params, vpSize) : (dv?.offsetRatioX ?? 0.5);
        const offsetRatioY = typeof dv?.offsetRatioY === 'function' ? dv.offsetRatioY(params, vpSize) : (dv?.offsetRatioY ?? 0.5);
        const viewport = {
          width: vpSize.width,
          height: vpSize.height,
          dpr: vpSize.dpr,
          scale,
          offsetX: offsetRatioX * vpSize.width,
          offsetY: offsetRatioY * vpSize.height,
          theme: 'chalkboard' as const,
        };
        forceCompositionPlugin.renderCanvas(ctx, state, params, viewport, layers);
        const ppm = getPixelsPerMeter(viewport);
        const hasVisibleResultant = state.resultantN > 0.05 && state.resultantN * 0.085 * ppm >= 5;
        expect(rects.length).toBeGreaterThanOrEqual(params.mode === 'incline-decompose' ? 3 : hasVisibleResultant ? 3 : 2);
        for (let i = 0; i < rects.length; i++) {
          for (let j = i + 1; j < rects.length; j++) {
            const a = rects[i]!;
            const b = rects[j]!;
            const overlaps = !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
            expect(
              overlaps,
              `${vpSize.width}x${vpSize.height} ${JSON.stringify(patch)} overlap between ${a.label} and ${b.label}`
            ).toBe(false);
          }
        }
      }
    }
  });
});
