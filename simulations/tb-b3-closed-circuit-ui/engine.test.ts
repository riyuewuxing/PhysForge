import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { closedCircuitEngine, type ClosedCircuitParams } from './engine.js';
import { closedCircuitPlugin } from './plugin.js';

function makeParams(patch: Partial<ClosedCircuitParams>): ClosedCircuitParams {
  return resolvePluginParams(closedCircuitPlugin.paramSchema, patch) as ClosedCircuitParams;
}

describe('tb-b3-closed-circuit-ui physics engine', () => {
  it('reaches exact maximum output power E^2/(4r) with 50% efficiency at R = r', () => {
    const p = makeParams({ emfV: 6, internalROhm: 2, loadROhm: 2, autoSweep: false });
    const s = closedCircuitEngine.createInitialState(p);
    expect(s.currentA).toBeCloseTo(1.5, 6);
    expect(s.terminalVoltageV).toBeCloseTo(3.0, 6);
    expect(s.outputPowerW).toBeCloseTo(4.5, 6);
    expect(s.outputPowerW).toBeCloseTo(s.maxOutputPowerW, 6);
    expect(s.efficiencyPct).toBeCloseTo(50, 6);
  });

  it('produces lower output power than peak for both R < r and R > r', () => {
    const sMatch = closedCircuitEngine.createInitialState(makeParams({ emfV: 6, internalROhm: 2, loadROhm: 2 }));
    const sLow = closedCircuitEngine.createInitialState(makeParams({ emfV: 6, internalROhm: 2, loadROhm: 0.5 }));
    const sHigh = closedCircuitEngine.createInitialState(makeParams({ emfV: 6, internalROhm: 2, loadROhm: 8 }));
    expect(sLow.outputPowerW).toBeLessThan(sMatch.outputPowerW);
    expect(sHigh.outputPowerW).toBeLessThan(sMatch.outputPowerW);
    expect(sHigh.efficiencyPct).toBeGreaterThan(sMatch.efficiencyPct);
  });

  it('approaches short-circuit current E/r as R approaches 0', () => {
    const s = closedCircuitEngine.createInitialState(makeParams({ emfV: 9, internalROhm: 3, loadROhm: 0 }));
    expect(s.currentA).toBeCloseTo(3.0, 6);
    expect(s.terminalVoltageV).toBeCloseTo(0, 6);
  });

  it('satisfies KVL and power conservation invariants during sweep', () => {
    const p = makeParams({ emfV: 6, internalROhm: 1.5, loadROhm: 2, autoSweep: true });
    let s = closedCircuitEngine.createInitialState(p);
    s = closedCircuitEngine.step(s, p, 1.3).nextState;
    const invs = closedCircuitEngine.checkInvariants!(s, s, p);
    expect(invs.every((x) => x.passed)).toBe(true);
  });
});
