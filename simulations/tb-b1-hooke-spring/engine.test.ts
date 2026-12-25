import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { computeEffectiveK, hookeSpringEngine, type HookeSpringParams } from './engine.js';
import { hookeSpringPlugin } from './plugin.js';

function makeParams(patch: Partial<HookeSpringParams>): HookeSpringParams {
  return resolvePluginParams(hookeSpringPlugin.paramSchema, patch) as HookeSpringParams;
}

describe('tb-b1-hooke-spring (弹力、胡克定律与弹簧串并联) physics engine', () => {
  it('computes effective stiffness for single, series, and parallel spring topologies', () => {
    expect(computeEffectiveK(makeParams({ config: 'single', k1: 40, k2: 60 }))).toBeCloseTo(40, 6);
    expect(computeEffectiveK(makeParams({ config: 'series', k1: 30, k2: 60 }))).toBeCloseTo(20, 6);
    expect(computeEffectiveK(makeParams({ config: 'parallel', k1: 30, k2: 60 }))).toBeCloseTo(90, 6);
  });

  it('settles to analytical Hooke equilibrium Delta_x = mg / k_eff under damping', () => {
    const params = makeParams({ config: 'series', k1: 40, k2: 40, hookCount: 2, damping: true });
    let state = hookeSpringEngine.createInitialState(params);
    for (let i = 0; i < 400; i++) {
      state = hookeSpringEngine.step(state, params, 0.02).nextState;
    }
    // m = 1.0 kg, mg = 9.8 N, k_eff = 20 N/m => x_eq = 0.49 m
    expect(state.kEff).toBeCloseTo(20, 6);
    expect(state.x).toBeCloseTo(0.49, 2);
    expect(state.springForceN).toBeCloseTo(9.8, 1);
    const invs = hookeSpringEngine.checkInvariants!(state, hookeSpringEngine.createInitialState(params), params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('conserves mechanical energy strictly when damping is disabled', () => {
    const params = makeParams({ config: 'single', k1: 50, hookCount: 3, damping: false });
    const init = hookeSpringEngine.createInitialState(params);
    let state = init;
    for (let i = 0; i < 200; i++) {
      state = hookeSpringEngine.step(state, params, 0.02).nextState;
    }
    const invs = hookeSpringEngine.checkInvariants!(state, init, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('handles zero hookCount and dt=0 cleanly without NaN or Infinity', () => {
    const params = makeParams({ config: 'parallel', k1: 40, k2: 40, hookCount: 0, damping: true });
    const init = hookeSpringEngine.createInitialState(params);
    const next = hookeSpringEngine.step(init, params, 0).nextState;
    expect(next.eqExtensionM).toBe(0);
    const obs = hookeSpringEngine.computeObservables(next, params);
    expect(Object.values(obs).every(Number.isFinite)).toBe(true);
  });

  it('raises the declared teaching-range warning without changing the physical load', () => {
    const inRange = hookeSpringEngine.createInitialState(makeParams({ hookCount: 4 }));
    const overRange = hookeSpringEngine.createInitialState(makeParams({ hookCount: 5 }));
    expect(inRange.loadForceN).toBeCloseTo(19.6, 8);
    expect(inRange.isOverRange).toBe(false);
    expect(overRange.loadForceN).toBeCloseTo(24.5, 8);
    expect(overRange.isOverRange).toBe(true);
    expect(hookeSpringEngine.computeObservables(overRange, makeParams({ hookCount: 5 })).isOverRange).toBe(1);
  });

  it('supports exact 40 N/m × 0.05 m = 2 N calibration load without changing hook mass', () => {
    const cal = makeParams({ config: 'single', k1: 40, hookCount: 0, calibrationForceN: 2, damping: true });
    let state = hookeSpringEngine.createInitialState(cal);
    expect(state.loadForceN).toBeCloseTo(2, 10);
    expect(state.eqExtensionM).toBeCloseTo(0.05, 10);
    expect(state.isOverRange).toBe(false);
    for (let i = 0; i < 400; i++) state = hookeSpringEngine.step(state, cal, 0.02).nextState;
    expect(state.x).toBeCloseTo(0.05, 3);
    expect(state.springForceN).toBeCloseTo(2, 2);

    // Over-range calibration check
    const calOver = makeParams({ config: 'single', k1: 40, hookCount: 0, calibrationForceN: 22, damping: true });
    expect(hookeSpringEngine.createInitialState(calOver).isOverRange).toBe(true);
  });
});
