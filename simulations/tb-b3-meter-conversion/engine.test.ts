import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { meterConversionEngine, type MeterConversionParams } from './engine.js';
import { meterConversionPlugin } from './plugin.js';

function makeParams(patch: Partial<MeterConversionParams>): MeterConversionParams {
  return resolvePluginParams(meterConversionPlugin.paramSchema, patch) as MeterConversionParams;
}

describe('tb-b3-meter-conversion physics engine', () => {
  it('computes exact shunt resistor for ammeter conversion', () => {
    const params = makeParams({ mode: 'ammeter', igMicroA: 500, rgOhm: 200, targetRange: 10, measuredInput: 10 });
    const s = meterConversionEngine.createInitialState(params);
    // R_shunt = 0.0005*200 / (0.01 - 0.0005) = 0.1 / 0.0095
    expect(s.addedResistorOhm).toBeCloseTo(0.1 / 0.0095, 4);
    expect(s.deflectionRatio).toBeCloseTo(1.0, 5);
  });

  it('computes exact series resistor for voltmeter conversion', () => {
    const params = makeParams({ mode: 'voltmeter', igMicroA: 500, rgOhm: 200, targetRange: 3, measuredInput: 1.5 });
    const s = meterConversionEngine.createInitialState(params);
    expect(s.addedResistorOhm).toBeCloseTo(5800, 4);
    expect(s.equivalentROhm).toBeCloseTo(6000, 4);
    expect(s.deflectionRatio).toBeCloseTo(0.5, 5);
  });

  it('produces exact half-scale deflection at ohmmeter mid-resistance', () => {
    const params = makeParams({ mode: 'ohmmeter', igMicroA: 500, rgOhm: 200, targetRange: 1.5, measuredInput: 3.0 });
    const s = meterConversionEngine.createInitialState(params);
    expect(s.equivalentROhm).toBeCloseTo(3000, 4);
    expect(s.deflectionRatio).toBeCloseTo(0.5, 5);
  });

  it('passes all physical invariants across all three modes', () => {
    for (const mode of ['ammeter', 'voltmeter', 'ohmmeter'] as const) {
      const p = makeParams({ mode, igMicroA: 500, rgOhm: 200, targetRange: 5, measuredInput: 2 });
      const s = meterConversionEngine.createInitialState(p);
      const invs = meterConversionEngine.checkInvariants!(s, s, p);
      expect(invs.every((x) => x.passed)).toBe(true);
    }
  });
});
