import { evaluatePulleySystem } from '@physforge/physics-core';
import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export interface PulleySystemParams extends Record<string, number | boolean | string> {
  supportingStrands: number;
  loadWeightN: number;
  movablePulleyWeightN: number;
  liftHeightM: number;
}

export interface PulleySystemState {
  t: number;
  pullForceN: number;
  ropePullDistanceM: number;
  usefulWorkJ: number;
  totalWorkJ: number;
  efficiency: number;
  liftHeightM: number;
}

function solve(t: number, p: PulleySystemParams): PulleySystemState {
  const n = Math.max(1, Math.min(4, Math.round(Number.isFinite(p.supportingStrands) ? p.supportingStrands : 2)));
  const G = Math.max(0, Number.isFinite(p.loadWeightN) ? p.loadWeightN : 100);
  const gMov = n === 1 ? 0 : Math.max(0, Number.isFinite(p.movablePulleyWeightN) ? p.movablePulleyWeightN : 0);
  const h = Math.max(0, Number.isFinite(p.liftHeightM) ? p.liftHeightM : 0.2);
  const res = evaluatePulleySystem({ loadWeightN: G, movablePulleyWeightN: gMov, supportingStrands: n, liftHeightM: h });
  return { t, liftHeightM: h, ...res };
}

export const pulleySystemEngine: SimulationEngine<PulleySystemParams, PulleySystemState> = {
  createInitialState: (p) => solve(0, p),
  step: (s, p, dt): StepResult<PulleySystemState> => {
    if (!Number.isFinite(dt) || dt < 0) throw new RangeError(`Invalid dt: ${dt}`);
    if (dt === 0) return { nextState: s, events: [] };
    return { nextState: solve(s.t + dt, p), events: [], advancedTime: dt };
  },
  computeObservables: (s) => ({
    pullForceN: s.pullForceN,
    ropePullDistanceM: s.ropePullDistanceM,
    usefulWorkJ: s.usefulWorkJ,
    totalWorkJ: s.totalWorkJ,
    efficiency: s.efficiency,
    liftHeightM: s.liftHeightM,
  }),
  checkInvariants: (s, _i, p): InvariantReport[] => {
    const n = Math.max(1, Math.min(4, Math.round(p.supportingStrands)));
    const err = Math.abs(s.ropePullDistanceM - n * s.liftHeightM);
    return [{ name: '绳长约束残差 |s - n·h|', unit: 'm', measuredError: err, tolerance: 1e-9, passed: err < 1e-9 }];
  },
};
