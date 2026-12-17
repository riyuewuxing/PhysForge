import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { energyConservationEngine, type EnergyConservationParams } from './engine.js';
import { energyConservationPlugin } from './plugin.js';

function makeParams(patch: Partial<EnergyConservationParams>): EnergyConservationParams {
  return resolvePluginParams(energyConservationPlugin.paramSchema, patch) as EnergyConservationParams;
}

describe('tb-b2-energy-conservation (动能定理与验证机械能守恒定律) physics engine', () => {
  it('conserves mechanical energy Ek + Ep == mgh0 strictly on frictionless roller track', () => {
    const params = makeParams({ mode: 'roller-track', releaseHeightM: 3.6, massKg: 2.0, frictionMu: 0 });
    const init = energyConservationEngine.createInitialState(params);
    let state = init;
    for (let i = 0; i < 200; i++) {
      state = energyConservationEngine.step(state, params, 0.02).nextState;
    }
    expect(state.heatQ).toBeCloseTo(0, 6);
    expect(state.ek + state.ep).toBeCloseTo(init.initialEnergyJ, 3);
    const invs = energyConservationEngine.checkInvariants!(state, init, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('balances mechanical energy loss with friction heat Q on rough track', () => {
    const params = makeParams({ mode: 'roller-track', releaseHeightM: 3.6, massKg: 2.0, frictionMu: 0.08 });
    const init = energyConservationEngine.createInitialState(params);
    let state = init;
    for (let i = 0; i < 200; i++) {
      state = energyConservationEngine.step(state, params, 0.02).nextState;
    }
    expect(state.heatQ).toBeGreaterThan(5.0);
    expect(state.ek + state.ep + state.heatQ).toBeCloseTo(init.initialEnergyJ, 2);
    const invs = energyConservationEngine.checkInvariants!(state, init, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('verifies Delta_Ep == Delta_Ek in ideal drop-verify and Delta_Ep > Delta_Ek under air drag', () => {
    const idealP = makeParams({ mode: 'drop-verify', releaseHeightM: 4.0, massKg: 1.5, airDrag: 0 });
    const idealInit = energyConservationEngine.createInitialState(idealP);
    let idealS = idealInit;
    for (let i = 0; i < 100; i++) {
      const res = energyConservationEngine.step(idealS, idealP, 0.02);
      idealS = res.nextState;
      if (res.halt) break;
    }
    expect(idealS.landed).toBe(true);
    expect(idealS.ek).toBeCloseTo(idealInit.initialEnergyJ, 2);

    const dragP = makeParams({ mode: 'drop-verify', releaseHeightM: 4.0, massKg: 1.5, airDrag: 0.06 });
    const dragInit = energyConservationEngine.createInitialState(dragP);
    let dragS = dragInit;
    for (let i = 0; i < 100; i++) {
      const res = energyConservationEngine.step(dragS, dragP, 0.02);
      dragS = res.nextState;
      if (res.halt) break;
    }
    expect(dragS.landed).toBe(true);
    expect(dragS.ek).toBeLessThan(dragInit.initialEnergyJ - 1.0);
    expect(dragS.ek + dragS.heatQ).toBeCloseTo(dragInit.initialEnergyJ, 2);
  });

  it('handles dt=0 cleanly without NaN or Infinity', () => {
    const params = makeParams({ mode: 'roller-track', releaseHeightM: 1.0, massKg: 0.5 });
    const init = energyConservationEngine.createInitialState(params);
    const same = energyConservationEngine.step(init, params, 0).nextState;
    expect(same).toBe(init);
    const obs = energyConservationEngine.computeObservables(same, params);
    expect(Object.values(obs).every(Number.isFinite)).toBe(true);
  });
});
