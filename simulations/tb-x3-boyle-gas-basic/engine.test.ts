import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { boyleGasEngine, type BoyleGasParams } from './engine.js';
import { boyleGasPlugin } from './plugin.js';

function makeParams(patch: Partial<BoyleGasParams>): BoyleGasParams {
  return resolvePluginParams(boyleGasPlugin.paramSchema, patch) as BoyleGasParams;
}

describe('tb-x3-boyle-gas-basic (玻意耳定律实验) physics engine', () => {
  it('satisfies P1 * V1 = P2 * V2 exactly under isothermal volume doubling', () => {
    const s1 = boyleGasEngine.createInitialState(makeParams({ gasVolumeMl: 30, temperatureK: 300, molesMilli: 1.2 }));
    const s2 = boyleGasEngine.createInitialState(makeParams({ gasVolumeMl: 60, temperatureK: 300, molesMilli: 1.2 }));
    expect(s1.pressureKpa / s2.pressureKpa).toBeCloseTo(2.0, 7);
    expect(s1.pressureKpa * 30).toBeCloseTo(s2.pressureKpa * 60, 6);
  });

  it('produces collinear P vs 1/V sample points passing through origin', () => {
    const state = boyleGasEngine.createInitialState(makeParams({ temperatureK: 300, molesMilli: 1.2 }));
    const slopes = state.samples.map((s) => s.pressureKpa / s.invVolumePerL);
    for (const slope of slopes) {
      expect(slope).toBeCloseTo(slopes[0]!, 6);
    }
  });

  it('places higher-temperature isotherm strictly above lower-temperature isotherm at equal volume', () => {
    const state = boyleGasEngine.createInitialState(makeParams({ gasVolumeMl: 25, temperatureK: 280 }));
    expect(state.hotPressureKpa / state.pressureKpa).toBeCloseTo((280 + 80) / 280, 7);
  });

  it('passes all PV conservation, P-1/V linearity and isotherm ordering invariants', () => {
    const params = makeParams({ gasVolumeMl: 10, temperatureK: 400, molesMilli: 2.4, compareHotCurve: true });
    const init = boyleGasEngine.createInitialState(params);
    const stepped = boyleGasEngine.step(init, params, 0.25).nextState;
    const reports = boyleGasEngine.checkInvariants!(stepped, init, params);
    expect(reports.length).toBeGreaterThanOrEqual(3);
    expect(reports.every((r) => r.passed)).toBe(true);
  });
});
