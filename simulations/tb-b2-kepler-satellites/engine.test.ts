import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { keplerSatellitesEngine, type KeplerSatellitesParams } from './engine.js';
import { keplerSatellitesPlugin } from './plugin.js';

function makeParams(patch: Partial<KeplerSatellitesParams>): KeplerSatellitesParams {
  return resolvePluginParams(keplerSatellitesPlugin.paramSchema, patch) as KeplerSatellitesParams;
}

describe('tb-b2-kepler-satellites (开普勒三定律与多卫星轨道对比) physics engine', () => {
  it('verifies Kepler 2nd Law equal-time swept areas S1 == S2 and angular momentum conservation', () => {
    const params = makeParams({ mode: 'kepler-area', eccentricity: 0.55, semiMajorA: 2.0 });
    const init = keplerSatellitesEngine.createInitialState(params);
    expect(init.sectorPeri.area).toBeCloseTo(init.sectorApo.area, 3);

    let state = init;
    for (let i = 0; i < 150; i++) {
      state = keplerSatellitesEngine.step(state, params, 0.05).nextState;
    }
    const invs = keplerSatellitesEngine.checkInvariants!(state, init, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('verifies Kepler 3rd Law period scaling T proportional to a^(3/2)', () => {
    const s1 = keplerSatellitesEngine.createInitialState(makeParams({ semiMajorA: 1.5, eccentricity: 0.3 }));
    const s2 = keplerSatellitesEngine.createInitialState(makeParams({ semiMajorA: 3.0, eccentricity: 0.3 }));
    const ratioT = s2.periodSim / s1.periodSim;
    expect(ratioT).toBeCloseTo(Math.pow(2, 1.5), 6);
  });

  it('confirms lower orbital speed and longer period at higher orbit radius in multi-satellite mode', () => {
    const lowP = makeParams({ mode: 'multi-satellite', customOrbitR: 1.1 });
    const highP = makeParams({ mode: 'multi-satellite', customOrbitR: 4.4 });
    const lowObs = keplerSatellitesEngine.computeObservables(keplerSatellitesEngine.createInitialState(lowP), lowP);
    const highObs = keplerSatellitesEngine.computeObservables(keplerSatellitesEngine.createInitialState(highP), highP);

    // r_high = 4 * r_low => v_high = 0.5 * v_low, T_high = 8 * T_low
    expect(highObs.vCustomKms).toBeCloseTo(0.5 * lowObs.vCustomKms!, 5);
    expect(highObs.periodCustomHours).toBeCloseTo(8 * lowObs.periodCustomHours!, 5);
  });

  it('handles dt=0 and circular e=0 boundary without NaN or Infinity', () => {
    const params = makeParams({ mode: 'kepler-area', eccentricity: 0, semiMajorA: 2.0 });
    const init = keplerSatellitesEngine.createInitialState(params);
    const same = keplerSatellitesEngine.step(init, params, 0).nextState;
    expect(same).toBe(init);
    const obs = keplerSatellitesEngine.computeObservables(same, params);
    expect(Object.values(obs).every(Number.isFinite)).toBe(true);
  });
});
