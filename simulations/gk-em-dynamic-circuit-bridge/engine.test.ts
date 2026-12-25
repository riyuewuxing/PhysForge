import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { dynamicCircuitBridgeEngine, type DynamicCircuitBridgeParams } from './engine.js';
import { dynamicCircuitBridgePlugin } from './plugin.js';

function makeParams(patch: Partial<DynamicCircuitBridgeParams>): DynamicCircuitBridgeParams {
  return resolvePluginParams(dynamicCircuitBridgePlugin.paramSchema, patch) as DynamicCircuitBridgeParams;
}

describe('gk-em-dynamic-circuit-bridge physics engine', () => {
  it('yields zero bridge voltage and zero capacitor charge at exact Wheatstone balance', () => {
    const s = dynamicCircuitBridgeEngine.createInitialState(
      makeParams({ r1Ohm: 10, r2Ohm: 20, r3Ohm: 15, r4Ohm: 30, emfV: 12, capUf: 50 })
    );
    expect(s.balanceDelta).toBeCloseTo(0, 6);
    expect(s.uBridgeV).toBeCloseTo(0, 6);
    expect(s.capChargeUc).toBeCloseTo(0, 6);
  });

  it('flips capacitor voltage polarity when R4 crosses balance resistance', () => {
    const low = dynamicCircuitBridgeEngine.createInitialState(
      makeParams({ r1Ohm: 10, r2Ohm: 20, r3Ohm: 15, r4Ohm: 10, emfV: 12, capUf: 50 })
    );
    const high = dynamicCircuitBridgeEngine.createInitialState(
      makeParams({ r1Ohm: 10, r2Ohm: 20, r3Ohm: 15, r4Ohm: 50, emfV: 12, capUf: 50 })
    );
    expect(low.uBridgeV).toBeGreaterThan(0);
    expect(high.uBridgeV).toBeLessThan(0);
    expect(low.capChargeUc * high.capChargeUc).toBeLessThan(0);
  });

  it('reduces terminal voltage when internal resistance increases', () => {
    const s1 = dynamicCircuitBridgeEngine.createInitialState(makeParams({ internalROhm: 1, emfV: 12 }));
    const s2 = dynamicCircuitBridgeEngine.createInitialState(makeParams({ internalROhm: 5, emfV: 12 }));
    expect(s2.terminalV).toBeLessThan(s1.terminalV);
  });

  it('passes Q = C*U_AB and KVL invariants and stays static (does not mimic RC transient)', () => {
    const p = makeParams({ r1Ohm: 10, r2Ohm: 25, r3Ohm: 15, r4Ohm: 12, internalROhm: 2, emfV: 12, capUf: 60 });
    const s0 = dynamicCircuitBridgeEngine.createInitialState(p);
    const s = dynamicCircuitBridgeEngine.step(s0, p, 0.1).nextState;
    expect(s.t).toBe(0);
    expect(s).toEqual(s0);
    expect(dynamicCircuitBridgePlugin.classroomStatic?.(p)).toBe(true);
    expect(dynamicCircuitBridgePlugin.timeSemantics).toBe('static-analytic');
    expect(dynamicCircuitBridgeEngine.checkInvariants!(s, s, p).every((i) => i.passed)).toBe(true);
  });
});
