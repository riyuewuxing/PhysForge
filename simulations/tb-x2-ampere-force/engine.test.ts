import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { ampereForceEngine, type AmpereForceParams } from './engine.js';
import { ampereForcePlugin } from './plugin.js';

function makeParams(patch: Partial<AmpereForceParams>): AmpereForceParams {
  return resolvePluginParams(ampereForcePlugin.paramSchema, patch) as AmpereForceParams;
}

describe('tb-x2-ampere-force physics engine', () => {
  it('computes exact F = BIL sin(theta) and reverses sign with negative current', () => {
    const sPos = ampereForceEngine.createInitialState(
      makeParams({ mode: 'wire-rail', bFieldT: 0.6, currentA: 4, wireLengthM: 0.5, angleDeg: 30 })
    );
    const sNeg = ampereForceEngine.createInitialState(
      makeParams({ mode: 'wire-rail', bFieldT: 0.6, currentA: -4, wireLengthM: 0.5, angleDeg: 30 })
    );
    expect(sPos.ampereForceN).toBeCloseTo(0.6, 6);
    expect(sNeg.ampereForceN).toBeCloseTo(-0.6, 6);
  });

  it('produces zero ampere force when current is parallel to B (theta = 0)', () => {
    const s = ampereForceEngine.createInitialState(
      makeParams({ mode: 'wire-rail', bFieldT: 1.0, currentA: 6, wireLengthM: 0.5, angleDeg: 0 })
    );
    expect(s.ampereForceN).toBeCloseTo(0, 6);
    expect(s.accelMps2).toBeCloseTo(0, 6);
  });

  it('yields strictly linear galvanometer deflection proportional to current in radial B', () => {
    const s1 = ampereForceEngine.createInitialState(makeParams({ mode: 'galvanometer', bFieldT: 0.5, currentA: 2, turnsN: 200 }));
    const s2 = ampereForceEngine.createInitialState(makeParams({ mode: 'galvanometer', bFieldT: 0.5, currentA: 4, turnsN: 200 }));
    expect(s2.galvoAngleDeg).toBeCloseTo(s1.galvoAngleDeg * 2, 5);
  });

  it('passes invariants after stepping', () => {
    const p = makeParams({ mode: 'wire-rail', bFieldT: 0.6, currentA: 3, wireLengthM: 0.4, angleDeg: 90, massKg: 0.2 });
    const s = ampereForceEngine.step(ampereForceEngine.createInitialState(p), p, 0.1).nextState;
    expect(s.wireV).toBeGreaterThan(0);
    expect(ampereForceEngine.checkInvariants!(s, s, p).every((i) => i.passed)).toBe(true);
  });
});
