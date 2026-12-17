import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { potentialWorkEngine, type PotentialWorkParams } from './engine.js';
import { potentialWorkPlugin } from './plugin.js';

function makeParams(patch: Partial<PotentialWorkParams>): PotentialWorkParams {
  return resolvePluginParams(potentialWorkPlugin.paramSchema, patch) as PotentialWorkParams;
}

describe('tb-b3-potential-work physics engine', () => {
  it('verifies path independence W_path === q*U_AB for heavily curved path', () => {
    const straight = potentialWorkEngine.createInitialState(
      makeParams({ mode: 'uniform-field', fieldStrength: 500, testChargeMicroC: 4, endX: 1.4, endY: 0.4, pathDetourM: 0 })
    );
    const curved = potentialWorkEngine.createInitialState(
      makeParams({ mode: 'uniform-field', fieldStrength: 500, testChargeMicroC: 4, endX: 1.4, endY: 0.4, pathDetourM: 1.1 })
    );
    expect(curved.pathLengthM).toBeGreaterThan(straight.pathLengthM + 0.2);
    expect(curved.workPathMj).toBeCloseTo(straight.workExactMj, 2);
    expect(curved.workExactMj).toBeCloseTo(6.0, 4);
  });

  it('gives zero work along an equipotential line even with detour', () => {
    const s = potentialWorkEngine.createInitialState(
      makeParams({ mode: 'uniform-field', fieldStrength: 600, testChargeMicroC: 3, endX: -1.6, endY: 1.0, pathDetourM: 0.9 })
    );
    expect(s.uAB).toBeCloseTo(0, 6);
    expect(s.workPathMj).toBeCloseTo(0, 3);
  });

  it('increases potential energy when negative charge moves down electric field', () => {
    const params = makeParams({
      mode: 'uniform-field',
      fieldStrength: 500,
      testChargeMicroC: -4,
      endX: 1.2,
      endY: 0,
      pathDetourM: 0,
    });
    const init = potentialWorkEngine.createInitialState(params);
    const moved = potentialWorkEngine.step(init, params, 2.0).nextState;
    expect(moved.phiCurrent).toBeLessThan(init.phiA);
    expect(moved.epCurrentMj).toBeGreaterThan(init.epAMj);
    expect(moved.workExactMj).toBeLessThan(0);
  });

  it('satisfies conservative path invariant in point-charge field', () => {
    const params = makeParams({
      mode: 'point-charge',
      fieldStrength: 800,
      testChargeMicroC: 3,
      endX: 1.0,
      endY: 0.8,
      pathDetourM: 0.7,
    });
    const init = potentialWorkEngine.createInitialState(params);
    const invs = potentialWorkEngine.checkInvariants!(init, init, params);
    expect(invs.every((x) => x.passed)).toBe(true);
  });
});
