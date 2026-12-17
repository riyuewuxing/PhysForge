import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { circularTransmissionEngine, type CircularTransmissionParams } from './engine.js';
import { circularTransmissionPlugin } from './plugin.js';

function makeParams(patch: Partial<CircularTransmissionParams>): CircularTransmissionParams {
  return resolvePluginParams(circularTransmissionPlugin.paramSchema, patch) as CircularTransmissionParams;
}

describe('tb-b2-circular-transmission (圆周运动与三大传动装置) physics engine', () => {
  it('enforces equal edge linear speed vA = vB and inverse omega ratio in belt mode', () => {
    const params = makeParams({ mode: 'belt', radiusA: 1.2, radiusB: 0.6, omegaA: 2.0 });
    let state = circularTransmissionEngine.createInitialState(params);
    state = circularTransmissionEngine.step(state, params, 0.5).nextState;
    expect(state.vA).toBeCloseTo(2.4, 6);
    expect(state.vB).toBeCloseTo(2.4, 6);
    expect(state.omegaB).toBeCloseTo(4.0, 6);
    expect(state.anB).toBeCloseTo(2 * state.anA, 6);
    const invs = circularTransmissionEngine.checkInvariants!(state, state, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('reverses rotation direction omegaB < 0 while preserving |vA| = |vB| in gear mode', () => {
    const params = makeParams({ mode: 'gear', radiusA: 1.2, radiusB: 0.8, omegaA: 2.0 });
    let state = circularTransmissionEngine.createInitialState(params);
    state = circularTransmissionEngine.step(state, params, 0.5).nextState;
    expect(state.omegaB).toBeCloseTo(-3.0, 6);
    expect(state.thetaA * state.thetaB).toBeLessThan(0);
    expect(state.vA).toBeCloseTo(state.vB, 6);
    const invs = circularTransmissionEngine.checkInvariants!(state, state, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('enforces equal angular velocity omegaA = omegaB and proportional v, a_n in coaxial mode', () => {
    const params = makeParams({ mode: 'coaxial', radiusA: 1.4, radiusB: 0.7, omegaA: 3.0 });
    let state = circularTransmissionEngine.createInitialState(params);
    state = circularTransmissionEngine.step(state, params, 0.5).nextState;
    expect(state.omegaB).toBeCloseTo(3.0, 6);
    expect(state.vA).toBeCloseTo(2 * state.vB, 6);
    expect(state.anA).toBeCloseTo(2 * state.anB, 6);
    const invs = circularTransmissionEngine.checkInvariants!(state, state, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('handles dt=0 cleanly without NaN or Infinity', () => {
    const params = makeParams({ mode: 'belt', radiusA: 0.4, radiusB: 1.8, omegaA: 0.5 });
    const init = circularTransmissionEngine.createInitialState(params);
    const same = circularTransmissionEngine.step(init, params, 0).nextState;
    expect(same).toBe(init);
    const obs = circularTransmissionEngine.computeObservables(same, params);
    expect(Object.values(obs).every(Number.isFinite)).toBe(true);
  });
});
