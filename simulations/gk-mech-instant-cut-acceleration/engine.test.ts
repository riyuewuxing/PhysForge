import { describe, expect, it } from 'vitest';
import { CLASSROOM_GRAVITY as g, degToRad } from '@physforge/physics-core';
import {
  analyzeInstantCut,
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
});
