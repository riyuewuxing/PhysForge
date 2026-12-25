import { describe, expect, it } from 'vitest';
import { dispatchParamEdit } from '@physforge/sim-sdk';
import { applyOhmsLawAction, juniorOhmsLawEngine, type JuniorOhmsLawParams } from './engine.js';
import { juniorOhmsLawPlugin } from './plugin.js';

describe('junior-ohms-law engine (J08)', () => {
  it('computes 0.30 A at 3 V on 10 Ω resistor with slope 0.100 A/V', () => {
    const p = { resistanceOhm: 10, voltageV: 3, sampleInit: 'seeded-4pts' as const };
    const s = juniorOhmsLawEngine.createInitialState(p);
    expect(s.currentA).toBeCloseTo(0.3, 10);
    expect(s.theoreticalSlopeAperV).toBeCloseTo(0.1, 10);
    expect(s.fitSlopeAperV).toBeCloseTo(0.1, 10);
    expect(s.samples.length).toBe(4);
    expect(juniorOhmsLawEngine.checkInvariants!(s, s, p).every((r) => r.passed)).toBe(true);
  });

  it('separates groups / clears active fit when resistance changes (never mixes points)', () => {
    const p10 = { resistanceOhm: 10, voltageV: 3, sampleInit: 'seeded-4pts' as const };
    const s10 = juniorOhmsLawEngine.createInitialState(p10);
    const p20 = { resistanceOhm: 20, voltageV: 6, sampleInit: 'seeded-4pts' as const };
    const s20 = juniorOhmsLawEngine.step(s10, p20, 1 / 60).nextState;
    expect(s20.activeResistanceOhm).toBe(20);
    expect(s20.samples.length).toBe(0);
    expect(s20.fitSlopeAperV).toBeNull();
    expect(s20.archivedGroups.length).toBe(1);
    expect(s20.archivedGroups[0]!.rOhm).toBe(10);
    expect(s20.archivedGroups[0]!.slopeAperV).toBeCloseTo(0.1, 10);

    // Record new sample at 20 Ω -> active fit slope becomes 0.050 A/V
    const sRec = applyOhmsLawAction(s20, p20, 'record-sample');
    expect(sRec.samples.length).toBe(1);
    expect(sRec.fitSlopeAperV).toBeCloseTo(0.05, 10);
  });

  it('guards R = 0 Ω short circuit without Infinity or NaN', () => {
    const p0 = { resistanceOhm: 0, voltageV: 3, sampleInit: 'blank' as const };
    const s = juniorOhmsLawEngine.createInitialState(p0);
    expect(s.shortCircuit).toBe(true);
    expect(Number.isFinite(s.currentA)).toBe(true);
    expect(s.currentA).toBe(0);
  });

  it('clamps voltage and preserves finite state at non-finite parameter boundaries', () => {
    const p = { resistanceOhm: Number.POSITIVE_INFINITY, voltageV: Number.NaN, sampleInit: 'blank' as const };
    const s = juniorOhmsLawEngine.createInitialState(p);
    expect(s.activeResistanceOhm).toBe(10);
    expect(s.voltageV).toBe(3);
    expect(Number.isFinite(s.currentA)).toBe(true);
    expect(juniorOhmsLawEngine.checkInvariants!(s, s, p).every((r) => r.passed)).toBe(true);
    expect(() => juniorOhmsLawEngine.step(s, p, -1)).toThrow(RangeError);
    expect(juniorOhmsLawEngine.step(s, p, 0).nextState.t).toBe(0);
  });

  it('does not duplicate a sampled operating point and clears the active fit', () => {
    const p = { resistanceOhm: 10, voltageV: 3, sampleInit: 'blank' as const };
    const s = juniorOhmsLawEngine.createInitialState(p);
    const first = applyOhmsLawAction(s, p, 'record-sample');
    const duplicate = applyOhmsLawAction(first, p, 'record-sample');
    expect(first.samples).toHaveLength(1);
    expect(duplicate.samples).toHaveLength(1);
    const cleared = applyOhmsLawAction(duplicate, p, 'clear-samples');
    expect(cleared.samples).toHaveLength(0);
    expect(cleared.archivedGroups).toHaveLength(0);
    expect(cleared.fitSlopeAperV).toBeNull();
  });

  it('executes full B1 sequence via plugin.applyParamEdit without losing samples on voltage edits', () => {
    const edit = (
      state: ReturnType<typeof juniorOhmsLawEngine.createInitialState>,
      prev: JuniorOhmsLawParams,
      next: JuniorOhmsLawParams,
      changedKeys: string[],
      source: 'edit' | 'undo' | 'redo' | 'preset' | 'reset' = 'edit'
    ) => {
      const res = dispatchParamEdit(juniorOhmsLawPlugin, state, prev, next, changedKeys, source);
      if (res.mode === 'reuse') return res.nextState;
      return juniorOhmsLawEngine.createInitialState(next);
    };

    const p0: JuniorOhmsLawParams = { resistanceOhm: 10, voltageV: 3, sampleInit: 'blank' };
    let s = juniorOhmsLawEngine.createInitialState(p0);
    expect(s.samples).toHaveLength(0);
    expect(s.fitSlopeAperV).toBeNull();

    // Record (3, 0.30)
    s = applyOhmsLawAction(s, p0, 'record-sample');
    expect(s.samples).toEqual([{ u: 3, i: 0.3 }]);

    // Change voltage only -> sample retained, no auto-record
    const p1: JuniorOhmsLawParams = { ...p0, voltageV: 3.5 };
    s = edit(s, p0, p1, ['voltageV']);
    expect(s.voltageV).toBe(3.5);
    expect(s.currentA).toBeCloseTo(0.35, 10);
    expect(s.samples).toHaveLength(1);

    // Record (3.5, 0.35) twice -> deduplicated, n=2, slope=0.100
    s = applyOhmsLawAction(s, p1, 'record-sample');
    s = applyOhmsLawAction(s, p1, 'record-sample');
    expect(s.samples).toHaveLength(2);
    expect(s.fitSlopeAperV).toBeCloseTo(0.1, 10);

    // Change to 5 V and record -> 3 points at [3, 3.5, 5]
    const p2: JuniorOhmsLawParams = { ...p1, voltageV: 5 };
    s = edit(s, p1, p2, ['voltageV']);
    s = applyOhmsLawAction(s, p2, 'record-sample');
    expect(s.samples.map((pt) => pt.u)).toEqual([3, 3.5, 5]);

    // Switch resistance to 20 Ω -> old group archived, active n=0, unfitted
    const p3: JuniorOhmsLawParams = { ...p2, resistanceOhm: 20 };
    s = edit(s, p2, p3, ['resistanceOhm']);
    expect(s.currentA).toBeCloseTo(0.25, 10);
    expect(s.samples).toHaveLength(0);
    expect(s.fitSlopeAperV).toBeNull();
    expect(s.archivedGroups).toHaveLength(1);
    expect(s.archivedGroups[0]!.samples).toHaveLength(3);

    // Record at 5 V and 3 V -> slope 0.05 A/V (never mixed 0.075)
    s = applyOhmsLawAction(s, p3, 'record-sample');
    const p4: JuniorOhmsLawParams = { ...p3, voltageV: 3 };
    s = edit(s, p3, p4, ['voltageV']);
    s = applyOhmsLawAction(s, p4, 'record-sample');
    expect(s.samples).toHaveLength(2);
    expect(s.fitSlopeAperV).toBeCloseTo(0.05, 10);

    // Clear removes active and archived samples
    s = applyOhmsLawAction(s, p4, 'clear-samples');
    expect(s.samples).toHaveLength(0);
    expect(s.archivedGroups).toHaveLength(0);
    expect(s.fitSlopeAperV).toBeNull();

    // Changing sampleInit forces reset (seeded-4pts)
    const pSeed: JuniorOhmsLawParams = { ...p4, sampleInit: 'seeded-4pts' };
    s = edit(s, p4, pSeed, ['sampleInit']);
    expect(s.samples).toHaveLength(4);

    // Zero resistance blocks recording invalid sample
    const pShort: JuniorOhmsLawParams = { resistanceOhm: 0, voltageV: 3, sampleInit: 'blank' };
    s = edit(s, pSeed, pShort, ['resistanceOhm', 'sampleInit'], 'preset');
    expect(s.shortCircuit).toBe(true);
    s = applyOhmsLawAction(s, pShort, 'record-sample');
    expect(s.samples).toHaveLength(0);
  });

  it('distinguishes unfitted theoretical slope from measured fit in formula readout', () => {
    const p0: JuniorOhmsLawParams = { resistanceOhm: 10, voltageV: 0, sampleInit: 'blank' };
    let s = juniorOhmsLawEngine.createInitialState(p0);
    const unfitted = juniorOhmsLawPlugin.formatFormulas!(s, p0)[0]!.substitutedLatex ?? '';
    expect(unfitted).toContain('未拟合');
    s = applyOhmsLawAction(s, p0, 'record-sample');
    expect(s.fitSlopeAperV).toBeNull(); // pure zero-voltage point cannot fit slope
  });
});
