import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import {
  bindingEnergyPerNucleonMev,
  FE56_REF_BINDING_MEV,
  nuclearFissionFusionEngine,
  type NuclearFissionFusionParams,
} from './engine.js';
import { nuclearFissionFusionPlugin } from './plugin.js';

function makeParams(patch: Partial<NuclearFissionFusionParams>): NuclearFissionFusionParams {
  return resolvePluginParams(nuclearFissionFusionPlugin.paramSchema, patch) as NuclearFissionFusionParams;
}

describe('tb-x3-nuclear-fission-fusion (比结合能与裂/聚变) physics engine', () => {
  it('places 56Fe near ~8.8 MeV peak above both 4He and 235U', () => {
    const he4 = bindingEnergyPerNucleonMev(4);
    const fe56 = bindingEnergyPerNucleonMev(56);
    const u235 = bindingEnergyPerNucleonMev(235);
    expect(he4).toBeCloseTo(7.074, 2);
    expect(fe56).toBeGreaterThan(8.6);
    expect(fe56).toBeLessThan(9.0);
    expect(fe56).toBeGreaterThan(he4);
    expect(fe56).toBeGreaterThan(u235);
  });

  it('conserves nucleon and charge numbers in U-235 fission and computes ~200 MeV energy release', () => {
    const state = nuclearFissionFusionEngine.createInitialState(makeParams({ mode: 'fission' }));
    expect(state.nucleonsBefore).toBe(236);
    expect(state.nucleonsAfter).toBe(236);
    expect(state.chargeBefore).toBe(92);
    expect(state.chargeAfter).toBe(92);
    expect(state.reactionEnergyMev).toBeCloseTo(200.6, 1);
  });

  it('shows D-T fusion releases 17.59 MeV with higher per-nucleon yield than U-235 fission', () => {
    const fission = nuclearFissionFusionEngine.createInitialState(makeParams({ mode: 'fission' }));
    const fusion = nuclearFissionFusionEngine.createInitialState(makeParams({ mode: 'fusion' }));
    expect(fusion.nucleonsBefore).toBe(5);
    expect(fusion.nucleonsAfter).toBe(5);
    expect(fusion.chargeBefore).toBe(2);
    expect(fusion.chargeAfter).toBe(2);
    expect(fusion.reactionEnergyMev).toBeCloseTo(17.59, 2);
    expect(fusion.energyPerNucleonMev).toBeGreaterThan(fission.energyPerNucleonMev * 4);
  });

  it('passes all nuclear conservation, mass-energy and binding-curve invariants', () => {
    const params = makeParams({ mode: 'fusion', probeMassA: 238, reactionProgress: 80 });
    const init = nuclearFissionFusionEngine.createInitialState(params);
    const stepped = nuclearFissionFusionEngine.step(init, params, 0.5).nextState;
    const reports = nuclearFissionFusionEngine.checkInvariants!(stepped, init, params);
    expect(reports.length).toBeGreaterThanOrEqual(3);
    expect(reports.every((r) => r.passed)).toBe(true);
  });

  it('keeps SEMF value and 56Fe experimental reference distinct and consistent across formulas and IR', () => {
    const p = makeParams({ mode: 'binding-curve', probeMassA: 56 });
    const s = nuclearFissionFusionEngine.createInitialState(p);
    const semf = bindingEnergyPerNucleonMev(56);
    expect(s.probeBindingPerNucleonMev).toBeCloseTo(semf, 10);
    expect(s.probeTotalBindingMev).toBeCloseTo(semf * 56, 10);
    expect(FE56_REF_BINDING_MEV).toBeCloseTo(8.79, 2);

    const formulas = nuclearFissionFusionPlugin.formatFormulas!(s, p);
    expect(formulas[0]?.substitutedLatex).toContain(semf.toFixed(2));
    expect(formulas[0]?.substitutedLatex).toContain((semf * 56).toFixed(1));
    expect(formulas[0]?.label).toContain(FE56_REF_BINDING_MEV.toFixed(2));

    const ir = nuclearFissionFusionPlugin.exportDiagramIR!(s, p);
    const textItem = ir.primitives.find((pr) => pr.kind === 'text');
    expect(textItem?.kind).toBe('text');
    if (textItem?.kind === 'text') {
      expect(textItem.text).toContain(semf.toFixed(2));
      expect(textItem.text).toContain(FE56_REF_BINDING_MEV.toFixed(2));
    }
  });
});
