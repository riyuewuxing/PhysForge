import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { oilFilmMolecularEngine, type OilFilmMolecularParams } from './engine.js';
import { oilFilmMolecularPlugin } from './plugin.js';

function makeParams(patch: Partial<OilFilmMolecularParams>): OilFilmMolecularParams {
  return resolvePluginParams(oilFilmMolecularPlugin.paramSchema, patch) as OilFilmMolecularParams;
}

describe('tb-x3-oil-film-molecular-force (油膜法与分子力) physics engine', () => {
  it('computes molecular diameter ~1e-10 m from pure oleic acid volume and spread area', () => {
    const params = makeParams({
      mode: 'oil-film',
      concentrationPct: 0.10,
      dropsPerMl: 100,
      gridCount: 125,
    });
    const state = oilFilmMolecularEngine.createInitialState(params);
    // V_drop = 1e-8 m^3, V_pure = 1e-11 m^3, S = 1.25e-2 m^2 -> d = 8e-10 m = 0.8 nm
    expect(state.diameterM).toBeCloseTo(8e-10, 15);
    expect(state.diameterNm).toBeCloseTo(0.8, 6);
  });

  it('shows inflated apparent diameter when oil film fails to spread completely', () => {
    const full = oilFilmMolecularEngine.createInitialState(makeParams({ gridCount: 120 }));
    const shrunk = oilFilmMolecularEngine.createInitialState(makeParams({ gridCount: 60 }));
    expect(shrunk.diameterM / full.diameterM).toBeCloseTo(2.0, 7);
  });

  it('exhibits zero net force and minimum (negative) potential energy at equilibrium r = r0', () => {
    const eq = oilFilmMolecularEngine.createInitialState(makeParams({ mode: 'molecular-force', moleculeRatioR: 1.0 }));
    const closer = oilFilmMolecularEngine.createInitialState(makeParams({ mode: 'molecular-force', moleculeRatioR: 0.9 }));
    const farther = oilFilmMolecularEngine.createInitialState(makeParams({ mode: 'molecular-force', moleculeRatioR: 1.3 }));

    expect(Math.abs(eq.netForce)).toBeLessThan(1e-9);
    expect(eq.potentialEnergyNorm).toBeCloseTo(-1.0, 7);
    expect(closer.netForce).toBeGreaterThan(0); // 斥力主导
    expect(farther.netForce).toBeLessThan(0);  // 引力主导
    expect(eq.potentialEnergyNorm).toBeLessThan(closer.potentialEnergyNorm);
    expect(eq.potentialEnergyNorm).toBeLessThan(farther.potentialEnergyNorm);
  });

  it('passes all oil-film diameter, equilibrium extremum and force-sum invariants', () => {
    const params = makeParams({ mode: 'molecular-force', moleculeRatioR: 1.11 });
    const init = oilFilmMolecularEngine.createInitialState(params);
    const reports = oilFilmMolecularEngine.checkInvariants!(init, init, params);
    expect(reports.length).toBeGreaterThanOrEqual(3);
    expect(reports.every((r) => r.passed)).toBe(true);
  });
});
