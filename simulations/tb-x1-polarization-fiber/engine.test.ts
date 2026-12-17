import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { polarizationFiberEngine, type PolarizationFiberParams } from './engine.js';
import { polarizationFiberPlugin } from './plugin.js';

function makeParams(patch: Partial<PolarizationFiberParams>): PolarizationFiberParams {
  return resolvePluginParams(polarizationFiberPlugin.paramSchema, patch) as PolarizationFiberParams;
}

describe('tb-x1-polarization-fiber (光的偏振与光纤全反射) physics engine', () => {
  it('follows Malus law I2 = 0.5 * I0 * cos^2(theta) across 0°, 60°, and 90°', () => {
    const p0 = polarizationFiberEngine.createInitialState(makeParams({ mode: 'polarization', analyzerAngleDeg: 0 }));
    const p60 = polarizationFiberEngine.createInitialState(makeParams({ mode: 'polarization', analyzerAngleDeg: 60 }));
    const p90 = polarizationFiberEngine.createInitialState(makeParams({ mode: 'polarization', analyzerAngleDeg: 90 }));

    expect(p0.polarizerRatio).toBeCloseTo(0.5, 7);
    expect(p0.analyzerRatio).toBeCloseTo(0.5, 7);
    expect(p60.analyzerRatio).toBeCloseTo(0.125, 7); // 0.5 * (0.5)^2 = 0.125
    expect(p90.analyzerRatio).toBeLessThan(1e-12);
  });

  it('computes critical angle C = arcsin(n2/n1) and total internal reflection for small entry angles', () => {
    const params = makeParams({
      mode: 'optical-fiber',
      coreIndexN1: 1.52,
      cladIndexN2: 1.40,
      entryAngleDeg: 18,
    });
    const state = polarizationFiberEngine.createInitialState(params);
    const expectedC = (Math.asin(1.40 / 1.52) * 180) / Math.PI;
    expect(state.criticalAngleDeg).toBeCloseTo(expectedC, 6);
    expect(state.claddingIncidenceDeg).toBeGreaterThan(state.criticalAngleDeg);
    expect(state.isTotalInternalReflection).toBe(true);
  });

  it('detects cladding leakage when entry angle exceeds acceptance cone or cladding index rises', () => {
    const params = makeParams({
      mode: 'optical-fiber',
      coreIndexN1: 1.52,
      cladIndexN2: 1.44,
      entryAngleDeg: 50,
    });
    const state = polarizationFiberEngine.createInitialState(params);
    expect(state.claddingIncidenceDeg).toBeLessThan(state.criticalAngleDeg);
    expect(state.isTotalInternalReflection).toBe(false);
    expect(state.refractedAngleDeg).toBeLessThan(90);
  });

  it('handles n2 >= n1 boundary safely without NaN and passes all invariants', () => {
    const edge = makeParams({
      mode: 'optical-fiber',
      coreIndexN1: 1.45,
      cladIndexN2: 1.55,
      entryAngleDeg: 65,
    });
    const init = polarizationFiberEngine.createInitialState(edge);
    const obs = polarizationFiberEngine.computeObservables(init, edge);
    for (const v of Object.values(obs)) {
      expect(Number.isFinite(v)).toBe(true);
    }
    const reports = polarizationFiberEngine.checkInvariants!(init, init, edge);
    expect(reports.every((r) => r.passed)).toBe(true);
  });
});
