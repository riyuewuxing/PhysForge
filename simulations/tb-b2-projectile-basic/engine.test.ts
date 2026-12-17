import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { projectileBasicEngine, type ProjectileBasicParams } from './engine.js';
import { projectileBasicPlugin } from './plugin.js';

function makeParams(patch: Partial<ProjectileBasicParams>): ProjectileBasicParams {
  return resolvePluginParams(projectileBasicPlugin.paramSchema, patch) as ProjectileBasicParams;
}

describe('tb-b2-projectile-basic (平抛运动规律与双球对比实验) physics engine', () => {
  it('converges A, B, and C at exact landing time t = sqrt(2h/g) and range x = v0*t', () => {
    const params = makeParams({ v0: 10, heightM: 19.6, gravityG: 9.8 });
    const init = projectileBasicEngine.createInitialState(params);
    let state = init;
    let halted = false;
    for (let i = 0; i < 200; i++) {
      const res = projectileBasicEngine.step(state, params, 0.02);
      state = res.nextState;
      if (res.halt) {
        halted = true;
        break;
      }
    }
    expect(halted).toBe(true);
    expect(state.landTimeS).toBeCloseTo(2.0, 5);
    expect(state.xA).toBeCloseTo(20.0, 5);
    expect(state.xC).toBeCloseTo(state.xA, 6);
    expect(state.yB).toBeCloseTo(state.yA, 6);
  });

  it('maintains tan(alpha) = 2*tan(theta) and component independence mid-flight', () => {
    const params = makeParams({ v0: 8, heightM: 25, gravityG: 9.8 });
    const init = projectileBasicEngine.createInitialState(params);
    let state = init;
    for (let i = 0; i < 60; i++) {
      state = projectileBasicEngine.step(state, params, 0.02).nextState;
    }
    const obs = projectileBasicEngine.computeObservables(state, params);
    expect(obs.tanAlpha).toBeCloseTo(2 * obs.tanTheta!, 5);
    const invs = projectileBasicEngine.checkInvariants!(state, init, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('scales horizontal range proportionally to v0 while keeping flight time unchanged', () => {
    const p1 = makeParams({ v0: 6, heightM: 20, gravityG: 9.8 });
    const p2 = makeParams({ v0: 12, heightM: 20, gravityG: 9.8 });
    const o1 = projectileBasicEngine.computeObservables(projectileBasicEngine.createInitialState(p1), p1);
    const o2 = projectileBasicEngine.computeObservables(projectileBasicEngine.createInitialState(p2), p2);
    expect(o1.theoreticalFlightTime).toBeCloseTo(o2.theoreticalFlightTime!, 6);
    expect(o2.theoreticalRange).toBeCloseTo(2 * o1.theoreticalRange!, 6);
  });

  it('handles dt=0 and low-gravity Moon value cleanly without NaN or Infinity', () => {
    const params = makeParams({ v0: 5, heightM: 10, gravityG: 1.6 });
    const init = projectileBasicEngine.createInitialState(params);
    const same = projectileBasicEngine.step(init, params, 0).nextState;
    expect(same).toBe(init);
    const obs = projectileBasicEngine.computeObservables(same, params);
    expect(Object.values(obs).every(Number.isFinite)).toBe(true);
  });
});
