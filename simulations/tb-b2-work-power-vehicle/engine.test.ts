import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { workPowerVehicleEngine, type WorkPowerVehicleParams } from './engine.js';
import { workPowerVehiclePlugin } from './plugin.js';

function makeParams(patch: Partial<WorkPowerVehicleParams>): WorkPowerVehicleParams {
  return resolvePluginParams(workPowerVehiclePlugin.paramSchema, patch) as WorkPowerVehicleParams;
}

describe('tb-b2-work-power-vehicle (功、功率与机车两种启动方式) physics engine', () => {
  it('captures exact phase-1 transition time t1 = v1 / a0 in const-accel launch', () => {
    // P = 80 kW, m = 2000 kg, f = 2000 N, a0 = 1.0 m/s^2 => F = 4000 N => v1 = 20 m/s => t1 = 20 s
    const params = makeParams({ mode: 'const-accel', ratedPowerKw: 80, massKg: 2000, dragForceN: 2000, initAccel: 1.0 });
    const init = workPowerVehicleEngine.createInitialState(params);
    let state = init;
    let transitionTime: number | null = null;
    for (let i = 0; i < 1500; i++) {
      const res = workPowerVehicleEngine.step(state, params, 0.02);
      state = res.nextState;
      if (res.events.length > 0 && transitionTime === null) {
        transitionTime = res.events[0]!.time;
      }
    }
    expect(transitionTime).not.toBeNull();
    expect(transitionTime!).toBeCloseTo(20.0, 4);
    expect(state.phase).toBe(2);
    expect(state.v).toBeGreaterThan(20.0);
    expect(state.v).toBeLessThanOrEqual(40.0 + 1e-4);
    const invs = workPowerVehicleEngine.checkInvariants!(state, init, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('approaches asymptotic max speed vm = P_rated / f in const-power launch', () => {
    const params = makeParams({ mode: 'const-power', ratedPowerKw: 80, massKg: 2000, dragForceN: 2000 });
    const init = workPowerVehicleEngine.createInitialState(params);
    let state = init;
    for (let i = 0; i < 6000; i++) {
      state = workPowerVehicleEngine.step(state, params, 0.05).nextState;
    }
    expect(state.v).toBeCloseTo(40.0, 1);
    expect(state.a).toBeLessThan(0.05);
    const invs = workPowerVehicleEngine.checkInvariants!(state, init, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('obeys work-energy theorem 0.5*m*v^2 = W_traction - W_drag across full run', () => {
    const params = makeParams({ mode: 'const-power', ratedPowerKw: 120, massKg: 1800, dragForceN: 3000 });
    const init = workPowerVehicleEngine.createInitialState(params);
    let state = init;
    for (let i = 0; i < 400; i++) {
      state = workPowerVehicleEngine.step(state, params, 0.02).nextState;
    }
    const ek = 0.5 * 1800 * state.v * state.v;
    expect(ek).toBeCloseTo(state.tractionWorkJ - state.dragWorkJ, 0);
  });

  it('handles dt=0 cleanly without NaN or Infinity', () => {
    const params = makeParams({ mode: 'const-accel' });
    const init = workPowerVehicleEngine.createInitialState(params);
    const same = workPowerVehicleEngine.step(init, params, 0).nextState;
    expect(same).toBe(init);
    const obs = workPowerVehicleEngine.computeObservables(same, params);
    expect(Object.values(obs).every(Number.isFinite)).toBe(true);
  });
});
