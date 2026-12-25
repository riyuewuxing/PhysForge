import { describe, expect, it } from 'vitest';
import {
  computeDangleStickEnergy,
  stepDangleStick,
  type DangleStickParams,
  type DangleStickState,
} from './dangleStick.js';

const base: DangleStickParams = {
  massKg: 2,
  lengthM: 1.2,
  stiffnessK: 80,
  restLengthM: 0.6,
  anchorX: 0,
  anchorY: 0,
  gravityG: 9.8,
};

describe('C01 spring-dangled uniform rigid stick', () => {
  it('stays in vertical equilibrium at extension mg/k and matches vertical SHM period 2π√(m/k)', () => {
    const extEq = (base.massKg * base.gravityG) / base.stiffnessK;
    const attachYEq = base.anchorY - (base.restLengthM + extEq);
    const yEq = attachYEq - base.lengthM * 0.5;
    // theta = +pi/2 => attachment point a = r + (L/2)(0, 1) at top end
    const sEq: DangleStickState = { t: 0, x: 0, y: yEq, theta: Math.PI / 2, vx: 0, vy: 0, omega: 0, singular: false };
    let cur = sEq;
    for (let i = 0; i < 240; i++) {
      cur = stepDangleStick(cur, base, 1 / 240);
    }
    expect(Math.abs(cur.y - yEq)).toBeLessThan(1e-9);
    expect(Math.abs(cur.theta - Math.PI / 2)).toBeLessThan(1e-9);
    expect(Math.abs(cur.omega)).toBeLessThan(1e-9);

    // Pure vertical small oscillation: check return after analytic T = 2π√(m/k)
    const exactT = 2 * Math.PI * Math.sqrt(base.massKg / base.stiffnessK);
    const amp = 0.05;
    let osc: DangleStickState = { ...sEq, y: yEq - amp };
    const steps = 600;
    for (let i = 0; i < steps; i++) {
      osc = stepDangleStick(osc, base, exactT / steps);
    }
    expect(Math.abs(osc.y - (yEq - amp))).toBeLessThan(1e-4);
    expect(Math.abs(osc.vy)).toBeLessThan(1e-3);
  });

  it('conserves total mechanical energy during coupled eccentric swinging', () => {
    const s0: DangleStickState = {
      t: 0,
      x: 0.25,
      y: -1.45,
      theta: Math.PI / 2 - 0.5,
      vx: 0.3,
      vy: 0,
      omega: 0.8,
      singular: false,
    };
    const e0 = computeDangleStickEnergy(s0, base).total;
    let cur = s0;
    for (let i = 0; i < 960; i++) {
      cur = stepDangleStick(cur, base, 1 / 240);
    }
    const e1 = computeDangleStickEnergy(cur, base).total;
    expect(Math.abs(e1 - e0) / Math.max(1, Math.abs(e0))).toBeLessThan(1e-6);
    expect(cur.singular).toBe(false);
  });

  it('flags singular configuration |b - a| -> 0 without NaN or Infinity', () => {
    const sSing: DangleStickState = {
      t: 0,
      x: 0,
      y: -base.lengthM * 0.5,
      theta: Math.PI / 2,
      vx: 0,
      vy: 0,
      omega: 0,
      singular: false,
    };
    const next = stepDangleStick(sSing, base, 1 / 240);
    expect(next.singular).toBe(true);
    expect(Number.isFinite(next.x) && Number.isFinite(next.y) && Number.isFinite(next.omega)).toBe(true);
  });
});
