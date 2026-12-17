import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { electrostaticInductionEngine, type ElectrostaticInductionParams } from './engine.js';
import { electrostaticInductionPlugin } from './plugin.js';

function makeParams(patch: Partial<ElectrostaticInductionParams>): ElectrostaticInductionParams {
  return resolvePluginParams(electrostaticInductionPlugin.paramSchema, patch) as ElectrostaticInductionParams;
}

describe('tb-b3-electrostatic-induction physics engine', () => {
  it('conserves net charge qA + qB = 0 on isolated conductor with opposite near-end sign', () => {
    const params = makeParams({
      mode: 'conductor-induction',
      rodChargeMicroC: 6,
      rodDistanceM: 0.7,
      separated: false,
      grounded: false,
    });
    const init = electrostaticInductionEngine.createInitialState(params);
    expect(init.chargeAMicroC).toBeLessThan(0);
    expect(init.chargeBMicroC).toBeGreaterThan(0);
    expect(init.chargeAMicroC + init.chargeBMicroC).toBeCloseTo(0, 6);
  });

  it('neutralizes far-end charge while retaining bound near-end charge when grounded', () => {
    const params = makeParams({
      mode: 'conductor-induction',
      rodChargeMicroC: 8,
      rodDistanceM: 0.6,
      grounded: true,
    });
    const init = electrostaticInductionEngine.createInitialState(params);
    expect(init.chargeBMicroC).toBeCloseTo(0, 6);
    expect(init.chargeAMicroC).toBeLessThan(-1);
  });

  it('cancels internal field inside Faraday shield', () => {
    const offParams = makeParams({ mode: 'shielding', rodChargeMicroC: 8, rodDistanceM: 0.8, shieldOn: false });
    const onParams = makeParams({ mode: 'shielding', rodChargeMicroC: 8, rodDistanceM: 0.8, shieldOn: true });
    const sOff = electrostaticInductionEngine.createInitialState(offParams);
    const sOn = electrostaticInductionEngine.createInitialState(onParams);
    expect(Math.abs(sOff.internalFieldKvM)).toBeGreaterThan(50);
    expect(Math.abs(sOn.internalFieldKvM)).toBeLessThan(Math.abs(sOff.internalFieldKvM) * 0.01);
  });

  it('increases electroscope foil angle with stronger same-sign charge', () => {
    const p1 = makeParams({ mode: 'electroscope', rodChargeMicroC: 2, electroscopeInitMicroC: 2, rodDistanceM: 0.9 });
    const p2 = makeParams({ mode: 'electroscope', rodChargeMicroC: 8, electroscopeInitMicroC: 2, rodDistanceM: 0.6 });
    const s1 = electrostaticInductionEngine.createInitialState(p1);
    const s2 = electrostaticInductionEngine.createInitialState(p2);
    expect(s2.foilAngleDeg).toBeGreaterThan(s1.foilAngleDeg);
  });
});
