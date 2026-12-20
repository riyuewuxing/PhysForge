import { describe, expect, it } from 'vitest';
import {
  analyzeThreeStage,
  checkInvariants,
  computeObservables,
  createInitialState,
  stepThreeStage,
  THREE_STAGE_D,
  THREE_STAGE_L2,
  type ThreeStageComboParams,
} from './engine.js';

const baseParams: ThreeStageComboParams = {
  uAccelV: 18,
  uDeflectV: 12,
  bFieldT: 2.2,
  bWidthM: 2.8,
  chargeC: 1,
  massKg: 1,
  compareMode: 'single',
};

describe('gk-em-three-stage-combo-field engine', () => {
  it('matches analytic v0, tan(theta), and cyclotron radius R (<1e-5 relative)', () => {
    const a = analyzeThreeStage(baseParams);
    const v0Exact = Math.sqrt((2 * 1 * 18) / 1);
    const tanExact = (12 * THREE_STAGE_L2) / (2 * THREE_STAGE_D * 18);
    expect(Math.abs(a.v0 - v0Exact) / v0Exact).toBeLessThan(1e-12);
    expect(Math.abs(Math.abs(a.tanTheta) - tanExact) / tanExact).toBeLessThan(1e-12);

    const rExact = (baseParams.massKg * a.v1) / (Math.abs(baseParams.chargeC) * Math.abs(baseParams.bFieldT));
    expect(Math.abs(a.cyclotronR - rExact) / rExact).toBeLessThan(1e-12);
  });

  it('conserves kinetic energy strictly inside pure magnetic field (<1e-6) using BorisPusher', () => {
    const p: ThreeStageComboParams = { ...baseParams, bFieldT: 3.8, bWidthM: 3.2 };
    const s0 = createInitialState(p);
    let s = s0;
    for (let i = 0; i < 420; i++) {
      const res = stepThreeStage(s, p, 1 / 240);
      s = res.nextState;
      if (res.halt) break;
    }
    expect(s.keOnBEntry).not.toBeNull();
    const inv = checkInvariants(s, s0, p);
    expect(inv[0]?.passed).toBe(true);
    expect(s.keDriftInB / Math.max(1, s.keOnBEntry ?? 1)).toBeLessThan(1e-6);
  });

  it('handles B=0, q=0, U1=0, and dt=0 cleanly without NaN or Infinity', () => {
    const cases: ThreeStageComboParams[] = [
      { ...baseParams, bFieldT: 0 },
      { ...baseParams, chargeC: 0 },
      { ...baseParams, uAccelV: 0 },
    ];
    for (const p of cases) {
      const s0 = createInitialState(p);
      const s1 = stepThreeStage(s0, p, 0).nextState;
      const obs = computeObservables(s1, p);
      for (const v of Object.values(obs)) {
        expect(Number.isFinite(v)).toBe(true);
      }
    }
  });
});
