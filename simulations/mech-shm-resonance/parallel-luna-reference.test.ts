import { describe, expect, it } from 'vitest';
import { createInitialState, stepShmResonance, type ShmResonanceParams } from './engine.js';

const base: ShmResonanceParams = {
  mode: 'pendulum-compare',
  lengthL: 1,
  gravityG: 9.8,
  massM: 0.5,
  initialAngleDeg: 1,
  dampingGamma: 0,
  driveAccelAmp: 0,
  driveOmega: 0
};

function measuredPeriod(initialAngleDeg: number): number {
  const params = { ...base, initialAngleDeg };
  let state = createInitialState(params);
  while (state.measuredPeriod === null && state.t < 8) {
    state = stepShmResonance(state, params, 0.02).nextState;
  }
  if (state.measuredPeriod === null) throw new Error('Expected two upward zero crossings within 8 seconds.');
  return state.measuredPeriod;
}

function completeEllipticK(modulus: number, intervals = 4096): number {
  const h = (Math.PI / 2) / intervals;
  let sum = 1 + 1 / Math.sqrt(1 - modulus * modulus);
  for (let i = 1; i < intervals; i++) {
    const phi = i * h;
    const value = 1 / Math.sqrt(1 - modulus * modulus * Math.sin(phi) ** 2);
    sum += (i % 2 === 0 ? 2 : 4) * value;
  }
  return (h / 3) * sum;
}

describe('L2 M11 independent pendulum period references', () => {
  it('agrees with T = 2π√(L/g) in the small-angle regime using upward-crossing events', () => {
    const angleRad = Math.PI / 180;
    const period = measuredPeriod(1);
    const smallAnglePeriod = 2 * Math.PI * Math.sqrt(base.lengthL / base.gravityG);
    const expectedLeadingCorrection = angleRad ** 2 / 16;

    expect(Math.abs(period / smallAnglePeriod - 1)).toBeLessThan(1e-4);
    expect(period / smallAnglePeriod - 1).toBeGreaterThan(0);
    expect(period / smallAnglePeriod - 1).toBeCloseTo(expectedLeadingCorrection, 4);
  });

  it('matches the finite-amplitude elliptic-integral period rather than applying the small-angle formula at 60°', () => {
    const theta0 = Math.PI / 3;
    const exactFiniteAmplitudePeriod = 4 * Math.sqrt(base.lengthL / base.gravityG) * completeEllipticK(Math.sin(theta0 / 2));
    const measured = measuredPeriod(60);

    expect(Math.abs(measured - exactFiniteAmplitudePeriod) / exactFiniteAmplitudePeriod).toBeLessThan(1e-5);
    expect(measured / (2 * Math.PI * Math.sqrt(base.lengthL / base.gravityG)) - 1).toBeGreaterThan(0.07);
  });
});
