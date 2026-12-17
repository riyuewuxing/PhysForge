import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { inductorCapacitorAcEngine, type InductorCapacitorAcParams } from './engine.js';
import { inductorCapacitorAcPlugin } from './plugin.js';

function makeParams(patch: Partial<InductorCapacitorAcParams>): InductorCapacitorAcParams {
  return resolvePluginParams(inductorCapacitorAcPlugin.paramSchema, patch) as InductorCapacitorAcParams;
}

describe('tb-x2-inductor-capacitor-ac physics engine', () => {
  it('passes DC through inductor and completely blocks DC in capacitor', () => {
    const s = inductorCapacitorAcEngine.createInitialState(
      makeParams({ sourceType: 'dc', voltageV: 12, bulbROhm: 20 })
    );
    expect(s.xlOhm).toBe(0);
    expect(s.currentLA).toBeCloseTo(s.currentRA, 6);
    expect(s.currentCA).toBe(0);
  });

  it('decreases inductor current and increases capacitor current as frequency increases', () => {
    const lowF = inductorCapacitorAcEngine.createInitialState(
      makeParams({ sourceType: 'ac', freqHz: 20, voltageV: 12, inductanceMh: 80, capacitanceUf: 80, bulbROhm: 20 })
    );
    const highF = inductorCapacitorAcEngine.createInitialState(
      makeParams({ sourceType: 'ac', freqHz: 300, voltageV: 12, inductanceMh: 80, capacitanceUf: 80, bulbROhm: 20 })
    );
    expect(highF.currentLA).toBeLessThan(lowF.currentLA);
    expect(highF.currentCA).toBeGreaterThan(lowF.currentCA);
  });

  it('matches XL = XC at resonant crossover frequency 1/(2*pi*sqrt(LC))', () => {
    const L = 0.08;
    const C = 80e-6;
    const f0 = 1 / (2 * Math.PI * Math.sqrt(L * C));
    const s = inductorCapacitorAcEngine.createInitialState(
      makeParams({ sourceType: 'ac', freqHz: f0, voltageV: 12, inductanceMh: 80, capacitanceUf: 80, bulbROhm: 20 })
    );
    expect(s.xlOhm).toBeCloseTo(s.xcOhm, 3);
    expect(s.currentLA).toBeCloseTo(s.currentCA, 5);
  });

  it('passes impedance invariants in both AC and DC modes', () => {
    for (const sourceType of ['ac', 'dc'] as const) {
      const p = makeParams({ sourceType, freqHz: 100, voltageV: 12, inductanceMh: 60, capacitanceUf: 50, bulbROhm: 20 });
      const s = inductorCapacitorAcEngine.step(inductorCapacitorAcEngine.createInitialState(p), p, 0.05).nextState;
      expect(inductorCapacitorAcEngine.checkInvariants!(s, s, p).every((i) => i.passed)).toBe(true);
    }
  });
});
