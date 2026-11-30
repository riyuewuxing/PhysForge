import { describe, expect, it } from 'vitest';
import { computeTrueCartAcceleration, generateTickerAndDiffAccel } from './engine.js';

describe('L2 X01 independent mechanics measurement references', () => {
  it('matches the signed cart and hanger force balance in SI units', () => {
    const cartMassKg = 0.5;
    const hangerMassKg = 0.2;
    const tiltDeg = 3;
    const frictionN = 0.05;
    const g = 9.8;
    const expected = (hangerMassKg * g + cartMassKg * g * Math.sin(tiltDeg * Math.PI / 180) - frictionN)
      / (cartMassKg + hangerMassKg);

    expect(computeTrueCartAcceleration(cartMassKg, hangerMassKg, tiltDeg, frictionN)).toBeCloseTo(expected, 13);
  });

  it('generates a deterministic synthetic 50 Hz tape and recovers acceleration by six-interval differencing', () => {
    const accelerationMps2 = 2.5;
    const { dots, aDiff } = generateTickerAndDiffAccel(accelerationMps2, 0, 20261130);

    expect(dots).toHaveLength(7);
    for (const dot of dots) {
      const expectedPositionCm = (0.15 * dot.timeS + 0.5 * accelerationMps2 * dot.timeS ** 2) * 100;
      expect(dot.timeS).toBeCloseTo(dot.index * 0.1, 14);
      expect(dot.posCm).toBeCloseTo(expectedPositionCm, 12);
    }
    expect(aDiff).toBeCloseTo(accelerationMps2, 12);

    const noisyA = generateTickerAndDiffAccel(accelerationMps2, 0.15, 20261130);
    const noisyRepeat = generateTickerAndDiffAccel(accelerationMps2, 0.15, 20261130);
    const noisyDifferentSeed = generateTickerAndDiffAccel(accelerationMps2, 0.15, 20261131);
    expect(noisyRepeat).toEqual(noisyA);
    expect(noisyDifferentSeed.dots).not.toEqual(noisyA.dots);
  });

  it('keeps a negative-acceleration tape moving forward under the documented opposing-friction assumption', () => {
    const { dots, aDiff } = generateTickerAndDiffAccel(-0.5, 0, 20261130);

    expect(dots.every((dot, index) => index === 0 || dot.posCm > dots[index - 1]!.posCm)).toBe(true);
    expect(aDiff).toBeCloseTo(-0.5, 12);
  });
});
