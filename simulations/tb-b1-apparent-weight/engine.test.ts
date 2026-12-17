import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { apparentWeightEngine, type ApparentWeightParams } from './engine.js';
import { apparentWeightPlugin } from './plugin.js';

function makeParams(patch: Partial<ApparentWeightParams>): ApparentWeightParams {
  return resolvePluginParams(apparentWeightPlugin.paramSchema, patch) as ApparentWeightParams;
}

describe('tb-b1-apparent-weight (超重和失重) physics engine', () => {
  it('computes hyperweight N = m(g + a) when accelerating upward', () => {
    const params = makeParams({
      mode: 'constant-accel',
      massKg: 60,
      gravityG: 9.8,
      accelA: 2.5,
      v0: 0,
    });
    const init = apparentWeightEngine.createInitialState(params);
    expect(init.normalForceN).toBeCloseTo(60 * (9.8 + 2.5), 6);
    expect(init.weightRegime).toBe(1);
    expect(init.apparentMassKg).toBeGreaterThan(60);
  });

  it('correctly shows hypoweight during upward deceleration (v > 0, a < 0)', () => {
    const params = makeParams({
      mode: 'constant-accel',
      massKg: 60,
      gravityG: 9.8,
      accelA: -3.0,
      v0: 8,
    });
    let state = apparentWeightEngine.createInitialState(params);
    state = apparentWeightEngine.step(state, params, 0.5).nextState;
    expect(state.v).toBeCloseTo(6.5, 6);
    expect(state.normalForceN).toBeCloseTo(60 * 6.8, 6);
    expect(state.weightRegime).toBe(-1);
  });

  it('yields zero normal force and zero water jet speed in free-fall weightlessness', () => {
    const params = makeParams({
      mode: 'free-fall',
      massKg: 60,
      gravityG: 9.8,
      accelA: -9.8,
      v0: 0,
      showBottle: true,
    });
    const init = apparentWeightEngine.createInitialState(params);
    expect(init.normalForceN).toBe(0);
    expect(init.waterJetSpeed).toBe(0);
    expect(init.weightRegime).toBe(-2);
    const invs = apparentWeightEngine.checkInvariants!(init, init, params);
    expect(invs.every((item) => item.passed)).toBe(true);
  });

  it('executes full-trip 3-stage elevator motion and halts cleanly at rest', () => {
    const params = makeParams({
      mode: 'full-trip',
      massKg: 60,
      gravityG: 9.8,
      accelA: 2.0,
      v0: 0,
      stageDurationS: 2.0,
    });
    let state = apparentWeightEngine.createInitialState(params);
    expect(state.weightRegime).toBe(1); // 加速上升超重

    let halted = false;
    for (let i = 0; i < 400; i++) {
      const res = apparentWeightEngine.step(state, params, 0.02);
      state = res.nextState;
      if (i === 120) {
        // t = 2.42 s，处于匀速巡航段
        expect(state.tripStage).toBe(1);
        expect(state.weightRegime).toBe(0);
        expect(state.v).toBeCloseTo(4.0, 5);
      }
      if (i === 240) {
        // t = 4.82 s，处于减速制动段（失重）
        expect(state.tripStage).toBe(2);
        expect(state.weightRegime).toBe(-1);
      }
      if (res.halt) {
        halted = true;
        break;
      }
    }
    expect(halted).toBe(true);
    expect(state.tripStage).toBe(3);
    expect(state.v).toBeCloseTo(0, 6);
    // 总位移 = 0.5*2*4 + 4*2 + 0.5*2*4 = 16 m
    expect(state.y).toBeCloseTo(16.0, 4);
  });
});
