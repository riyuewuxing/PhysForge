import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { inclinePulleyEngine, type InclinePulleyParams } from './engine.js';
import { inclinePulleyPlugin } from './plugin.js';

function makeParams(patch: Partial<InclinePulleyParams>): InclinePulleyParams {
  return resolvePluginParams(inclinePulleyPlugin.paramSchema, patch) as InclinePulleyParams;
}

describe('gk-mech-incline-pulley-system physics engine', () => {
  it('keeps internal pushing force N_AB strictly independent of friction mu when moving', () => {
    const smooth = inclinePulleyEngine.createInitialState(
      makeParams({ mode: 'two-blocks-push', massAKg: 2, massBKg: 6, frictionMu: 0, externalForceN: 40 })
    );
    const rough = inclinePulleyEngine.createInitialState(
      makeParams({ mode: 'two-blocks-push', massAKg: 2, massBKg: 6, frictionMu: 0.3, externalForceN: 40 })
    );
    expect(smooth.accelMps2).toBeGreaterThan(rough.accelMps2);
    expect(smooth.internalForceN).toBeCloseTo(30, 5);
    expect(rough.internalForceN).toBeCloseTo(30, 5);
  });

  it('computes exact tension T = m_B(g - a) < m_B g on incline pulley acceleration', () => {
    const p = makeParams({ mode: 'incline-pulley', massAKg: 2, massBKg: 3, inclineDeg: 30, frictionMu: 0 });
    const s = inclinePulleyEngine.createInitialState(p);
    // a = (3g - 2g*0.5)/5 = 0.4g = 3.92
    expect(s.accelMps2).toBeCloseTo(0.4 * 9.8, 5);
    expect(s.internalForceN).toBeCloseTo(3 * (9.8 - 0.4 * 9.8), 5);
    expect(s.internalForceN).toBeLessThan(3 * 9.8);
  });

  it('locks statically when driving force is within static friction limit', () => {
    const p = makeParams({ mode: 'incline-pulley', massAKg: 3, massBKg: 1.5, inclineDeg: 30, frictionMu: 0.35 });
    const s = inclinePulleyEngine.createInitialState(p);
    expect(s.accelMps2).toBe(0);
    expect(s.internalForceN).toBeCloseTo(1.5 * 9.8, 5);
  });

  it('passes invariants across both modes', () => {
    for (const mode of ['incline-pulley', 'two-blocks-push'] as const) {
      const p = makeParams({ mode, massAKg: 2, massBKg: 4, inclineDeg: 30, frictionMu: 0.2, externalForceN: 50 });
      const s = inclinePulleyEngine.step(inclinePulleyEngine.createInitialState(p), p, 0.1).nextState;
      expect(inclinePulleyEngine.checkInvariants!(s, s, p).every((i) => i.passed)).toBe(true);
    }
  });
});
