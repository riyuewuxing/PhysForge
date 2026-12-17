import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { centripetalBankingEngine, type CentripetalBankingParams } from './engine.js';
import { centripetalBankingPlugin } from './plugin.js';

function makeParams(patch: Partial<CentripetalBankingParams>): CentripetalBankingParams {
  return resolvePluginParams(centripetalBankingPlugin.paramSchema, patch) as CentripetalBankingParams;
}

describe('tb-b2-centripetal-banking (向心力演示器与生活中的圆周运动) physics engine', () => {
  it('verifies demonstrator quadratic scaling F_n proportional to omega^2', () => {
    const params = makeParams({ mode: 'demonstrator', massKg: 1.0, omegaRatio: 2.0 });
    const state = centripetalBankingEngine.step(centripetalBankingEngine.createInitialState(params), params, 0.5).nextState;
    expect(state.scaleRatio).toBeCloseTo(4.0, 6);
    const invs = centripetalBankingEngine.checkInvariants!(state, state, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('produces zero lateral rail force at ideal banking speed v = sqrt(g R tan(theta))', () => {
    const r = 40;
    const deg = 14;
    const vIdeal = Math.sqrt(9.8 * r * Math.tan((deg * Math.PI) / 180));
    const params = makeParams({ mode: 'train-bank', massKg: 2.0, radiusM: r, bankDeg: deg, speedMps: vIdeal });
    const state = centripetalBankingEngine.createInitialState(params);
    expect(state.railSideForceN).toBeCloseTo(0, 5);
    const invs = centripetalBankingEngine.checkInvariants!(state, state, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('exhibits weightlessness N = 0 at convex bridge liftoff speed and hyperweight on concave bridge', () => {
    const r = 25;
    const vCrit = Math.sqrt(9.8 * r);
    const convexP = makeParams({ mode: 'bridge', bridgeType: 'convex', massKg: 2.0, radiusM: r, speedMps: vCrit });
    const convexS = centripetalBankingEngine.createInitialState(convexP);
    expect(convexS.bridgeNormalN).toBeCloseTo(0, 5);

    const concaveP = makeParams({ mode: 'bridge', bridgeType: 'concave', massKg: 2.0, radiusM: r, speedMps: 15 });
    const concaveS = centripetalBankingEngine.createInitialState(concaveP);
    expect(concaveS.bridgeNormalN).toBeGreaterThan(2.0 * 9.8);
    expect(centripetalBankingEngine.checkInvariants!(concaveS, concaveS, concaveP).every((i) => i.passed)).toBe(true);
  });

  it('handles dt=0 cleanly without NaN or Infinity', () => {
    const params = makeParams({ mode: 'bridge', speedMps: 2 });
    const init = centripetalBankingEngine.createInitialState(params);
    const same = centripetalBankingEngine.step(init, params, 0).nextState;
    expect(same).toBe(init);
    const obs = centripetalBankingEngine.computeObservables(same, params);
    expect(Object.values(obs).every(Number.isFinite)).toBe(true);
  });
});
