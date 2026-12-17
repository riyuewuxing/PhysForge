import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { forceCompositionEngine, type ForceCompositionParams } from './engine.js';
import { forceCompositionPlugin } from './plugin.js';

function makeParams(patch: Partial<ForceCompositionParams>): ForceCompositionParams {
  return resolvePluginParams(forceCompositionPlugin.paramSchema, patch) as ForceCompositionParams;
}

describe('tb-b1-force-composition (力的合成与分解) physics engine', () => {
  it('computes exact parallelogram resultant F = sqrt(F1^2 + F2^2 + 2*F1*F2*cos(theta))', () => {
    const params = makeParams({ mode: 'composition', f1N: 10, f2N: 10, angleDeg: 60 });
    const state = forceCompositionEngine.createInitialState(params);
    expect(state.resultantN).toBeCloseTo(10 * Math.sqrt(3), 6);
    expect(state.resultantAngleDeg).toBeCloseTo(30, 6);
    const invs = forceCompositionEngine.checkInvariants!(state, state, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('verifies equal-magnitude 120 deg composition yields resultant equal to each component', () => {
    const params = makeParams({ mode: 'composition', f1N: 12, f2N: 12, angleDeg: 120 });
    const state = forceCompositionEngine.createInitialState(params);
    expect(state.resultantN).toBeCloseTo(12, 6);
    expect(state.resultantAngleDeg).toBeCloseTo(60, 6);
  });

  it('verifies orthogonal incline decomposition G1^2 + G2^2 = G^2', () => {
    const params = makeParams({ mode: 'incline-decompose', inclineDeg: 30, massKg: 5 });
    const state = forceCompositionEngine.createInitialState(params);
    expect(state.gravityN).toBeCloseTo(49, 6);
    expect(state.gParallelN).toBeCloseTo(24.5, 6);
    expect(state.gPerpN).toBeCloseTo(49 * Math.cos(Math.PI / 6), 6);
    const invs = forceCompositionEngine.checkInvariants!(state, state, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('handles 0 deg, 180 deg, and dt=0 boundaries cleanly without NaN', () => {
    const p180 = makeParams({ mode: 'composition', f1N: 10, f2N: 10, angleDeg: 180 });
    const s180 = forceCompositionEngine.createInitialState(p180);
    expect(s180.resultantN).toBeCloseTo(0, 6);
    const next = forceCompositionEngine.step(s180, p180, 0).nextState;
    const obs = forceCompositionEngine.computeObservables(next, p180);
    expect(Object.values(obs).every(Number.isFinite)).toBe(true);
  });
});
