import { describe, expect, it } from 'vitest';
import { createInitialState, stepCircuit, type CircuitParams } from './engine.js';

const rc: CircuitParams = {
  topology: 'rc-transient',
  emf: 9,
  internalR: 1_000,
  r1: 1_000,
  r2: 1_000,
  sliderR: 0,
  capacitance: 10e-6,
  switchClosed: true
};

describe('L2 B2 independent RC exponential references', () => {
  it('matches the exact source-plus-load charging solution with τ=(r+R1)C', () => {
    const time = 0.01;
    const tau = (rc.internalR + rc.r1) * rc.capacitance;
    const decay = Math.exp(-time / tau);
    const expectedVoltage = rc.emf * (1 - decay);
    const expectedCurrent = rc.emf / (rc.internalR + rc.r1) * decay;
    const state = stepCircuit(createInitialState(rc), rc, time).nextState;

    expect(tau).toBeCloseTo(0.02, 14);
    expect(state.capVoltage).toBeCloseTo(expectedVoltage, 12);
    expect(state.capCurrent).toBeCloseTo(expectedCurrent, 12);
    expect(state.capCharge).toBeCloseTo(rc.capacitance * expectedVoltage, 15);
    expect(state.capEnergy).toBeCloseTo(0.5 * rc.capacitance * expectedVoltage ** 2, 15);
    expect(state.sourceCurrent).toBeCloseTo(expectedCurrent, 12);
  });

  it('keeps capacitor voltage continuous at charge-to-discharge switching and matches the discharge solution', () => {
    const chargeTime = 0.03;
    const chargeTau = (rc.internalR + rc.r1) * rc.capacitance;
    const chargedVoltage = rc.emf * (1 - Math.exp(-chargeTime / chargeTau));
    const charged = stepCircuit(createInitialState(rc), rc, chargeTime).nextState;
    const discharge = { ...rc, switchClosed: false };
    const dt = 0.015;
    const discharged = stepCircuit(charged, discharge, dt).nextState;
    const expectedVoltage = chargedVoltage * Math.exp(-dt / (rc.r1 * rc.capacitance));
    const expectedCurrent = -chargedVoltage / rc.r1 * Math.exp(-dt / (rc.r1 * rc.capacitance));

    expect(charged.capVoltage).toBeCloseTo(chargedVoltage, 12);
    expect(discharged.capVoltage).toBeCloseTo(expectedVoltage, 12);
    expect(discharged.capCurrent).toBeCloseTo(expectedCurrent, 12);
    expect(discharged.sourceCurrent).toBe(0);
    expect(discharged.sourceTerminalVoltage).toBe(0);
  });
});
