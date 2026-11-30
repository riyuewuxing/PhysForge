import { describe, expect, it } from 'vitest';
import { computeKeyOpticsMetrics, evalFraunhoferGratingIntensity, type WaveOpticsParams } from './engine.js';

const optics: WaveOpticsParams = {
  mode: 'single-slit-grating',
  wavelengthNm: 500,
  refractiveIndexN2: 1,
  wedgeAngleDeg: 0,
  defectMode: 'flat',
  lensRadiusR: 2,
  slitWidthMicron: 50,
  gratingPitchMicron: 200,
  slitCountN: 4,
  halfWaveLoss: true
};

const sinc = (x: number) => (x === 0 ? 1 : Math.sin(x) / x);

describe('L2 O01 far-field diffraction references and conditions', () => {
  it('matches independently calculated grating maxima, single-slit envelope, and missing order', () => {
    const lambdaMicron = optics.wavelengthNm * 1e-3;
    const firstOrderQ = lambdaMicron / optics.gratingPitchMicron;
    const firstOrderExpected = sinc(Math.PI * optics.slitWidthMicron * firstOrderQ / lambdaMicron) ** 2;
    const missingOrderQ = lambdaMicron / optics.slitWidthMicron;
    const metrics = computeKeyOpticsMetrics(optics);

    expect(evalFraunhoferGratingIntensity(0, optics)).toBeCloseTo(1, 14);
    expect(evalFraunhoferGratingIntensity(firstOrderQ, optics)).toBeCloseTo(firstOrderExpected, 13);
    expect(firstOrderExpected).toBeCloseTo(sinc(Math.PI / 4) ** 2, 14);
    expect(evalFraunhoferGratingIntensity(missingOrderQ, optics)).toBeLessThan(1e-28);
    expect(metrics.missingOrders).toContain(4);
  });

  it('uses finite-screen geometry only as a far-field, small-angle conversion', () => {
    const lambdaM = optics.wavelengthNm * 1e-9;
    const pitchM = optics.gratingPitchMicron * 1e-6;
    const slitWidthM = optics.slitWidthMicron * 1e-6;
    const screenDistanceM = 20;
    const q = lambdaM / pitchM;
    const exactScreenY = screenDistanceM * q / Math.sqrt(1 - q * q);
    const paraxialScreenY = screenDistanceM * lambdaM / pitchM;
    const fullApertureM = (optics.slitCountN - 1) * pitchM + slitWidthM;
    const fresnelNumber = fullApertureM ** 2 / (lambdaM * screenDistanceM);

    expect(Math.abs(exactScreenY - paraxialScreenY) / exactScreenY).toBeLessThan(4e-6);
    expect(Math.abs(q)).toBeLessThan(0.003);
    expect(fresnelNumber).toBeLessThan(0.05);
    expect(paraxialScreenY).toBeCloseTo(0.05, 12); // 5 cm at this deliberately long screen distance.
  });
});
