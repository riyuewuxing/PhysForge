import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { frictionTransitionEngine, type FrictionTransitionParams } from './engine.js';
import { frictionTransitionPlugin } from './plugin.js';

function makeParams(patch: Partial<FrictionTransitionParams>): FrictionTransitionParams {
  return resolvePluginParams(frictionTransitionPlugin.paramSchema, patch) as FrictionTransitionParams;
}

describe('tb-b1-friction-transition (静摩擦力与滑动摩擦力突变实验) physics engine', () => {
  it('maintains static friction f = F_pull and zero velocity below f_max', () => {
    const params = makeParams({ driveMode: 'manual', pullForceN: 10, massKg: 3, muStatic: 0.5, muKinetic: 0.35 });
    let state = frictionTransitionEngine.createInitialState(params);
    for (let i = 0; i < 50; i++) {
      state = frictionTransitionEngine.step(state, params, 0.02).nextState;
    }
    expect(state.isSliding).toBe(false);
    expect(state.v).toBe(0);
    expect(state.frictionN).toBeCloseTo(10, 6);
    const invs = frictionTransitionEngine.checkInvariants!(state, state, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('captures exact breakaway peak f_max and sudden drop to kinetic friction f_k in ramp mode', () => {
    const params = makeParams({ driveMode: 'ramp', rampRateNS: 3.0, massKg: 3.0, muStatic: 0.5, muKinetic: 0.35 });
    let state = frictionTransitionEngine.createInitialState(params);
    let breakawayTime: number | null = null;
    for (let i = 0; i < 300; i++) {
      const res = frictionTransitionEngine.step(state, params, 0.02);
      state = res.nextState;
      if (res.events.length > 0 && breakawayTime === null) {
        breakawayTime = res.events[0]!.time;
      }
    }
    // f_max = 0.5 * 3 * 9.8 = 14.7 N => t_break = 14.7 / 3.0 = 4.9 s
    expect(breakawayTime).not.toBeNull();
    expect(breakawayTime!).toBeCloseTo(4.9, 5);
    expect(state.isSliding).toBe(true);
    expect(state.frictionN).toBeCloseTo(0.35 * 3 * 9.8, 5);
    const invs = frictionTransitionEngine.checkInvariants!(state, state, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('clamps kinetic friction mu_k <= mu_s when inconsistent parameter overrides are passed', () => {
    const params = makeParams({ driveMode: 'manual', pullForceN: 25, massKg: 2, muStatic: 0.3, muKinetic: 0.6 });
    const state = frictionTransitionEngine.createInitialState(params);
    expect(state.kineticN).toBeLessThanOrEqual(state.maxStaticN + 1e-6);
    expect(state.isSliding).toBe(true);
  });

  it('handles dt=0 and zero pull force cleanly without NaN or Infinity', () => {
    const params = makeParams({ driveMode: 'manual', pullForceN: 0, massKg: 3 });
    const init = frictionTransitionEngine.createInitialState(params);
    const next = frictionTransitionEngine.step(init, params, 0).nextState;
    expect(next).toBe(init);
    const obs = frictionTransitionEngine.computeObservables(next, params);
    expect(Object.values(obs).every(Number.isFinite)).toBe(true);
  });

  it('preserves full f-F_pull curve history and accelerates continuously without artificial end-stop clamping', () => {
    const params = makeParams({ apparatusMode: 'pull-block', driveMode: 'ramp', rampRateNS: 3.0, massKg: 3.0, muStatic: 0.5, muKinetic: 0.35 });
    let state = frictionTransitionEngine.createInitialState(params);
    // 推进至 t = 13 s（远超突破时刻 4.9 s，检验曲线不丢前半段且木块无假挡板硬停、持续真实加速）
    for (let i = 0; i < 650; i++) {
      state = frictionTransitionEngine.step(state, params, 0.02).nextState;
    }
    expect(state.samples[0]!.fPull).toBeCloseTo(0, 6);
    expect(state.samples.some((s) => Math.abs(s.fFric - state.maxStaticN) < 0.2)).toBe(true);
    expect(state.isSliding).toBe(true);
    expect(state.x).toBeGreaterThan(20);
    expect(state.v).toBeGreaterThan(10);
    expect(state.a).toBeGreaterThan(5);
    expect(frictionTransitionEngine.checkInvariants!(state, state, params).every((inv) => inv.passed)).toBe(true);
  });

  it('supports textbook improved pull-board apparatus with steady kinetic friction reading', () => {
    const params = makeParams({ apparatusMode: 'pull-board', driveMode: 'ramp', rampRateNS: 3.0, massKg: 3.0, muStatic: 0.5, muKinetic: 0.35 });
    let state = frictionTransitionEngine.createInitialState(params);
    for (let i = 0; i < 280; i++) {
      state = frictionTransitionEngine.step(state, params, 0.02).nextState;
    }
    expect(state.isSliding).toBe(true);
    expect(state.x).toBeGreaterThan(0);
    expect(state.frictionN).toBeCloseTo(0.35 * 3.0 * 9.8, 5);
    expect(frictionTransitionEngine.checkInvariants!(state, state, params).every((inv) => inv.passed)).toBe(true);
  });
});
