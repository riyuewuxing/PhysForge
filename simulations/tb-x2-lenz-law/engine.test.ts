import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { lenzLawEngine, type LenzLawParams } from './engine.js';
import { lenzLawPlugin } from './plugin.js';

function makeParams(patch: Partial<LenzLawParams>): LenzLawParams {
  return resolvePluginParams(lenzLawPlugin.paramSchema, patch) as LenzLawParams;
}

describe('tb-x2-lenz-law physics engine', () => {
  it('enforces 增反 (lenzRelation = -1) and repulsive force when N-pole approaches', () => {
    const p = makeParams({ polarity: 'N-down', motionSpeedMps: 1.5, coilTurns: 120, coilROhm: 4 });
    const s = lenzLawEngine.createInitialState(p);
    expect(s.lenzRelation).toBe(-1);
    expect(s.opposingForceN).toBeGreaterThan(0); // pushes magnet upward (+z) away from coil
    expect(s.opposingForceN * s.dzDt).toBeLessThan(0);
  });

  it('enforces 减同 (lenzRelation = +1) and attractive force when N-pole recedes', () => {
    const p = makeParams({ polarity: 'N-down', motionSpeedMps: -1.5, coilTurns: 120, coilROhm: 4 });
    const s = lenzLawEngine.createInitialState(p);
    expect(s.lenzRelation).toBe(1);
    expect(s.opposingForceN).toBeLessThan(0); // pulls magnet downward (-z) back toward coil
    expect(s.opposingForceN * s.dzDt).toBeLessThan(0);
  });

  it('reverses induced current when polarity flips from N-down to S-down at same speed', () => {
    const sN = lenzLawEngine.createInitialState(makeParams({ polarity: 'N-down', motionSpeedMps: 1.2 }));
    const sS = lenzLawEngine.createInitialState(makeParams({ polarity: 'S-down', motionSpeedMps: 1.2 }));
    expect(sS.inducedCurrentA).toBeCloseTo(-sN.inducedCurrentA, 6);
    expect(sS.lenzRelation).toBe(-1);
  });

  it('passes Faraday and energy conservation invariants during auto oscillation', () => {
    const p = makeParams({ polarity: 'N-down', motionSpeedMps: 1.2, autoOscillate: true });
    let s = lenzLawEngine.createInitialState(p);
    for (let i = 0; i < 10; i++) {
      s = lenzLawEngine.step(s, p, 0.1).nextState;
      expect(lenzLawEngine.checkInvariants!(s, s, p).every((x) => x.passed)).toBe(true);
    }
  });
});
