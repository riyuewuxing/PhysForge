import { describe, expect, it } from 'vitest';
import { leverBalanceEngine, type LeverBalanceParams } from './engine.js';
import { juniorLeverBalancePlugin } from './plugin.js';

describe('junior-lever-balance engine (J01)', () => {
  const balanced: LeverBalanceParams = {
    fulcrumX: 0,
    leftForceN: 2,
    leftArmM: 0.3,
    leftAngleDeg: 0,
    rightForceN: 3,
    rightArmM: 0.2,
    rightAngleDeg: 0,
  };

  it('balances 2 N x 0.30 m against 3 N x 0.20 m with zero net torque', () => {
    const s = leverBalanceEngine.createInitialState(balanced);
    expect(s.leftTorqueNm).toBeCloseTo(0.6, 10);
    expect(s.rightTorqueNm).toBeCloseTo(-0.6, 10);
    expect(s.netTorqueNm).toBeCloseTo(0, 10);
    expect(s.balanced).toBe(true);
  });

  it('gives zero torque when force acts along the lever rod (90 deg from vertical)', () => {
    const along = leverBalanceEngine.createInitialState({ ...balanced, leftAngleDeg: 90, rightForceN: 0 });
    expect(Math.abs(along.leftTorqueNm)).toBeLessThan(1e-10);
    expect(along.leftPerpArmM).toBeLessThan(1e-10);
    expect(along.balanced).toBe(true);
  });

  it('tilts toward the heavier side when shifting fulcrum', () => {
    const shifted = leverBalanceEngine.createInitialState({ ...balanced, fulcrumX: 0.05 });
    expect(shifted.netTorqueNm).toBeGreaterThan(0);
    expect(shifted.tiltSign).toBe(1);
    let s = shifted;
    for (let i = 0; i < 60; i++) s = leverBalanceEngine.step(s, { ...balanced, fulcrumX: 0.05 }, 1 / 60).nextState;
    expect(s.tiltRad).toBeGreaterThan(0);
  });

  it('computes exact tilted 2D cross-product torque for angled forces and aligns handles/vectors', () => {
    const angled: LeverBalanceParams = { ...balanced, leftForceN: 4, leftAngleDeg: 90, rightForceN: 0 };
    let s = leverBalanceEngine.createInitialState(angled);
    s = { ...s, tiltRad: 0.2, omega: 0 };
    const next = leverBalanceEngine.step(s, angled, 1 / 240).nextState;
    const expectedTau = -0.3 * (-4 * Math.sin(next.tiltRad));
    expect(next.leftTorqueNm).toBeCloseTo(expectedTau, 10);
    expect(next.netTorqueNm).toBeCloseTo(next.leftTorqueNm + next.rightTorqueNm, 12);
    expect(leverBalanceEngine.checkInvariants!(next, s, angled).every((r) => r.passed)).toBe(true);

    // Control handles & force vectors must match tilted beam coordinates including fulcrumX shift
    const shifted: LeverBalanceParams = { ...balanced, fulcrumX: 0.05 };
    const ss = { ...leverBalanceEngine.createInitialState(shifted), tiltRad: 0.25 };
    const hLeft = juniorLeverBalancePlugin.getControlHandles!(ss, shifted).find((h) => h.id === 'left-load')!;
    const vLeft = juniorLeverBalancePlugin.getForceVectors!(ss, shifted).find((v) => v.id === 'f1')!;
    const expectedX = 0.05 + (-0.3 - 0.05) * Math.cos(0.25);
    const expectedY = (-0.3 - 0.05) * Math.sin(0.25);
    expect(hLeft.position.x).toBeCloseTo(expectedX, 10);
    expect(hLeft.position.y).toBeCloseTo(expectedY, 10);
    expect(vLeft.origin.x).toBeCloseTo(expectedX, 10);
    expect(vLeft.origin.y).toBeCloseTo(expectedY, 10);
  });
});
