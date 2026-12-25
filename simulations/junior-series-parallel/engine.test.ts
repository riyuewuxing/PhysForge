import { describe, expect, it } from 'vitest';
import { juniorSeriesParallelEngine } from './engine.js';

describe('junior-series-parallel engine (J07)', () => {
  it('computes 0.50 A total current and 3.00 V each for ideal 6 V series 6 Ω + 6 Ω', () => {
    const s = juniorSeriesParallelEngine.createInitialState({
      topology: 'series',
      emfV: 6,
      r1Ohm: 6,
      r2Ohm: 6,
      switchClosed: true,
      shortFault: false,
    });
    expect(s.reqOhm).toBeCloseTo(12, 10);
    expect(s.totalCurrentA).toBeCloseTo(0.5, 10);
    expect(s.branch1CurrentA).toBeCloseTo(0.5, 10);
    expect(s.branch2CurrentA).toBeCloseTo(0.5, 10);
    expect(s.u1V).toBeCloseTo(3, 10);
    expect(s.u2V).toBeCloseTo(3, 10);
    expect(juniorSeriesParallelEngine.checkInvariants!(s, s, { topology: 'series', emfV: 6, r1Ohm: 6, r2Ohm: 6, switchClosed: true, shortFault: false }).every((r) => r.passed)).toBe(true);
  });

  it('computes 2.00 A total current and 1.00 A per branch for ideal 6 V parallel 6 Ω || 6 Ω', () => {
    const s = juniorSeriesParallelEngine.createInitialState({
      topology: 'parallel',
      emfV: 6,
      r1Ohm: 6,
      r2Ohm: 6,
      switchClosed: true,
      shortFault: false,
    });
    expect(s.reqOhm).toBeCloseTo(3, 10);
    expect(s.totalCurrentA).toBeCloseTo(2.0, 10);
    expect(s.branch1CurrentA).toBeCloseTo(1.0, 10);
    expect(s.branch2CurrentA).toBeCloseTo(1.0, 10);
    expect(s.u1V).toBeCloseTo(6, 10);
    expect(s.u2V).toBeCloseTo(6, 10);
    expect(juniorSeriesParallelEngine.checkInvariants!(s, s, { topology: 'parallel', emfV: 6, r1Ohm: 6, r2Ohm: 6, switchClosed: true, shortFault: false }).every((r) => r.passed)).toBe(true);
  });

  it('reports zero current when open and explicit short-circuit flag without fake finite current', () => {
    const open = juniorSeriesParallelEngine.createInitialState({
      topology: 'parallel',
      emfV: 6,
      r1Ohm: 6,
      r2Ohm: 6,
      switchClosed: false,
      shortFault: false,
    });
    expect(open.circuitMode).toBe('open');
    expect(open.reqDefined).toBe(false);
    expect(open.reqOhm).toBeNull();
    expect(open.totalCurrentA).toBe(0);
    expect(open.branch1CurrentA).toBe(0);
    const openObs = juniorSeriesParallelEngine.computeObservables(open, {
      topology: 'parallel',
      emfV: 6,
      r1Ohm: 6,
      r2Ohm: 6,
      switchClosed: false,
      shortFault: false,
    });
    expect(openObs.reqDefined).toBe(0);
    expect(openObs.circuitModeCode).toBe(0);
    const shorted = juniorSeriesParallelEngine.createInitialState({
      topology: 'parallel',
      emfV: 6,
      r1Ohm: 6,
      r2Ohm: 6,
      switchClosed: true,
      shortFault: true,
    });
    expect(shorted.circuitMode).toBe('short');
    expect(shorted.reqDefined).toBe(false);
    expect(shorted.reqOhm).toBeNull();
    expect(shorted.shortCircuit).toBe(true);
    expect(shorted.totalCurrentA).toBe(0);
    const shortObs = juniorSeriesParallelEngine.computeObservables(shorted, {
      topology: 'parallel',
      emfV: 6,
      r1Ohm: 6,
      r2Ohm: 6,
      switchClosed: true,
      shortFault: true,
    });
    expect(shortObs.reqDefined).toBe(0);
    expect(shortObs.circuitModeCode).toBe(2);
  });

  it('keeps all boundary states finite and rejects invalid physical time', () => {
    const cases = [
      { topology: 'series' as const, switchClosed: false, shortFault: false },
      { topology: 'parallel' as const, switchClosed: true, shortFault: true },
    ];
    for (const c of cases) {
      const s = juniorSeriesParallelEngine.createInitialState({
        ...c,
        emfV: Number.NaN,
        r1Ohm: Number.POSITIVE_INFINITY,
        r2Ohm: -4,
      });
      expect(Object.values(s).some((v) => typeof v === 'number' && !Number.isFinite(v))).toBe(false);
      expect(() => juniorSeriesParallelEngine.step(s, { ...c, emfV: 6, r1Ohm: 6, r2Ohm: 6 }, -1)).toThrow(RangeError);
      const next = juniorSeriesParallelEngine.step(s, { ...c, emfV: 6, r1Ohm: 6, r2Ohm: 6 }, 0).nextState;
      expect(next.t).toBe(s.t);
    }
  });
});
