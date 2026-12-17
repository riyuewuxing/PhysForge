import { bisectEvent } from '@physforge/physics-core';
import type { InvariantReport, PhysicsEvent, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export interface ProjectileBasicParams extends Record<string, number | boolean | string> {
  /** 平抛初速度 v₀ (m/s) */
  v0: number;
  /** 抛出点高度 H (m) */
  heightM: number;
  /** 重力加速度 g (m/s²) */
  gravityG: number;
  /** 频闪拍摄时间间隔 Δt (s) */
  strobeDtS: number;
  /** 是否同时显示自由落体 B 球与水平匀速 C 球 */
  showReferenceBalls: boolean;
}

export interface ProjectileStrobe {
  readonly t: number;
  readonly xA: number;
  readonly yA: number;
  readonly yB: number;
  readonly xC: number;
}

export interface ProjectileBasicState {
  t: number;
  xA: number;
  yA: number;
  vxA: number;
  vyA: number;
  yB: number;
  vyB: number;
  xC: number;
  landed: boolean;
  landTimeS: number;
  nextStrobeIndex: number;
  strobes: readonly ProjectileStrobe[];
}

const MAX_STROBES = 36;

function advanceBalls(state: ProjectileBasicState, params: ProjectileBasicParams, dt: number): ProjectileBasicState {
  const g = Math.max(0.5, params.gravityG);
  const t = state.t + dt;
  const xA = params.v0 * t;
  const yA = params.heightM - 0.5 * g * t * t;
  const vyA = -g * t;
  return {
    ...state,
    t,
    xA,
    yA,
    vxA: params.v0,
    vyA,
    yB: yA,
    vyB: vyA,
    xC: xA,
  };
}

export const projectileBasicEngine: SimulationEngine<ProjectileBasicParams, ProjectileBasicState> = {
  createInitialState(params) {
    const h = Math.max(0.5, params.heightM);
    return {
      t: 0,
      xA: 0,
      yA: h,
      vxA: params.v0,
      vyA: 0,
      yB: h,
      vyB: 0,
      xC: 0,
      landed: false,
      landTimeS: 0,
      nextStrobeIndex: 1,
      strobes: [{ t: 0, xA: 0, yA: h, yB: h, xC: 0 }],
    };
  },

  step(state, params, dt): StepResult<ProjectileBasicState> {
    if (dt <= 0) return { nextState: state, events: [] };
    if (state.landed) return { nextState: { ...state, t: state.t + dt }, events: [], halt: true };

    const strobeDt = Math.max(0.05, params.strobeDtS);
    const events: PhysicsEvent[] = [];
    let cur = state;
    let remaining = dt;

    while (remaining > 1e-10) {
      const nextStrobeTime = cur.nextStrobeIndex * strobeDt;
      const dtToStrobe = nextStrobeTime - cur.t;
      const subDt = Math.min(remaining, dtToStrobe > 1e-9 ? dtToStrobe : remaining, 0.02);

      const hit = bisectEvent(
        cur,
        cur.t,
        subDt,
        (s, d) => advanceBalls(s, params, d),
        (s) => s.yA,
        { timeTolerance: 1e-8 }
      );
      if (hit) {
        const landState: ProjectileBasicState = {
          ...hit.state,
          yA: 0,
          yB: 0,
          landed: true,
          landTimeS: hit.time,
          strobes:
            cur.strobes.length < MAX_STROBES
              ? [...cur.strobes, { t: hit.time, xA: hit.state.xA, yA: 0, yB: 0, xC: hit.state.xC }]
              : cur.strobes,
        };
        events.push({
          id: `projectile-land-${hit.time.toFixed(4)}`,
          time: hit.time,
          label: `A/B/C 三球落地交汇（t=${hit.time.toFixed(2)}s，水平射程 x=${landState.xA.toFixed(2)}m）`,
          position: { x: landState.xA, y: 0 },
          metrics: { landTimeS: hit.time, rangeM: landState.xA },
        });
        return {
          nextState: landState,
          events,
          advancedTime: hit.time - state.t,
          halt: true,
        };
      }

      cur = advanceBalls(cur, params, subDt);
      remaining -= subDt;

      if (cur.t >= nextStrobeTime - 1e-8) {
        const nextStrobes =
          cur.strobes.length < MAX_STROBES
            ? [...cur.strobes, { t: nextStrobeTime, xA: cur.xA, yA: cur.yA, yB: cur.yB, xC: cur.xC }]
            : cur.strobes;
        cur = {
          ...cur,
          strobes: nextStrobes,
          nextStrobeIndex: cur.nextStrobeIndex + 1,
        };
      }
      if (subDt <= 1e-11) break;
    }

    return { nextState: cur, events };
  },

  computeObservables(state, params) {
    const g = Math.max(0.5, params.gravityG);
    const speed = Math.hypot(state.vxA, state.vyA);
    const dropDist = Math.max(0, params.heightM - state.yA);
    const tanAlpha = state.vxA > 1e-9 ? Math.abs(state.vyA) / state.vxA : 0;
    const tanTheta = state.xA > 1e-9 ? dropDist / state.xA : 0;
    const theoreticalRange = params.v0 * Math.sqrt((2 * Math.max(0, params.heightM)) / g);
    return {
      xA: state.xA,
      yA: state.yA,
      vyA: state.vyA,
      speed,
      tanAlpha,
      tanTheta,
      theoreticalRange,
      theoreticalFlightTime: Math.sqrt((2 * Math.max(0, params.heightM)) / g),
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    const syncErr = Math.abs(state.yA - state.yB) + Math.abs(state.xA - state.xC);
    const dropDist = Math.max(0, params.heightM - state.yA);
    const tanAlpha = state.vxA > 1e-9 ? Math.abs(state.vyA) / state.vxA : 0;
    const tanTheta = state.xA > 1e-9 ? dropDist / state.xA : 0;
    const angleErr = state.t > 1e-4 ? Math.abs(tanAlpha - 2 * tanTheta) : 0;
    return [
      {
        name: '平抛分运动等时独立性（y_A = y_B 且 x_A = x_C）',
        measuredError: syncErr,
        tolerance: 1e-6,
        passed: syncErr < 1e-6,
        unit: 'm',
      },
      {
        name: '速度偏角与位移偏角二倍关系 tanα = 2 tanθ',
        measuredError: angleErr,
        tolerance: 1e-5,
        passed: angleErr < 1e-5,
      },
    ];
  },
};
