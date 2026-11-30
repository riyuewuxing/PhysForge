import { describe, expect, it } from 'vitest';
import { solveEmfViaMna, solveHalfBiasViaMna, type ElectricalErrorParams } from './engine.js';

const base: ElectricalErrorParams = {
  mode: 'emf-inner-outer',
  emfWiring: 'voltmeter-across-source',
  emfVolts: 12,
  rInternalOhm: 4,
  rAmmeterOhm: 0.5,
  rVoltmeterOhm: 1_000,
  bulbWiring: 'voltage-divider',
  rheostatMaxOhm: 20,
  rheostatTapFrac: 0.5,
  rgTrueOhm: 120,
  halfBiasSupplyV: 6,
  targetVernierMm: 23.46,
  vernierDivisions: '50',
  targetMicrometerMm: 5.73
};

describe('L2 X02 independent electrical instrument references', () => {
  it('matches voltmeter-loading and series-ammeter analytic E/r biases against the MNA fit', () => {
    const voltmeter = solveEmfViaMna(base);
    const expectedLoadedE = base.emfVolts * base.rVoltmeterOhm / (base.rVoltmeterOhm + base.rInternalOhm);
    const expectedLoadedR = base.rInternalOhm * base.rVoltmeterOhm / (base.rVoltmeterOhm + base.rInternalOhm);
    const ammeter = solveEmfViaMna({ ...base, emfWiring: 'ammeter-in-series' });

    expect(voltmeter.eAnalyticV).toBeCloseTo(expectedLoadedE, 13);
    expect(voltmeter.rAnalyticOhm).toBeCloseTo(expectedLoadedR, 13);
    expect(voltmeter.eFittedV).toBeCloseTo(expectedLoadedE, 6);
    expect(voltmeter.rFittedOhm).toBeCloseTo(expectedLoadedR, 6);
    expect(voltmeter.fitError).toBeLessThan(1e-6);
    expect(ammeter.eAnalyticV).toBeCloseTo(base.emfVolts, 14);
    expect(ammeter.rAnalyticOhm).toBeCloseTo(base.rInternalOhm + base.rAmmeterOhm, 14);
    expect(ammeter.eFittedV).toBeCloseTo(base.emfVolts, 6);
    expect(ammeter.rFittedOhm).toBeCloseTo(base.rInternalOhm + base.rAmmeterOhm, 6);
    expect(ammeter.fitError).toBeLessThan(1e-6);
  });

  it('matches the exact half-deflection shunt and its stated approximation regime', () => {
    const supplyV = 6;
    const rgOhm = 120;
    const fullScaleA = 0.001;
    const expectedR1 = supplyV / fullScaleA - rgOhm;
    const expectedR2 = expectedR1 * rgOhm / (expectedR1 + rgOhm);
    const result = solveHalfBiasViaMna(supplyV, rgOhm, fullScaleA);

    expect(result.rSeriesR1Ohm).toBeCloseTo(expectedR1, 12);
    expect(result.rgMeasuredOhm).toBeCloseTo(expectedR2, 10);
    expect(result.rgMeasuredOhm).toBeLessThan(rgOhm);
    expect(result.biasRelativeErr).toBeCloseTo((rgOhm - expectedR2) / rgOhm, 12);
    expect(expectedR2).toBeCloseTo(117.6, 10);
  });
});
