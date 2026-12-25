import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type JuniorCircuitTopology = 'series' | 'parallel';

export interface JuniorSeriesParallelParams extends Record<string, number | boolean | string> {
  topology: JuniorCircuitTopology;
  emfV: number;
  r1Ohm: number;
  r2Ohm: number;
  switchClosed: boolean;
  shortFault: boolean;
}

export type JuniorCircuitMode = 'open' | 'closed' | 'short';

export interface JuniorSeriesParallelState {
  t: number;
  topology: JuniorCircuitTopology;
  circuitMode: JuniorCircuitMode;
  switchClosed: boolean;
  shortCircuit: boolean;
  emfV: number;
  r1Ohm: number;
  r2Ohm: number;
  /** Null when the circuit is open (undefined/∞) or shorted (zero-resistance fault). */
  reqOhm: number | null;
  reqDefined: boolean;
  totalCurrentA: number;
  branch1CurrentA: number;
  branch2CurrentA: number;
  u1V: number;
  u2V: number;
  totalVoltageV: number;
}

function solve(t: number, p: JuniorSeriesParallelParams): JuniorSeriesParallelState {
  const topology: JuniorCircuitTopology = p.topology === 'parallel' ? 'parallel' : 'series';
  const emfV = Math.max(0, Number.isFinite(p.emfV) ? p.emfV : 6);
  const r1Ohm = Math.max(1, Number.isFinite(p.r1Ohm) ? p.r1Ohm : 6);
  const r2Ohm = Math.max(1, Number.isFinite(p.r2Ohm) ? p.r2Ohm : 6);
  const switchClosed = Boolean(p.switchClosed);
  const shortFault = Boolean(p.shortFault);

  if (!switchClosed) {
    return {
      t,
      topology,
      circuitMode: 'open',
      switchClosed: false,
      shortCircuit: false,
      emfV,
      r1Ohm,
      r2Ohm,
      reqOhm: null,
      reqDefined: false,
      totalCurrentA: 0,
      branch1CurrentA: 0,
      branch2CurrentA: 0,
      u1V: 0,
      u2V: 0,
      totalVoltageV: 0,
    };
  }

  if (shortFault) {
    return {
      t,
      topology,
      circuitMode: 'short',
      switchClosed: true,
      shortCircuit: true,
      emfV,
      r1Ohm,
      r2Ohm,
      reqOhm: null,
      reqDefined: false,
      totalCurrentA: 0,
      branch1CurrentA: 0,
      branch2CurrentA: 0,
      u1V: 0,
      u2V: 0,
      totalVoltageV: emfV,
    };
  }

  if (topology === 'series') {
    const reqOhm = r1Ohm + r2Ohm;
    const i = emfV / reqOhm;
    return {
      t,
      topology,
      circuitMode: 'closed',
      switchClosed: true,
      shortCircuit: false,
      emfV,
      r1Ohm,
      r2Ohm,
      reqOhm,
      reqDefined: true,
      totalCurrentA: i,
      branch1CurrentA: i,
      branch2CurrentA: i,
      u1V: i * r1Ohm,
      u2V: i * r2Ohm,
      totalVoltageV: emfV,
    };
  }

  const reqOhm = (r1Ohm * r2Ohm) / (r1Ohm + r2Ohm);
  const i1 = emfV / r1Ohm;
  const i2 = emfV / r2Ohm;
  return {
    t,
    topology,
    circuitMode: 'closed',
    switchClosed: true,
    shortCircuit: false,
    emfV,
    r1Ohm,
    r2Ohm,
    reqOhm,
    reqDefined: true,
    totalCurrentA: i1 + i2,
    branch1CurrentA: i1,
    branch2CurrentA: i2,
    u1V: emfV,
    u2V: emfV,
    totalVoltageV: emfV,
  };
}

export const juniorSeriesParallelEngine: SimulationEngine<
  JuniorSeriesParallelParams,
  JuniorSeriesParallelState
> = {
  createInitialState: (p) => solve(0, p),
  step: (s, p, dt): StepResult<JuniorSeriesParallelState> => {
    if (!Number.isFinite(dt) || dt < 0) throw new RangeError(`Invalid dt: ${dt}`);
    if (dt === 0) return { nextState: s, events: [] };
    return { nextState: solve(s.t + dt, p), events: [], advancedTime: dt };
  },
  computeObservables: (s) => ({
    totalCurrentA: s.totalCurrentA,
    branch1CurrentA: s.branch1CurrentA,
    branch2CurrentA: s.branch2CurrentA,
    u1V: s.u1V,
    u2V: s.u2V,
    // Keep observables finite while explicitly encoding open/short state so
    // consumers never mistake 0 for a real finite open-circuit resistance.
    reqOhm: s.reqDefined && s.reqOhm !== null && Number.isFinite(s.reqOhm) ? s.reqOhm : 0,
    reqDefined: s.reqDefined ? 1 : 0,
    circuitModeCode: s.circuitMode === 'open' ? 0 : s.circuitMode === 'short' ? 2 : 1,
    switchClosed: s.switchClosed ? 1 : 0,
    shortCircuit: s.shortCircuit ? 1 : 0,
  }),
  checkInvariants: (s): InvariantReport[] => {
    if (!s.switchClosed) {
      const err = Math.abs(s.totalCurrentA) + Math.abs(s.branch1CurrentA) + Math.abs(s.branch2CurrentA);
      return [{ name: '开关断开零电流验证', unit: 'A', measuredError: err, tolerance: 1e-12, passed: err < 1e-12 }];
    }
    if (s.shortCircuit) {
      return [{ name: '理想电源短路显式保护', unit: 'flag', measuredError: 0, tolerance: 0, passed: true }];
    }
    if (s.topology === 'series') {
      const iErr = Math.abs(s.branch1CurrentA - s.totalCurrentA) + Math.abs(s.branch2CurrentA - s.totalCurrentA);
      const uErr = Math.abs(s.u1V + s.u2V - s.emfV);
      return [
        { name: '串联电流相等 |I₁-I|+|I₂-I|', unit: 'A', measuredError: iErr, tolerance: 1e-12, passed: iErr < 1e-12 },
        { name: '串联分压之和 |U₁+U₂-E|', unit: 'V', measuredError: uErr, tolerance: 1e-12, passed: uErr < 1e-12 },
      ];
    }
    const kclErr = Math.abs(s.branch1CurrentA + s.branch2CurrentA - s.totalCurrentA);
    const kvlErr = Math.abs(s.u1V - s.emfV) + Math.abs(s.u2V - s.emfV);
    return [
      { name: '并联 KCL 支路之和 |I₁+I₂-I|', unit: 'A', measuredError: kclErr, tolerance: 1e-12, passed: kclErr < 1e-12 },
      { name: '并联各支路等压 |U₁-E|+|U₂-E|', unit: 'V', measuredError: kvlErr, tolerance: 1e-12, passed: kvlErr < 1e-12 },
    ];
  },
};
