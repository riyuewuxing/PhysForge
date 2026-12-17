import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { impulseMomentumEngine, type ImpulseMomentumParams } from './engine.js';
import { impulseMomentumPlugin } from './plugin.js';

function makeParams(patch: Partial<ImpulseMomentumParams>): ImpulseMomentumParams {
  return resolvePluginParams(impulseMomentumPlugin.paramSchema, patch) as ImpulseMomentumParams;
}

describe('tb-x1-impulse-momentum (动量定理与缓冲减震) physics engine', () => {
  it('computes exact touchdown speed v1 = -sqrt(2gh) and net impulse Δp', () => {
    const params = makeParams({ massKg: 0.5, dropHeightM: 2.0, impactTimeMs: 20, restitution: 0 });
    const init = impulseMomentumEngine.createInitialState(params);
    const expectedV1 = Math.sqrt(2 * 9.8 * 2.0);
    expect(init.impactSpeedMs).toBeCloseTo(expectedV1, 6);
    expect(init.netImpulseNs).toBeCloseTo(0.5 * expectedV1, 6);
    expect(init.avgImpactForceN).toBeCloseTo((0.5 * expectedV1) / 0.02 + 0.5 * 9.8, 5);
  });

  it('keeps net impulse strictly invariant while 12x longer cushion slashes net impact force by 12x', () => {
    const hard = impulseMomentumEngine.createInitialState(
      makeParams({ massKg: 0.5, dropHeightM: 2.0, impactTimeMs: 15, restitution: 0 })
    );
    const soft = impulseMomentumEngine.createInitialState(
      makeParams({ massKg: 0.5, dropHeightM: 2.0, impactTimeMs: 180, restitution: 0 })
    );
    expect(hard.netImpulseNs).toBeCloseTo(soft.netImpulseNs, 7);
    const mg = 0.5 * 9.8;
    const ratio = (hard.avgImpactForceN - mg) / (soft.avgImpactForceN - mg);
    expect(ratio).toBeCloseTo(180 / 15, 6);
  });

  it('doubles momentum change factor to (1+e) upon elastic rebound and integrates cleanly across contact', () => {
    const params = makeParams({ massKg: 1.0, dropHeightM: 2.0, impactTimeMs: 50, restitution: 0.8 });
    let state = impulseMomentumEngine.createInitialState(params);
    expect(state.netImpulseNs).toBeCloseTo(1.8 * Math.sqrt(2 * 9.8 * 2.0), 6);

    let sawImpact = false;
    let sawRebound = false;
    for (let i = 0; i < 120; i++) {
      state = impulseMomentumEngine.step(state, params, 0.01).nextState;
      if (state.phase === 1) sawImpact = true;
      if (state.phase === 2 && state.vMs > 0) sawRebound = true;
    }
    expect(sawImpact).toBe(true);
    expect(sawRebound).toBe(true);
  });

  it('passes all conservation and impulse-area invariants across boundary parameters', () => {
    const boundary = makeParams({ massKg: 0.05, dropHeightM: 5.0, impactTimeMs: 250, restitution: 0.9 });
    const init = impulseMomentumEngine.createInitialState(boundary);
    const stepped = impulseMomentumEngine.step(init, boundary, 0.5).nextState;
    const reports = impulseMomentumEngine.checkInvariants!(stepped, init, boundary);
    expect(reports.length).toBeGreaterThanOrEqual(3);
    expect(reports.every((r) => r.passed)).toBe(true);
  });
});
