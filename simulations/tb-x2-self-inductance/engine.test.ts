import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { selfInductanceEngine, type SelfInductanceParams } from './engine.js';
import { selfInductancePlugin } from './plugin.js';

function makeParams(patch: Partial<SelfInductanceParams>): SelfInductanceParams {
  return resolvePluginParams(selfInductancePlugin.paramSchema, patch) as SelfInductanceParams;
}

describe('tb-x2-self-inductance physics engine', () => {
  it('shows exponential lag in inductor branch during power-on', () => {
    const p = makeParams({ mode: 'power-on', emfV: 6, inductanceH: 2, coilROhm: 5, bulbROhm: 15 });
    const s0 = selfInductanceEngine.createInitialState(p);
    const sTau = selfInductanceEngine.step(s0, p, s0.tauS).nextState;
    expect(s0.bulbACurrentA).toBeCloseTo(0, 6);
    expect(s0.bulb2CurrentA).toBeCloseTo(0.3, 6);
    expect(sTau.bulbACurrentA).toBeCloseTo(0.3 * (1 - Math.exp(-1)), 5);
  });

  it('produces reversed current and bright flash when R_L < R_A on power-off', () => {
    const p = makeParams({ mode: 'power-off', emfV: 6, inductanceH: 2, coilROhm: 4, bulbROhm: 16, switchOffTimeS: 0.8 });
    const sBefore = selfInductanceEngine.createInitialState(p);
    const sAfter = selfInductanceEngine.step(sBefore, p, 0.801).nextState;
    expect(sBefore.bulbACurrentA).toBeCloseTo(6 / 16, 6);
    expect(sAfter.bulbACurrentA).toBeLessThan(-1.4); // reversed & ~4x larger magnitude
    expect(sAfter.flashRatio).toBeGreaterThan(15);
  });

  it('does NOT flash when R_L > R_A on power-off', () => {
    const p = makeParams({ mode: 'power-off', emfV: 6, inductanceH: 2, coilROhm: 20, bulbROhm: 10, switchOffTimeS: 0.8 });
    const sAfter = selfInductanceEngine.step(selfInductanceEngine.createInitialState(p), p, 0.801).nextState;
    expect(sAfter.bulbACurrentA).toBeLessThan(0);
    expect(sAfter.flashRatio).toBeLessThan(0.3);
  });

  it('passes RL time constant and KVL invariants across modes', () => {
    for (const mode of ['power-on', 'power-off'] as const) {
      const p = makeParams({ mode, emfV: 6, inductanceH: 2.4, coilROhm: 4, bulbROhm: 16, switchOffTimeS: 0.8 });
      const s = selfInductanceEngine.step(selfInductanceEngine.createInitialState(p), p, 1.1).nextState;
      expect(selfInductanceEngine.checkInvariants!(s, s, p).every((i) => i.passed)).toBe(true);
    }
  });
});
