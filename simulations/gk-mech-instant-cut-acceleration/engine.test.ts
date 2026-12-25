import { describe, expect, it } from 'vitest';
import { CLASSROOM_GRAVITY as g, degToRad } from '@physforge/physics-core';
import {
  analyzeInstantCut,
  applyInstantCutAction,
  checkInvariants,
  computeObservables,
  createInitialState,
  stepInstantCut,
  type InstantCutParams,
} from './engine.js';

describe('gk-mech-instant-cut-acceleration engine', () => {
  it('matches analytic t=0- equilibrium (<1e-9) and t=0+ jump accelerations (<1e-6) for all 4 scenarios', () => {
    const cases: { p: InstantCutParams; aA: number; aB: number }[] = [
      {
        p: { scenario: 'vertical-spring-top-rope-bottom', cutTarget: 'rope', massA: 2, massB: 3, stiffnessK: 50, angleDeg: 30, isCut: true },
        aA: (3 / 2) * g,
        aB: -g,
      },
      {
        p: { scenario: 'vertical-spring-top-rope-bottom', cutTarget: 'spring', massA: 2, massB: 3, stiffnessK: 50, angleDeg: 30, isCut: true },
        aA: -g,
        aB: -g,
      },
      {
        p: { scenario: 'vertical-rope-top-spring-bottom', cutTarget: 'rope', massA: 2, massB: 4, stiffnessK: 60, angleDeg: 30, isCut: true },
        aA: -((2 + 4) / 2) * g,
        aB: 0,
      },
      {
        p: { scenario: 'incline-spring-block-rope', cutTarget: 'rope', massA: 2, massB: 3, stiffnessK: 50, angleDeg: 30, isCut: true },
        aA: (3 / 2) * g * Math.sin(degToRad(30)),
        aB: -g * Math.sin(degToRad(30)),
      },
      {
        p: { scenario: 'tilted-dual-hang', cutTarget: 'rope', massA: 2, massB: 1, stiffnessK: 60, angleDeg: 37, isCut: true },
        aA: -g * Math.tan(degToRad(37)),
        aB: 0,
      },
      {
        p: { scenario: 'tilted-dual-hang', cutTarget: 'spring', massA: 2, massB: 1, stiffnessK: 60, angleDeg: 37, isCut: true },
        aA: -g * Math.sin(degToRad(37)),
        aB: 0,
      },
    ];

    for (const c of cases) {
      const res = analyzeInstantCut(c.p);
      expect(res.staticResidual).toBeLessThan(1e-9);
      expect(Math.abs(res.aAPlus - c.aA)).toBeLessThan(1e-6);
      expect(Math.abs(res.aBPlus - c.aB)).toBeLessThan(1e-6);
    }
  });

  it('conserves mechanical energy (<1e-4) after cutting spring/rope system under VelocityVerlet', () => {
    const p: InstantCutParams = {
      scenario: 'vertical-rope-top-spring-bottom',
      cutTarget: 'rope',
      massA: 2,
      massB: 4,
      stiffnessK: 60,
      angleDeg: 30,
      isCut: true,
    };
    const s0 = createInitialState(p);
    let s = s0;
    for (let i = 0; i < 480; i++) {
      s = stepInstantCut(s, p, 1 / 240).nextState;
    }
    const reports = checkInvariants(s, s0, p);
    expect(reports.every((r) => r.passed)).toBe(true);
    expect(s.energyDrift / Math.max(1, Math.abs(s0.initialEnergy))).toBeLessThan(1e-4);
  });

  it('handles dt=0 and extreme parameters cleanly without NaN or Infinity', () => {
    const p: InstantCutParams = {
      scenario: 'vertical-spring-top-rope-bottom',
      cutTarget: 'rope',
      massA: 0.2,
      massB: 10,
      stiffnessK: 200,
      angleDeg: 5,
      isCut: false,
    };
    const s0 = createInitialState(p);
    const s1 = stepInstantCut(s0, p, 0).nextState;
    const obs = computeObservables(s1, p);
    for (const val of Object.values(obs)) {
      expect(Number.isFinite(val)).toBe(true);
    }
  });

  it('V6 S2: replays cut action at t=0.5s with continuous state, single event, and exact free-fall kinematics', () => {
    const p: InstantCutParams = {
      scenario: 'vertical-spring-top-rope-bottom',
      cutTarget: 'rope',
      massA: 2,
      massB: 2,
      stiffnessK: 60,
      angleDeg: 30,
      isCut: false,
    };
    let s = createInitialState(p);
    // Step 1: 30 single-steps of 4 quanta (dt = 1/240) => 120 quanta => t = 0.5 s
    for (let step = 0; step < 30; step++) {
      for (let q = 0; q < 4; q++) {
        s = stepInstantCut(s, p, 1 / 240).nextState;
      }
    }
    expect(s.t).toBeCloseTo(0.5, 9);
    expect(s.cutActive).toBe(false);
    expect(s.yB).toBe(0);
    expect(s.vyB).toBe(0);

    // Step 3: Trigger cut action at boundary t = 0.5s
    const cutRes = applyInstantCutAction(s, p, 'cut');
    expect(cutRes.handled).toBe(true);
    expect(cutRes.events).toHaveLength(1);
    s = cutRes.nextState;
    expect(s.t).toBeCloseTo(0.5, 9);
    expect(s.cutTime).toBeCloseTo(0.5, 9);
    expect(s.cutActive).toBe(true);
    expect(s.aACurrent).toBeCloseTo(g, 9);
    expect(s.aBCurrent).toBeCloseTo(-g, 9);
    expect(s.yB).toBe(0);
    expect(s.vyB).toBe(0);
    // Idempotent second call must not emit duplicate events or rewind clock
    const dup = applyInstantCutAction(s, p, 'cut');
    expect(dup.events).toHaveLength(0);
    expect(dup.nextState.events).toHaveLength(1);

    // Step 4: 6 single-steps (0.1 s after cut) => B falls 0.049 m, vB = -0.98 m/s (g=9.8)
    for (let step = 0; step < 6; step++) {
      for (let q = 0; q < 4; q++) {
        s = stepInstantCut(s, p, 1 / 240).nextState;
      }
    }
    expect(s.t).toBeCloseTo(0.6, 9);
    expect(s.yB).toBeCloseTo(-0.5 * g * 0.1 * 0.1, 4);
    expect(s.vyB).toBeCloseTo(-g * 0.1, 4);
  });
});
