import { describe, expect, it } from 'vitest';
import { liquidPressureEngine } from './engine.js';

describe('junior-liquid-pressure engine (J04)', () => {
  it('computes 1960 Pa gauge pressure at 0.20 m water depth (g=9.8 m/s^2)', () => {
    const s = liquidPressureEngine.createInitialState({ vesselShape: 'cylinder', liquidDensityKgM3: 1000, depthM: 0.2 });
    expect(s.gaugePressurePa).toBeCloseTo(1960, 6);
    expect(s.manometerDiffCm).toBeCloseTo(20, 6);
  });

  it('gives zero gauge pressure at the free surface and is vessel-shape invariant', () => {
    const surf = liquidPressureEngine.createInitialState({ vesselShape: 'cylinder', liquidDensityKgM3: 1000, depthM: 0 });
    expect(surf.gaugePressurePa).toBe(0);
    const flared = liquidPressureEngine.createInitialState({ vesselShape: 'flared', liquidDensityKgM3: 1000, depthM: 0.2 });
    const narrow = liquidPressureEngine.createInitialState({ vesselShape: 'narrow', liquidDensityKgM3: 1000, depthM: 0.2 });
    const comm = liquidPressureEngine.createInitialState({ vesselShape: 'communicating', liquidDensityKgM3: 1000, depthM: 0.2 });
    expect(flared.gaugePressurePa).toBeCloseTo(narrow.gaugePressurePa, 10);
    expect(comm.gaugePressurePa).toBeCloseTo(narrow.gaugePressurePa, 10);
  });

  it('keeps checkInvariants consistent when depthM exceeds 0.6 m vessel limit', () => {
    const deep = { vesselShape: 'cylinder' as const, liquidDensityKgM3: 1000, depthM: 0.85 };
    const s = liquidPressureEngine.createInitialState(deep);
    expect(s.depthM).toBeCloseTo(0.6, 10);
    expect(liquidPressureEngine.checkInvariants!(s, s, deep).every((r) => r.passed)).toBe(true);
  });
});
