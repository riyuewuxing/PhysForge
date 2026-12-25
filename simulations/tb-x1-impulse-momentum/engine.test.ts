import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { impulseMomentumEngine, type ImpulseMomentumParams } from './engine.js';
import { impulseMomentumPlugin } from './plugin.js';

function makeParams(patch: Partial<ImpulseMomentumParams>): ImpulseMomentumParams {
  return resolvePluginParams(impulseMomentumPlugin.paramSchema, patch) as ImpulseMomentumParams;
}

describe('tb-x1-impulse-momentum (动量定理与缓冲减震) physics engine', () => {
  it('computes exact touchdown speed v1 = -sqrt(2gh) and net impulse Δp', () => {
    const params = makeParams({ massKg: 0.5, dropHeightM: 2.0, impactTimeMs: 20, restitution: 0 });
    const init = impulseMomentumEngine.createInitialState(params);
    const expectedV1 = Math.sqrt(2 * 9.8 * 2.0);
    expect(init.impactSpeedMs).toBeCloseTo(expectedV1, 6);
    expect(init.netImpulseNs).toBeCloseTo(0.5 * expectedV1, 6);
    expect(init.avgImpactForceN).toBeCloseTo((0.5 * expectedV1) / 0.02 + 0.5 * 9.8, 5);
  });

  it('keeps net impulse strictly invariant while 12x longer cushion slashes net impact force by 12x', () => {
    const hard = impulseMomentumEngine.createInitialState(
      makeParams({ massKg: 0.5, dropHeightM: 2.0, impactTimeMs: 15, restitution: 0 })
    );
    const soft = impulseMomentumEngine.createInitialState(
      makeParams({ massKg: 0.5, dropHeightM: 2.0, impactTimeMs: 180, restitution: 0 })
    );
    expect(hard.netImpulseNs).toBeCloseTo(soft.netImpulseNs, 7);
    const mg = 0.5 * 9.8;
    const ratio = (hard.avgImpactForceN - mg) / (soft.avgImpactForceN - mg);
    expect(ratio).toBeCloseTo(180 / 15, 6);
  });

  it('satisfies dy/dt = vM and C1 continuity across touchdown and liftoff for all 4 presets', () => {
    for (const preset of impulseMomentumPlugin.presets) {
      const p = makeParams(preset.params);
      const s0 = impulseMomentumEngine.createInitialState(p);
      const dtImpact = p.impactTimeMs / 1000;
      const tFall = s0.fallTimeS;
      const tEnd = tFall + dtImpact;

      // Check central difference dy/dt = v at 25%, 50%, 75% of contact duration
      const eps = Math.min(1e-5, dtImpact * 1e-3);
      for (const frac of [0.25, 0.5, 0.75]) {
        const t = tFall + frac * dtImpact;
        const sMinus = impulseMomentumEngine.step(s0, p, t - eps).nextState;
        const sMid = impulseMomentumEngine.step(s0, p, t).nextState;
        const sPlus = impulseMomentumEngine.step(s0, p, t + eps).nextState;
        const numDyDt = (sPlus.yM - sMinus.yM) / (2 * eps);
        expect(Math.abs(numDyDt - sMid.vMs)).toBeLessThan(1e-4);
      }

      // Check continuity of y and v at touchdown (t_fall)
      const beforeTd = impulseMomentumEngine.step(s0, p, tFall - 1e-6).nextState;
      const afterTd = impulseMomentumEngine.step(s0, p, tFall + 1e-6).nextState;
      expect(Math.abs(afterTd.yM - beforeTd.yM)).toBeLessThan(1e-4);
      expect(Math.abs(afterTd.vMs - beforeTd.vMs)).toBeLessThan(1e-4);

      // Check continuity of y and v at end of buffer / liftoff (t_end)
      const beforeEnd = impulseMomentumEngine.step(s0, p, tEnd - 1e-6).nextState;
      const afterEnd = impulseMomentumEngine.step(s0, p, tEnd + 1e-6).nextState;
      expect(Math.abs(afterEnd.yM - beforeEnd.yM)).toBeLessThan(1e-4);
      expect(Math.abs(afterEnd.vMs - beforeEnd.vMs)).toBeLessThan(1e-4);

      // Compare 1/240, 1/480, 1/960 step convergence and unique event emission
      const runs = [240, 480, 960].map((hz) => {
        const h = 1 / hz;
        let st = impulseMomentumEngine.createInitialState(p);
        const evs = [];
        for (let i = 0; i < Math.ceil(1.8 / h); i++) {
          const r = impulseMomentumEngine.step(st, p, h);
          st = r.nextState;
          evs.push(...r.events);
          if (r.halt) break;
        }
        expect(evs.filter((e) => e.id === 'touchdown')).toHaveLength(1);
        expect(evs.filter((e) => e.id === 'impact-end')).toHaveLength(1);
        return { st, evs };
      });
      expect(Math.abs(runs[0]!.evs[0]!.time - runs[2]!.evs[0]!.time)).toBeLessThan(1e-7);
      expect(Math.abs(runs[0]!.evs[1]!.time - runs[2]!.evs[1]!.time)).toBeLessThan(1e-7);
    }
  });

  it('doubles momentum change factor to (1+e) upon elastic rebound and integrates cleanly across contact', () => {
    const params = makeParams({ massKg: 1.0, dropHeightM: 2.0, impactTimeMs: 50, restitution: 0.8 });
    let state = impulseMomentumEngine.createInitialState(params);
    expect(state.netImpulseNs).toBeCloseTo(1.8 * Math.sqrt(2 * 9.8 * 2.0), 6);

    let sawImpact = false;
    let sawRebound = false;
    for (let i = 0; i < 120; i++) {
      state = impulseMomentumEngine.step(state, params, 0.01).nextState;
      if (state.phase === 1) sawImpact = true;
      if (state.phase === 2 && state.vMs > 0) sawRebound = true;
    }
    expect(sawImpact).toBe(true);
    expect(sawRebound).toBe(true);
  });

  it('passes all conservation and impulse-area invariants across boundary parameters', () => {
    const boundary = makeParams({ massKg: 0.05, dropHeightM: 5.0, impactTimeMs: 250, restitution: 0.9 });
    const init = impulseMomentumEngine.createInitialState(boundary);
    expect(impulseMomentumEngine.step(init, boundary, 0).nextState).toEqual(init);
    const stepped = impulseMomentumEngine.step(init, boundary, 0.5).nextState;
    const reports = impulseMomentumEngine.checkInvariants!(stepped, init, boundary);
    expect(reports.length).toBeGreaterThanOrEqual(4);
    expect(reports.every((r) => r.passed)).toBe(true);
  });

  it('halts cleanly at second-contact pre-impact limit without velocity jump across 240/480/960 Hz', () => {
    const p = makeParams({ massKg: 0.5, dropHeightM: 2.0, impactTimeMs: 40, restitution: 0.8 });
    const init = impulseMomentumEngine.createInitialState(p);
    const expectedRecontact = init.fallTimeS + 0.04 + (2 * init.reboundSpeedMs) / 9.8;
    const times: number[] = [];

    for (const hz of [240, 480, 960]) {
      const h = 1 / hz;
      let st = impulseMomentumEngine.createInitialState(p);
      let recontactEvs = [];
      let halted = false;
      for (let i = 0; i < Math.ceil(2.5 / h); i++) {
        const res = impulseMomentumEngine.step(st, p, h);
        recontactEvs.push(...res.events.filter((e) => e.id === 'recontact-halt'));
        if (res.halt) {
          const adv = res.advancedTime ?? 0;
          expect(adv).toBeGreaterThanOrEqual(0);
          expect(adv).toBeLessThanOrEqual(h + 1e-12);
          // No velocity jump to 0 at second contact
          expect(Math.abs(res.nextState.vMs - (-init.reboundSpeedMs))).toBeLessThan(1e-6);
          expect(Math.abs(res.nextState.yM - init.impactEndYM)).toBeLessThan(1e-6);
          expect(res.nextState.instantForceN).toBe(0);
          expect(Math.abs(res.nextState.vMs - st.vMs)).toBeLessThan(9.8 * adv + 1e-6);
          st = res.nextState;
          halted = true;
          break;
        }
        st = res.nextState;
      }
      expect(halted).toBe(true);
      expect(recontactEvs).toHaveLength(1);
      expect(Math.abs(recontactEvs[0]!.time - expectedRecontact)).toBeLessThan(1e-7);
      times.push(recontactEvs[0]!.time);

      const parked = impulseMomentumEngine.step(st, p, h);
      expect(parked.halt).toBe(true);
      expect(parked.advancedTime).toBe(0);
      expect(parked.events).toHaveLength(0);
      expect(Math.abs(parked.nextState.vMs - (-init.reboundSpeedMs))).toBeLessThan(1e-6);
    }

    expect(Math.abs(times[0]! - times[1]!)).toBeLessThan(1e-7);
    expect(Math.abs(times[1]! - times[2]!)).toBeLessThan(1e-7);

    // Zero restitution settles smoothly with no recontact-halt event
    const pZero = makeParams({ massKg: 0.5, dropHeightM: 2.0, impactTimeMs: 40, restitution: 0 });
    let sZ = impulseMomentumEngine.createInitialState(pZero);
    let sawRecontact = false;
    for (let i = 0; i < 400; i++) {
      const r = impulseMomentumEngine.step(sZ, pZero, 1 / 240);
      sZ = r.nextState;
      if (r.events.some((e) => e.id === 'recontact-halt')) sawRecontact = true;
      if (r.halt) break;
    }
    expect(sawRecontact).toBe(false);
    expect(sZ.vMs).toBe(0);
  });
});
