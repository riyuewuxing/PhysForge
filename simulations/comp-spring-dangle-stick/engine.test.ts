import { describe, expect, it } from 'vitest';
import { dangleStickSimEngine, type DangleStickSimParams } from './engine.js';

describe('comp-spring-dangle-stick engine (C01)', () => {
  const base: DangleStickSimParams = {
    massKg: 1.5,
    lengthM: 1.0,
    stiffnessK: 45,
    restLengthM: 0.45,
    inertiaFactor: 1.0,
    initOffsetX: 0,
    initOffsetY: 0,
    initAngleOffsetDeg: 0,
  };

  it('maintains static vertical equilibrium with extension mg/k and zero torque', () => {
    let s = dangleStickSimEngine.createInitialState(base);
    expect(s.springExtensionM).toBeCloseTo((base.massKg * 9.8) / base.stiffnessK, 9);
    expect(Math.abs(s.torqueNm)).toBeLessThan(1e-9);
    for (let i = 0; i < 120; i++) {
      s = dangleStickSimEngine.step(s, base, 1 / 120).nextState;
    }
    expect(Math.abs(s.stick.vy)).toBeLessThan(1e-6);
    expect(Math.abs(s.torqueNm)).toBeLessThan(1e-6);
  });

  it('conserves mechanical energy and exact stick length during coupled eccentric swing', () => {
    const swing: DangleStickSimParams = { ...base, initOffsetX: 0.18, initAngleOffsetDeg: 35 };
    let s = dangleStickSimEngine.createInitialState(swing);
    expect(Math.abs(s.torqueNm)).toBeGreaterThan(0.1);
    for (let i = 0; i < 600; i++) {
      s = dangleStickSimEngine.step(s, swing, 1 / 120).nextState;
    }
    expect(s.energyRelErr).toBeLessThan(1e-5);
    expect(s.stickLengthM).toBeCloseTo(swing.lengthM, 10);
  });

  it('changes angular acceleration when inertiaFactor differs from uniform rod (1.0)', () => {
    const pUniform: DangleStickSimParams = { ...base, initAngleOffsetDeg: 30, inertiaFactor: 1.0 };
    const pEnds: DangleStickSimParams = { ...base, initAngleOffsetDeg: 30, inertiaFactor: 3.0 };
    let su = dangleStickSimEngine.createInitialState(pUniform);
    let se = dangleStickSimEngine.createInitialState(pEnds);
    for (let i = 0; i < 20; i++) {
      su = dangleStickSimEngine.step(su, pUniform, 1 / 240).nextState;
      se = dangleStickSimEngine.step(se, pEnds, 1 / 240).nextState;
    }
    expect(Math.abs(su.stick.omega)).toBeGreaterThan(Math.abs(se.stick.omega));
  });
});
