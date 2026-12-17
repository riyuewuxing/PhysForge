import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { thermoPvCycleEngine, type ThermoPvCycleParams } from './engine.js';
import { thermoPvCyclePlugin } from './plugin.js';

function makeParams(patch: Partial<ThermoPvCycleParams>): ThermoPvCycleParams {
  return resolvePluginParams(thermoPvCyclePlugin.paramSchema, patch) as ThermoPvCycleParams;
}

describe('gk-thermo-pv-cycle-work physics engine', () => {
  it('computes exact positive net work equal to rectangular PV area for clockwise heat engine', () => {
    // P: 1 -> 3 atm (dP = 2), V: 2 -> 6 L (dV = 4) => W_net = 2 * 4 * 100 = 800 J
    const p = makeParams({ shape: 'rect-pv', pA_atm: 1, vA_L: 2, pRatio: 3, vRatio: 3, moles: 1, direction: 'cw' });
    const s = thermoPvCycleEngine.createInitialState(p);
    expect(s.netWorkCycleJ).toBeCloseTo(800, 4);
    expect(s.netHeatCycleJ).toBeCloseTo(800, 4);
  });

  it('negates net work and net heat when reversed to counter-clockwise refrigerator cycle', () => {
    const cw = thermoPvCycleEngine.createInitialState(
      makeParams({ shape: 'rect-pv', pA_atm: 1, vA_L: 2, pRatio: 2.5, vRatio: 2.5, direction: 'cw' })
    );
    const ccw = thermoPvCycleEngine.createInitialState(
      makeParams({ shape: 'rect-pv', pA_atm: 1, vA_L: 2, pRatio: 2.5, vRatio: 2.5, direction: 'ccw' })
    );
    expect(ccw.netWorkCycleJ).toBeCloseTo(-cw.netWorkCycleJ, 5);
  });

  it('shows temperature rising then falling along the diagonal of a triangle cycle', () => {
    const p = makeParams({ shape: 'triangle-pv', pA_atm: 1, vA_L: 2, pRatio: 3, vRatio: 3, moles: 1, direction: 'cw' });
    const sStart = thermoPvCycleEngine.createInitialState(p); // A: P=3, V=2 => PV=6
    const sMid = thermoPvCycleEngine.step(sStart, p, 1.0).nextState; // midpoint of A->B: P=2, V=4 => PV=8 > 6!
    const sEnd = thermoPvCycleEngine.step(sStart, p, 2.0).nextState; // B: P=1, V=6 => PV=6
    expect(sMid.tempK).toBeGreaterThan(sStart.tempK * 1.25);
    expect(sMid.tempK).toBeGreaterThan(sEnd.tempK * 1.25);
    expect(sStart.netWorkCycleJ).toBeCloseTo(400, 4); // triangle = 0.5 * 2 * 4 * 100
  });

  it('passes ideal gas EOS and first-law cycle invariants', () => {
    const p = makeParams({ shape: 'rect-pv', pA_atm: 1.2, vA_L: 1.5, pRatio: 2.5, vRatio: 2.0, moles: 1.2, direction: 'cw' });
    const s = thermoPvCycleEngine.step(thermoPvCycleEngine.createInitialState(p), p, 2.3).nextState;
    expect(thermoPvCycleEngine.checkInvariants!(s, s, p).every((i) => i.passed)).toBe(true);
  });
});
