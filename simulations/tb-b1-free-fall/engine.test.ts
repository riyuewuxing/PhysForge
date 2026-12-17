import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { freeFallEngine, type FreeFallParams } from './engine.js';
import { freeFallPlugin } from './plugin.js';

function makeParams(patch: Partial<FreeFallParams>): FreeFallParams {
  return resolvePluginParams(freeFallPlugin.paramSchema, patch) as FreeFallParams;
}

describe('tb-b1-free-fall (自由落体、牛顿管与竖直上抛) physics engine', () => {
  it('synchronizes iron ball and feather identically in vacuum newton-tube and hits exact landing time', () => {
    const params = makeParams({ mode: 'newton-tube', vacuumMode: true, dropHeightM: 19.6, gravityG: 9.8 });
    let state = freeFallEngine.createInitialState(params);
    let landTime = 0;
    for (let i = 0; i < 200; i++) {
      const res = freeFallEngine.step(state, params, 0.02);
      state = res.nextState;
      if (res.halt) {
        landTime = state.ballLandTime;
        break;
      }
    }
    // sqrt(2 * 19.6 / 9.8) = 2.0 s
    expect(landTime).toBeCloseTo(2.0, 5);
    expect(state.featherLandTime).toBeCloseTo(2.0, 5);
    expect(state.ballLanded && state.featherLanded).toBe(true);
    const invs = freeFallEngine.checkInvariants!(state, state, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('causes feather to lag significantly behind iron ball when air resistance is enabled', () => {
    const params = makeParams({ mode: 'newton-tube', vacuumMode: false, dropHeightM: 20, gravityG: 9.8 });
    let state = freeFallEngine.createInitialState(params);
    for (let i = 0; i < 90; i++) {
      state = freeFallEngine.step(state, params, 0.02).nextState;
    }
    // At t = 1.8 s, ball has fallen ~15.8 m while feather lags far above
    expect(state.yFeather - state.yBall).toBeGreaterThan(5.0);
    const invs = freeFallEngine.checkInvariants!(state, state, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('verifies vertical-throw symmetry H = v0^2 / (2g) and equal ascent/descent times', () => {
    const params = makeParams({ mode: 'vertical-throw', vacuumMode: true, v0: 19.6, gravityG: 9.8 });
    let state = freeFallEngine.createInitialState(params);
    for (let i = 0; i < 300; i++) {
      const res = freeFallEngine.step(state, params, 0.02);
      state = res.nextState;
      if (res.halt) break;
    }
    expect(state.apexTime).toBeCloseTo(2.0, 4);
    expect(state.maxHeightReached).toBeCloseTo(19.6, 4);
    expect(state.ballLandTime).toBeCloseTo(4.0, 4);
    const invs = freeFallEngine.checkInvariants!(state, state, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('handles zero initial throw speed and dt=0 without NaN or Infinity', () => {
    const params = makeParams({ mode: 'vertical-throw', vacuumMode: true, v0: 0, gravityG: 1.6 });
    const init = freeFallEngine.createInitialState(params);
    const next = freeFallEngine.step(init, params, 0).nextState;
    const obs = freeFallEngine.computeObservables(next, params);
    expect(Object.values(obs).every(Number.isFinite)).toBe(true);
  });
});
