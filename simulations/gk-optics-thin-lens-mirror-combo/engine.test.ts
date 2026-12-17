import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { opticsComboEngine, type OpticsComboParams } from './engine.js';
import { opticsComboPlugin } from './plugin.js';

function makeParams(patch: Partial<OpticsComboParams>): OpticsComboParams {
  return resolvePluginParams(opticsComboPlugin.paramSchema, patch) as OpticsComboParams;
}

describe('gk-optics-thin-lens-mirror-combo physics engine', () => {
  it('computes exact TIR escape radius R = H/sqrt(n^2 - 1) and apparent depth H/n', () => {
    // n = sqrt(2) ~ 1.41421356 -> C = 45 deg, R = H
    const p = makeParams({ mode: 'water-tir-circle', refractiveIndexN: Math.SQRT2, sourceDepthM: 1.5 });
    const s = opticsComboEngine.createInitialState(p);
    expect(s.criticalAngleDeg).toBeCloseTo(45, 4);
    expect(s.escapeRadiusM).toBeCloseTo(1.5, 4);
    expect(s.apparentDepthM).toBeCloseTo(1.5 / Math.SQRT2, 5);
  });

  it('produces real magnified image when f < u < 2f', () => {
    const s = opticsComboEngine.createInitialState(
      makeParams({ mode: 'thin-lens-formula', focalLengthCm: 20, objectDistCm: 30 })
    );
    expect(s.imageType).toBe(1);
    expect(s.imageDistCm).toBeCloseTo(60, 5);
    expect(s.magnification).toBeCloseTo(2.0, 5);
  });

  it('produces virtual upright magnified image when u < f', () => {
    const s = opticsComboEngine.createInitialState(
      makeParams({ mode: 'thin-lens-formula', focalLengthCm: 20, objectDistCm: 12 })
    );
    expect(s.imageType).toBe(-1);
    expect(s.imageDistCm).toBeCloseTo(-30, 5);
    expect(s.magnification).toBeCloseTo(2.5, 5);
  });

  it('passes Snell critical angle and Gauss lens invariants', () => {
    const p = makeParams({ mode: 'thin-lens-formula', refractiveIndexN: 1.5, sourceDepthM: 1.0, focalLengthCm: 20, objectDistCm: 50 });
    const s = opticsComboEngine.createInitialState(p);
    expect(opticsComboEngine.checkInvariants!(s, s, p).every((i) => i.passed)).toBe(true);
  });
});
