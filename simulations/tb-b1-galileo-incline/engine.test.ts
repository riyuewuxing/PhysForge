import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { galileoInclineEngine, type GalileoInclineParams } from './engine.js';
import { galileoInclinePlugin } from './plugin.js';

function makeParams(patch: Partial<GalileoInclineParams>): GalileoInclineParams {
  return resolvePluginParams(galileoInclinePlugin.paramSchema, patch) as GalileoInclineParams;
}

describe('tb-b1-galileo-incline (伽利略理想斜面与牛顿第一/三定律) physics engine', () => {
  it('returns ball to equal height h0 on right incline when frictionMu = 0', () => {
    const params = makeParams({ mode: 'galileo-incline', rightAngleDeg: 25, frictionMu: 0, releaseHeightM: 2.5 });
    const init = galileoInclineEngine.createInitialState(params);
    let state = init;
    for (let i = 0; i < 200; i++) {
      state = galileoInclineEngine.step(state, params, 0.02).nextState;
      if (state.reachedRightApex) break;
    }
    expect(state.reachedRightApex).toBe(true);
    expect(state.peakRightHeightM).toBeCloseTo(2.5, 2);
    const invs = galileoInclineEngine.checkInvariants!(state, init, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('maintains constant horizontal speed forever when rightAngleDeg = 0 and frictionMu = 0', () => {
    const params = makeParams({ mode: 'galileo-incline', rightAngleDeg: 0, frictionMu: 0, releaseHeightM: 2.5 });
    const init = galileoInclineEngine.createInitialState(params);
    let state = init;
    for (let i = 0; i < 150; i++) {
      state = galileoInclineEngine.step(state, params, 0.02).nextState;
    }
    // v = sqrt(2 * 9.8 * 2.5) = 7.0 m/s
    expect(state.s).toBeGreaterThan(0);
    expect(state.v).toBeCloseTo(7.0, 3);
  });

  it('reduces peak right height below h0 when frictionMu > 0', () => {
    const params = makeParams({ mode: 'galileo-incline', rightAngleDeg: 30, frictionMu: 0.15, releaseHeightM: 2.5 });
    const init = galileoInclineEngine.createInitialState(params);
    let state = init;
    for (let i = 0; i < 200; i++) {
      state = galileoInclineEngine.step(state, params, 0.02).nextState;
      if (state.reachedRightApex) break;
    }
    expect(state.peakRightHeightM).toBeGreaterThan(0.5);
    expect(state.peakRightHeightM).toBeLessThan(2.2);
    const invs = galileoInclineEngine.checkInvariants!(state, init, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('strictly enforces F_AB = -F_BA and momentum conservation regardless of massRatio', () => {
    const params = makeParams({ mode: 'action-reaction', massRatio: 3.5 });
    const init = galileoInclineEngine.createInitialState(params);
    let state = init;
    for (let i = 0; i < 80; i++) {
      state = galileoInclineEngine.step(state, params, 0.02).nextState;
    }
    expect(state.forceAB + state.forceBA).toBeCloseTo(0, 10);
    const invs = galileoInclineEngine.checkInvariants!(state, init, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });
});
