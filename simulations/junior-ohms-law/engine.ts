import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export interface IuSample {
  readonly u: number;
  readonly i: number;
}

export interface IuGroup {
  readonly rOhm: number;
  readonly slopeAperV: number;
  readonly samples: readonly IuSample[];
}

export interface JuniorOhmsLawParams extends Record<string, number | boolean | string> {
  resistanceOhm: number;
  voltageV: number;
  sampleInit: 'seeded-4pts' | 'blank';
}

export interface JuniorOhmsLawState {
  t: number;
  activeResistanceOhm: number;
  voltageV: number;
  currentA: number;
  shortCircuit: boolean;
  theoreticalSlopeAperV: number;
  fitSlopeAperV: number | null;
  samples: readonly IuSample[];
  archivedGroups: readonly IuGroup[];
}

function fitOriginSlope(samples: readonly IuSample[]): number | null {
  let num = 0;
  let den = 0;
  for (const pt of samples) {
    num += pt.u * pt.i;
    den += pt.u * pt.u;
  }
  return den > 1e-12 ? num / den : null;
}

function evaluateCurrent(u: number, r: number): { currentA: number; shortCircuit: boolean; slope: number } {
  if (r <= 1e-9) {
    return { currentA: 0, shortCircuit: true, slope: 0 };
  }
  return { currentA: u / r, shortCircuit: false, slope: 1 / r };
}

function makeSeededSamples(r: number): IuSample[] {
  if (r <= 1e-9) return [];
  return [1, 2, 3, 4].map((u) => ({ u, i: u / r }));
}

function syncGroup(state: JuniorOhmsLawState, params: JuniorOhmsLawParams, nextT: number): JuniorOhmsLawState {
  const r = Math.max(0, Number.isFinite(params.resistanceOhm) ? params.resistanceOhm : 10);
  const u = Math.max(0, Math.min(12, Number.isFinite(params.voltageV) ? params.voltageV : 3));
  const { currentA, shortCircuit, slope } = evaluateCurrent(u, r);

  if (Math.abs(r - state.activeResistanceOhm) > 1e-9) {
    // Archive old group separately so different resistances NEVER mix in one linear fit
    const nextArchived =
      state.samples.length > 0 && state.activeResistanceOhm > 1e-9
        ? [
            ...state.archivedGroups.slice(-2),
            {
              rOhm: state.activeResistanceOhm,
              slopeAperV: fitOriginSlope(state.samples) ?? 1 / state.activeResistanceOhm,
              samples: state.samples,
            },
          ]
        : state.archivedGroups;
    return {
      t: nextT,
      activeResistanceOhm: r,
      voltageV: u,
      currentA,
      shortCircuit,
      theoreticalSlopeAperV: slope,
      fitSlopeAperV: null,
      samples: [],
      archivedGroups: nextArchived,
    };
  }

  return {
    ...state,
    t: nextT,
    voltageV: u,
    currentA,
    shortCircuit,
    theoreticalSlopeAperV: slope,
    fitSlopeAperV: fitOriginSlope(state.samples),
  };
}

export function createInitialState(params: JuniorOhmsLawParams): JuniorOhmsLawState {
  const r = Math.max(0, Number.isFinite(params.resistanceOhm) ? params.resistanceOhm : 10);
  const u = Math.max(0, Math.min(12, Number.isFinite(params.voltageV) ? params.voltageV : 3));
  const { currentA, shortCircuit, slope } = evaluateCurrent(u, r);
  const samples = params.sampleInit === 'blank' ? [] : makeSeededSamples(r);
  return {
    t: 0,
    activeResistanceOhm: r,
    voltageV: u,
    currentA,
    shortCircuit,
    theoreticalSlopeAperV: slope,
    fitSlopeAperV: fitOriginSlope(samples),
    samples,
    archivedGroups: [],
  };
}

export function applyOhmsLawAction(
  state: JuniorOhmsLawState,
  params: JuniorOhmsLawParams,
  actionId: string
): JuniorOhmsLawState {
  const synced = syncGroup(state, params, state.t);
  if (actionId === 'clear-samples') {
    return { ...synced, samples: [], archivedGroups: [], fitSlopeAperV: null };
  }
  if (actionId === 'record-sample') {
    if (synced.shortCircuit) return synced;
    const exists = synced.samples.some((pt) => Math.abs(pt.u - synced.voltageV) < 1e-6);
    const nextSamples = exists
      ? synced.samples
      : [...synced.samples, { u: synced.voltageV, i: synced.currentA }].sort((a, b) => a.u - b.u);
    return {
      ...synced,
      samples: nextSamples,
      fitSlopeAperV: fitOriginSlope(nextSamples),
    };
  }
  return synced;
}

export const juniorOhmsLawEngine: SimulationEngine<JuniorOhmsLawParams, JuniorOhmsLawState> = {
  createInitialState,
  step: (s, p, dt): StepResult<JuniorOhmsLawState> => {
    if (!Number.isFinite(dt) || dt < 0) throw new RangeError(`Invalid dt: ${dt}`);
    if (dt === 0) return { nextState: syncGroup(s, p, s.t), events: [] };
    return { nextState: syncGroup(s, p, s.t + dt), events: [], advancedTime: dt };
  },
  computeObservables: (s) => ({
    voltageV: s.voltageV,
    resistanceOhm: s.activeResistanceOhm,
    currentA: s.currentA,
    slopeAperV: s.theoreticalSlopeAperV,
    fitSlopeAperV: s.fitSlopeAperV ?? 0,
    sampleCount: s.samples.length,
    groupCount: s.archivedGroups.length + (s.samples.length > 0 ? 1 : 0),
    shortCircuit: s.shortCircuit ? 1 : 0,
  }),
  checkInvariants: (s): InvariantReport[] => {
    if (s.shortCircuit) {
      return [{ name: '零阻值短路显式保护', unit: 'flag', measuredError: 0, tolerance: 0, passed: true }];
    }
    const ohmErr = Math.abs(s.currentA * s.activeResistanceOhm - s.voltageV);
    const fitErr = s.fitSlopeAperV !== null ? Math.abs(s.fitSlopeAperV - 1 / s.activeResistanceOhm) : 0;
    return [
      { name: '欧姆定律残差 |IR - U|', unit: 'V', measuredError: ohmErr, tolerance: 1e-12, passed: ohmErr < 1e-12 },
      { name: '活动组 I-U 拟合斜率残差 |k - 1/R|', unit: 'A/V', measuredError: fitErr, tolerance: 1e-9, passed: fitErr < 1e-9 },
    ];
  },
};
