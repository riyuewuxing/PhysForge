import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { kinematicsGraphsEngine, type KinematicsGraphsParams } from './engine.js';
import { kinematicsGraphsPlugin } from './plugin.js';

function makeParams(patch: Partial<KinematicsGraphsParams>): KinematicsGraphsParams {
  return resolvePluginParams(kinematicsGraphsPlugin.paramSchema, patch) as KinematicsGraphsParams;
}

describe('tb-b1-kinematics-graphs (直线运动图像与打点纸带入门) physics engine', () => {
  it('matches analytical uniform acceleration displacement x = v0*t + 0.5*a*t^2 and Delta_x = a*T^2', () => {
    const params = makeParams({ v0: 0, accelA: 2.0, tickIntervalS: 0.1, brakeStop: false });
    let state = kinematicsGraphsEngine.createInitialState(params);
    for (let i = 0; i < 100; i++) {
      state = kinematicsGraphsEngine.step(state, params, 0.02).nextState;
    }
    // t = 2.0 s => v = 4.0 m/s, x = 4.0 m
    expect(state.t).toBeCloseTo(2.0, 6);
    expect(state.v).toBeCloseTo(4.0, 5);
    expect(state.x).toBeCloseTo(4.0, 5);

    const obs = kinematicsGraphsEngine.computeObservables(state, params);
    expect(obs.deltaDeltaX).toBeCloseTo(2.0 * 0.1 * 0.1, 6);

    const invs = kinematicsGraphsEngine.checkInvariants!(state, state, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('locks velocity at zero upon brakeStop event without reversing direction', () => {
    const params = makeParams({ v0: 8.0, accelA: -2.0, tickIntervalS: 0.1, brakeStop: true });
    let state = kinematicsGraphsEngine.createInitialState(params);
    let stopEventTime: number | null = null;
    for (let i = 0; i < 300; i++) {
      const res = kinematicsGraphsEngine.step(state, params, 0.02);
      state = res.nextState;
      if (res.events.length > 0 && stopEventTime === null) {
        stopEventTime = res.events[0]!.time;
      }
    }
    expect(stopEventTime).not.toBeNull();
    expect(stopEventTime!).toBeCloseTo(4.0, 5);
    expect(state.stopped).toBe(true);
    expect(state.v).toBe(0);
    expect(state.x).toBeCloseTo(16.0, 5);
    expect(state.totalDistance).toBeCloseTo(16.0, 5);
  });

  it('distinguishes displacement x from totalDistance s on turnaround when brakeStop is false', () => {
    const params = makeParams({ v0: 6.0, accelA: -2.0, tickIntervalS: 0.1, brakeStop: false });
    let state = kinematicsGraphsEngine.createInitialState(params);
    for (let i = 0; i < 300; i++) {
      state = kinematicsGraphsEngine.step(state, params, 0.02).nextState;
    }
    // t = 6.0 s => 返回原点 x = 0, 但总路程 s = 9 + 9 = 18 m
    expect(state.x).toBeCloseTo(0, 4);
    expect(state.v).toBeCloseTo(-6.0, 5);
    expect(state.totalDistance).toBeCloseTo(18.0, 4);
  });

  it('handles dt <= 0 and zero accel edge cases without NaN/Infinity', () => {
    const params = makeParams({ v0: 0, accelA: 0, tickIntervalS: 0.05, brakeStop: true });
    const init = kinematicsGraphsEngine.createInitialState(params);
    const same = kinematicsGraphsEngine.step(init, params, 0).nextState;
    expect(same).toBe(init);
    const obs = kinematicsGraphsEngine.computeObservables(same, params);
    expect(Object.values(obs).every(Number.isFinite)).toBe(true);
  });
});
