import { describe, expect, it } from 'vitest';
import { THREE_BODY_SCALE, threeBodyGravityEngine, type ThreeBodyParams, type ThreeBodyState } from './engine.js';

describe('comp-three-body-gravity engine (C09)', () => {
  const fig8: ThreeBodyParams = {
    scenario: 'figure-eight',
    m1: 1,
    m2: 1,
    m3: 1,
    collisionRadius: 0.08,
  };

  it('conserves momentum, angular momentum, and energy for mutual figure-8 3-body motion', () => {
    let s = threeBodyGravityEngine.createInitialState(fig8);
    for (let i = 0; i < 240; i++) {
      s = threeBodyGravityEngine.step(s, fig8, 1 / 120).nextState;
    }
    expect(Math.hypot(s.px - s.initialMomentumX, s.py - s.initialMomentumY)).toBeLessThan(1e-9);
    expect(Math.abs(s.totalAngularMomentum - s.initialAngularMomentum)).toBeLessThan(1e-6);
    const eRel = Math.abs(s.totalEnergy - s.initialEnergy) / Math.abs(s.initialEnergy);
    expect(eRel).toBeLessThan(1e-4);
  });

  it('mutually perturbs primary binary (m1, m2) when m3 increases from 0', () => {
    const pZero: ThreeBodyParams = { scenario: 'hierarchical', m1: 1, m2: 1, m3: 0, collisionRadius: 0.08 };
    const pHeavy: ThreeBodyParams = { scenario: 'hierarchical', m1: 1, m2: 1, m3: 0.6, collisionRadius: 0.08 };
    let s0 = threeBodyGravityEngine.createInitialState(pZero);
    let s1 = threeBodyGravityEngine.createInitialState(pHeavy);
    for (let i = 0; i < 60; i++) {
      s0 = threeBodyGravityEngine.step(s0, pZero, 1 / 120).nextState;
      s1 = threeBodyGravityEngine.step(s1, pHeavy, 1 / 120).nextState;
    }
    const shift1 = Math.hypot(s1.bodies[0].x - s0.bodies[0].x, s1.bodies[0].y - s0.bodies[0].y);
    const shift2 = Math.hypot(s1.bodies[1].x - s0.bodies[1].x, s1.bodies[1].y - s0.bodies[1].y);
    expect(shift1).toBeGreaterThan(1e-3);
    expect(shift2).toBeGreaterThan(1e-3);
  });

  it('halts cleanly on close-encounter collision without NaN or Infinity', () => {
    const pColl: ThreeBodyParams = { scenario: 'close-encounter', m1: 1, m2: 1, m3: 1, collisionRadius: 0.2 };
    let s = threeBodyGravityEngine.createInitialState(pColl);
    let halted = false;
    for (let i = 0; i < 400; i++) {
      const res = threeBodyGravityEngine.step(s, pColl, 1 / 120);
      s = res.nextState;
      if (res.halt) {
        halted = true;
        break;
      }
    }
    expect(halted).toBe(true);
    expect(Number.isFinite(s.totalEnergy)).toBe(true);
    expect(s.collidedPair).not.toBeNull();
  });

  it('localizes close-encounter contact with bisectEvent across step sizes and stays halted', () => {
    const pColl: ThreeBodyParams = { scenario: 'close-encounter', m1: 1, m2: 1, m3: 1, collisionRadius: 0.14 };
    const times: number[] = [];

    for (const dt of [1 / 60, 1 / 120, 1 / 240, 1 / 480]) {
      let s = threeBodyGravityEngine.createInitialState(pColl);
      let stopEventTime: number | null = null;
      let stopPos: { x: number; y: number } | null = null;
      let stopAdv: number | undefined;
      for (let i = 0; i < Math.ceil(1.2 / dt); i++) {
        const prevT = s.t;
        const res = threeBodyGravityEngine.step(s, pColl, dt);
        s = res.nextState;
        if (res.halt) {
          stopEventTime = res.events[0]?.time ?? null;
          stopPos = res.events[0]?.position ?? null;
          stopAdv = res.advancedTime;
          expect(stopAdv).toBeCloseTo(s.t - prevT, 14);
          break;
        }
      }
      expect(s.collidedPair).not.toBeNull();
      expect(stopEventTime).toBe(s.t);
      expect(Math.abs(s.minSeparation - pColl.collisionRadius)).toBeLessThan(1e-10);
      const [iStr, jStr] = s.collidedPair!.split('-');
      const bi = s.bodies[Number(iStr) - 1]!;
      const bj = s.bodies[Number(jStr) - 1]!;
      expect(stopPos?.x).toBeCloseTo(0.5 * (bi.x + bj.x), 12);
      expect(stopPos?.y).toBeCloseTo(0.5 * (bi.y + bj.y), 12);

      // Stepping after halt must not advance time or mutate positions
      const after = threeBodyGravityEngine.step(s, pColl, dt);
      expect(after.halt).toBe(true);
      expect(after.advancedTime).toBe(0);
      expect(after.nextState.t).toBe(s.t);
      expect(after.nextState.bodies).toEqual(s.bodies);
      times.push(s.t);
    }

    // 1/240 run matches independent fine-step RK4 (30720 Hz) reference: 0.6860963958795439
    // (legacy 64-substep capped discrete regression value was 0.6860972726930967, offset ~8.77e-7)
    expect(Math.abs(times[2]! - 0.6860963958795439)).toBeLessThan(1e-6);
    // Ensure dimensionless time tol corresponds to <= 1e-7 s physical time via ScaleContext
    expect(1e-14 * THREE_BODY_SCALE.timeUnit).toBeLessThan(1e-7);
    // Different outer step sizes converge to the same contact time closely
    expect(Math.abs(times[0]! - times[3]!)).toBeLessThan(1e-4);
  });

  it('conserves energy within checkInvariants threshold at every step of close-encounter r=0.04', () => {
    const p: ThreeBodyParams = { scenario: 'close-encounter', m1: 1, m2: 1, m3: 1, collisionRadius: 0.04 };
    let s = threeBodyGravityEngine.createInitialState(p);
    let maxEnergyRelErr = 0;
    let halted = false;
    for (let i = 0; i < 480; i++) {
      const res = threeBodyGravityEngine.step(s, p, 1 / 240);
      s = res.nextState;
      const checks = threeBodyGravityEngine.checkInvariants!(s, s, p);
      const eCheck = checks.find((c) => c.name === '总机械能相对误差')!;
      maxEnergyRelErr = Math.max(maxEnergyRelErr, eCheck.measuredError);
      expect(eCheck.passed, `step ${i + 1} t=${s.t} eRel=${eCheck.measuredError}`).toBe(true);
      expect(checks.every((c) => c.passed)).toBe(true);
      expect(Number.isFinite(s.totalEnergy)).toBe(true);
      if (res.halt) {
        halted = true;
        break;
      }
    }
    expect(halted).toBe(true);
    expect(s.collidedPair).toBe('1-3');
    expect(Math.abs(s.minSeparation - 0.04)).toBeLessThan(1e-10);
    expect(maxEnergyRelErr).toBeLessThan(1e-3);
    // Independent RK4 30720 Hz reference for r=0.04: 0.8746679994340646
    expect(Math.abs(s.t - 0.8746679994340646)).toBeLessThan(1e-6);
  });

  it('passes checkInvariants at every step across the full 48-case sweep', () => {
    const scenarios: ThreeBodyParams['scenario'][] = ['close-encounter', 'hierarchical', 'figure-eight'];
    const massSets: [number, number, number][] = [
      [1, 1, 1],
      [3, 3, 2],
      [1, 1, 0.4],
      [1, 1, 0],
    ];
    const radii = [0.04, 0.08, 0.14, 0.3];

    for (const scenario of scenarios) {
      for (const [m1, m2, m3] of massSets) {
        for (const collisionRadius of radii) {
          const p: ThreeBodyParams = { scenario, m1, m2, m3, collisionRadius };
          let s = threeBodyGravityEngine.createInitialState(p);
          for (let stepIdx = 0; stepIdx < 480; stepIdx++) {
            const res = threeBodyGravityEngine.step(s, p, 1 / 240);
            s = res.nextState;
            expect(Number.isFinite(s.totalEnergy)).toBe(true);
            expect(Number.isFinite(s.t)).toBe(true);
            expect(Number.isFinite(s.minSeparation)).toBe(true);
            const checks = threeBodyGravityEngine.checkInvariants!(s, s, p);
            for (const c of checks) {
              expect(
                c.passed,
                `${scenario} m=(${m1},${m2},${m3}) r=${collisionRadius} step=${stepIdx + 1} ${c.name}=${c.measuredError}`
              ).toBe(true);
            }
            if (res.halt) {
              expect(s.collidedPair).not.toBeNull();
              const [iStr, jStr] = s.collidedPair!.split('-');
              const bi = s.bodies[Number(iStr) - 1]!;
              const bj = s.bodies[Number(jStr) - 1]!;
              const pairDist = Math.hypot(bj.x - bi.x, bj.y - bi.y);
              expect(Math.abs(pairDist - collisionRadius)).toBeLessThan(1e-10);
              const after = threeBodyGravityEngine.step(s, p, 1 / 240);
              expect(after.halt).toBe(true);
              expect(after.advancedTime).toBe(0);
              expect(after.nextState.t).toBe(s.t);
              break;
            }
          }
        }
      }
    }
  });

  it('keeps primary binary (m1, m2) invariant when m3 = 0 regardless of third body placement', () => {
    const p: ThreeBodyParams = { scenario: 'hierarchical', m1: 1, m2: 1, m3: 0, collisionRadius: 0.04 };
    const sA0 = threeBodyGravityEngine.createInitialState(p);
    const sB0: ThreeBodyState = {
      ...sA0,
      bodies: [
        sA0.bodies[0],
        sA0.bodies[1],
        { x: -1.4, y: 0.8, vx: 0.25, vy: -0.35 },
      ],
    };
    let sA = sA0;
    let sB = sB0;
    for (let i = 0; i < 240; i++) {
      sA = threeBodyGravityEngine.step(sA, p, 1 / 240).nextState;
      sB = threeBodyGravityEngine.step(sB, p, 1 / 240).nextState;
    }
    const maxBinaryDiff = Math.max(
      Math.hypot(sA.bodies[0].x - sB.bodies[0].x, sA.bodies[0].y - sB.bodies[0].y),
      Math.hypot(sA.bodies[1].x - sB.bodies[1].x, sA.bodies[1].y - sB.bodies[1].y)
    );
    expect(maxBinaryDiff).toBeLessThan(1e-12);
  });

  it('derives physical time observables strictly from ScaleContext and formats reduced time cleanly', async () => {
    const { compThreeBodyGravityPlugin } = await import('./plugin.js');
    const p: ThreeBodyParams = { scenario: 'close-encounter', m1: 1, m2: 1, m3: 1, collisionRadius: 0.04 };
    let s = threeBodyGravityEngine.createInitialState(p);
    let stopEventLabel = '';
    for (let i = 0; i < 480; i++) {
      const res = threeBodyGravityEngine.step(s, p, 1 / 240);
      s = res.nextState;
      if (res.halt) {
        stopEventLabel = res.events[0]?.label ?? '';
        break;
      }
    }
    const obs = threeBodyGravityEngine.computeObservables(s, p);
    expect(obs.tPhysicalS).toBeCloseTo(s.t * THREE_BODY_SCALE.timeUnit, 3);
    expect(obs.tPhysicalDays).toBeCloseTo((s.t * THREE_BODY_SCALE.timeUnit) / 86400, 4);
    expect(obs.tPhysicalDays).toBeCloseTo(50.8466, 2);
    expect(stopEventLabel).toContain('t*=');
    expect(stopEventLabel).toContain(' d');
    const formulas = compThreeBodyGravityPlugin.formatFormulas?.(s, p) ?? [];
    expect(formulas[0]?.substitutedLatex).toContain('t^*');
    expect(formulas[1]?.latex).toContain('gathered');
  });

  it('places m1/m2/m3 and CM labels without pairwise overlap including m=(3,3,2) collision halt', async () => {
    const { compThreeBodyGravityPlugin } = await import('./plugin.js');
    const cases: ThreeBodyParams[] = [
      { scenario: 'close-encounter', m1: 3, m2: 3, m3: 2, collisionRadius: 0.04 },
      { scenario: 'close-encounter', m1: 1, m2: 1, m3: 1, collisionRadius: 0.04 },
      { scenario: 'hierarchical', m1: 1, m2: 1, m3: 0, collisionRadius: 0.08 },
      { scenario: 'figure-eight', m1: 1, m2: 1, m3: 1, collisionRadius: 0.08 },
    ];
    const layers = new Set(['trails', 'com', 'forces']);
    for (const p of cases) {
      let s = threeBodyGravityEngine.createInitialState(p);
      if (p.scenario === 'close-encounter') {
        for (let i = 0; i < 480; i++) {
          const res = threeBodyGravityEngine.step(s, p, 1 / 240);
          s = res.nextState;
          if (res.halt) break;
        }
      }
      const rects: Array<{ text: string; x: number; y: number; w: number; h: number }> = [];
      let fontPx = 11;
      const noop = () => {};
      const ctx = {
        save: noop,
        restore: noop,
        beginPath: noop,
        moveTo: noop,
        lineTo: noop,
        arc: noop,
        stroke: noop,
        fill: noop,
        setLineDash: noop,
        fillStyle: '',
        strokeStyle: '',
        globalAlpha: 1,
        lineWidth: 1,
        textAlign: 'left',
        textBaseline: 'alphabetic',
        get font() { return `${fontPx}px sans-serif`; },
        set font(v: string) { const m = v.match(/([\d.]+)px/); if (m) fontPx = Number(m[1]); },
        measureText: (t: string) => ({ width: t.length * fontPx * 0.65 }),
        fillText: (text: string, x: number, y: number) => {
          if (!/^(m[₁₂₃]=|质心 CM$)/.test(text)) return;
          const w = text.length * fontPx * 0.65 + 4;
          const h = Math.round(fontPx * 1.25);
          rects.push({ text, x: x - w * 0.5, y: y - h * 0.5, w, h });
        },
      } as unknown as CanvasRenderingContext2D;
      const dv = compThreeBodyGravityPlugin.defaultView;
      const vpSize = { width: 1232, height: 672, dpr: 1 };
      const scale = typeof dv?.scale === 'function' ? dv.scale(p, vpSize) : (dv?.scale ?? 120);
      const ox = typeof dv?.offsetRatioX === 'function' ? dv.offsetRatioX(p, vpSize) : (dv?.offsetRatioX ?? 0.5);
      const oy = typeof dv?.offsetRatioY === 'function' ? dv.offsetRatioY(p, vpSize) : (dv?.offsetRatioY ?? 0.5);
      compThreeBodyGravityPlugin.renderCanvas(ctx, s, p, {
        ...vpSize,
        scale,
        offsetX: ox * vpSize.width,
        offsetY: oy * vpSize.height,
        theme: 'chalkboard',
      }, layers);
      expect(rects.length).toBe(4);
      for (let i = 0; i < rects.length; i++) {
        for (let j = i + 1; j < rects.length; j++) {
          const a = rects[i]!;
          const b = rects[j]!;
          const ov = !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
          expect(ov, `${JSON.stringify(p)} overlap ${a.text} vs ${b.text}`).toBe(false);
        }
      }
    }
  });

  it('detects bodies 2-3 colliding first and reports their midpoint', () => {
    const p: ThreeBodyParams = { scenario: 'close-encounter', m1: 1, m2: 1, m3: 1, collisionRadius: 0.14 };
    const bodies: ThreeBodyState['bodies'] = [
      { x: -10, y: 0, vx: 0, vy: 0 },
      { x: 0, y: -0.1, vx: 0, vy: 0.5 },
      { x: 0, y: 0.1, vx: 0, vy: -0.5 },
    ];
    const start: ThreeBodyState = {
      t: 0,
      bodies,
      trails: [[{ x: -10, y: 0 }], [{ x: 0, y: -0.1 }], [{ x: 0, y: 0.1 }]],
      comX: -10 / 3,
      comY: 0,
      px: 0,
      py: 0,
      totalAngularMomentum: 0,
      totalEnergy: 0,
      initialEnergy: 0,
      initialMomentumX: 0,
      initialMomentumY: 0,
      initialAngularMomentum: 0,
      minSeparation: 0.2,
      collidedPair: null,
    };

    let s = start;
    let evPos: { x: number; y: number } | undefined;
    for (let i = 0; i < 40; i++) {
      const res = threeBodyGravityEngine.step(s, p, 1 / 120);
      s = res.nextState;
      if (res.halt) {
        evPos = res.events[0]?.position;
        break;
      }
    }
    expect(s.collidedPair).toBe('2-3');
    expect(Math.abs(s.minSeparation - 0.14)).toBeLessThan(1e-10);
    // Bodies 2 and 3 drift slightly toward -x under body 1's mutual pull at (-10, 0)
    expect(evPos?.x).toBeCloseTo(0.5 * (s.bodies[1].x + s.bodies[2].x), 12);
    expect(evPos?.y).toBeCloseTo(0.5 * (s.bodies[1].y + s.bodies[2].y), 12);
    expect(evPos?.x).toBeLessThan(0);
    expect(Math.abs(evPos?.y ?? 1)).toBeLessThan(1e-10);
  });
});
