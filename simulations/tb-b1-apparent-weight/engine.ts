import type { InvariantReport, PhysicsEvent, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type ApparentWeightMode = 'constant-accel' | 'full-trip' | 'free-fall';

export interface ApparentWeightParams extends Record<string, number | boolean | string> {
  mode: ApparentWeightMode;
  /** 物体（人/重物）真实质量 m (kg) */
  massKg: number;
  /** 重力加速度 g (m/s²) */
  gravityG: number;
  /** 电梯设定加速度 a (m/s²)，向上为正 */
  accelA: number;
  /** 电梯初速度 v₀ (m/s)，向上为正 */
  v0: number;
  /** 三阶段全程模式：加速/匀速/减速各自持续时间 (s) */
  stageDurationS: number;
  /** 是否开启侧孔水瓶失重停喷演示 */
  showBottle: boolean;
}

export interface ApparentWeightState {
  t: number;
  /** 电梯轿厢竖直位移 y (m)，向上为正 */
  y: number;
  /** 电梯瞬时速度 v (m/s)，向上为正 */
  v: number;
  /** 电梯瞬时加速度 a (m/s²)，向上为正 */
  a: number;
  /** 台秤支持力 / 视重 N (N)，非负（单向接触） */
  normalForceN: number;
  /** 视重质量 N/g (kg) */
  apparentMassKg: number;
  /** 电梯内等效重力加速度 g_eff = max(0, g + a) (m/s²) */
  gEff: number;
  /** 侧孔水流水平射出速度 v_jet = sqrt(2 * g_eff * h_water) (m/s) */
  waterJetSpeed: number;
  /** 状态编码：1=超重，0=正常，-1=失重，-2=完全失重 */
  weightRegime: 1 | 0 | -1 | -2;
  /** 三阶段全程当前阶段：0=加速, 1=匀速, 2=减速, 3=停靠 */
  tripStage: 0 | 1 | 2 | 3;
}

const WATER_HEAD_M = 0.25;
const EPS = 1e-6;

function resolveAccelAndStage(
  t: number,
  params: ApparentWeightParams
): { a: number; tripStage: 0 | 1 | 2 | 3 } {
  if (params.mode === 'free-fall') {
    return { a: -params.gravityG, tripStage: 0 };
  }
  if (params.mode === 'full-trip') {
    const dur = Math.max(0.5, params.stageDurationS);
    const mag = Math.abs(params.accelA) < 0.1 ? 2.0 : params.accelA;
    if (t < dur - EPS) return { a: mag, tripStage: 0 };
    if (t < 2 * dur - EPS) return { a: 0, tripStage: 1 };
    if (t < 3 * dur - EPS) return { a: -mag, tripStage: 2 };
    return { a: 0, tripStage: 3 };
  }
  return { a: params.accelA, tripStage: 0 };
}

function classifyRegime(a: number, g: number): 1 | 0 | -1 | -2 {
  if (a <= -g + 1e-4) return -2;
  if (a > 1e-3) return 1;
  if (a < -1e-3) return -1;
  return 0;
}

function makeState(
  t: number,
  y: number,
  v: number,
  a: number,
  tripStage: 0 | 1 | 2 | 3,
  params: ApparentWeightParams
): ApparentWeightState {
  const g = Math.max(0.1, params.gravityG);
  const m = Math.max(0.5, params.massKg);
  const gEff = Math.max(0, g + a);
  const normalForceN = m * gEff;
  const apparentMassKg = normalForceN / g;
  const waterJetSpeed = Math.sqrt(2 * gEff * WATER_HEAD_M);
  return {
    t,
    y,
    v,
    a,
    normalForceN,
    apparentMassKg,
    gEff,
    waterJetSpeed,
    weightRegime: classifyRegime(a, g),
    tripStage,
  };
}

export const apparentWeightEngine: SimulationEngine<ApparentWeightParams, ApparentWeightState> = {
  createInitialState(params) {
    const vInit = params.mode === 'full-trip' ? 0 : params.v0;
    const { a, tripStage } = resolveAccelAndStage(0, params);
    return makeState(0, 0, vInit, a, tripStage, params);
  },

  step(state, params, dt): StepResult<ApparentWeightState> {
    if (dt <= 0) return { nextState: state, events: [] };

    const events: PhysicsEvent[] = [];
    const dur = Math.max(0.5, params.stageDurationS);

    if (params.mode === 'full-trip' && state.tripStage === 3) {
      return {
        nextState: makeState(state.t + dt, state.y, 0, 0, 3, params),
        events: [],
        halt: true,
      };
    }

    // 分段精确步进：在三阶段切换点自动截断，避免加速度跨段模糊
    let tCur = state.t;
    let yCur = state.y;
    let vCur = state.v;
    let remaining = dt;

    while (remaining > 1e-9) {
      const { a, tripStage } = resolveAccelAndStage(tCur, params);
      if (params.mode === 'full-trip' && tripStage === 3) {
        vCur = 0;
        tCur += remaining;
        remaining = 0;
        break;
      }

      let subDt = remaining;
      let boundaryHit: 1 | 2 | 3 | null = null;
      if (params.mode === 'full-trip') {
        const nextBoundary = (tripStage + 1) * dur;
        if (tCur + subDt >= nextBoundary - EPS) {
          subDt = Math.max(0, nextBoundary - tCur);
          boundaryHit = (tripStage + 1) as 1 | 2 | 3;
        }
      }

      yCur += vCur * subDt + 0.5 * a * subDt * subDt;
      vCur += a * subDt;
      tCur += subDt;
      remaining -= subDt;

      if (boundaryHit === 1) {
        events.push({
          id: `trip-cruise-${tCur.toFixed(3)}`,
          time: tCur,
          label: '切换为匀速巡航（视重恢复等于实重）',
        });
      } else if (boundaryHit === 2) {
        events.push({
          id: `trip-brake-${tCur.toFixed(3)}`,
          time: tCur,
          label: '进入减速制动（超重/失重状态反转）',
        });
      } else if (boundaryHit === 3) {
        vCur = 0;
        events.push({
          id: `trip-stop-${tCur.toFixed(3)}`,
          time: tCur,
          label: '电梯平稳停靠目标楼层',
        });
        return {
          nextState: makeState(tCur, yCur, 0, 0, 3, params),
          events,
          advancedTime: tCur - state.t,
          halt: true,
        };
      }
      if (subDt === 0) break;
    }

    const finalPhase = resolveAccelAndStage(tCur, params);
    return {
      nextState: makeState(tCur, yCur, vCur, finalPhase.a, finalPhase.tripStage, params),
      events,
    };
  },

  computeObservables(state, params) {
    const trueWeightN = params.massKg * params.gravityG;
    return {
      y: state.y,
      v: state.v,
      a: state.a,
      normalForceN: state.normalForceN,
      trueWeightN,
      apparentMassKg: state.apparentMassKg,
      deltaWeightN: state.normalForceN - trueWeightN,
      gEff: state.gEff,
      waterJetSpeed: state.waterJetSpeed,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    const expectedN = params.massKg * Math.max(0, params.gravityG + state.a);
    const err = Math.abs(state.normalForceN - expectedN);
    const freeFallZero = params.mode !== 'free-fall' || state.normalForceN <= 1e-6;
    return [
      {
        name: '牛顿第二定律支持力自洽 N = m·max(0, g + a)',
        measuredError: err,
        tolerance: 1e-5,
        passed: err < 1e-5,
        unit: 'N',
      },
      {
        name: '单向接触非负与完全失重判据',
        measuredError: params.mode === 'free-fall' ? Math.abs(state.normalForceN) : Math.max(0, -state.normalForceN),
        tolerance: 1e-6,
        passed: state.normalForceN >= -1e-9 && freeFallZero,
        unit: 'N',
      },
    ];
  },
};
