import { bisectEvent } from '@physforge/physics-core';
import type { InvariantReport, PhysicsEvent, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type MotionCompositionMode = 'wax-block' | 'river-boat';

export interface MotionCompositionParams extends Record<string, number | boolean | string> {
  mode: MotionCompositionMode;
  /** 玻璃管水平初速度 v_x / 河水流速 v_w (m/s) */
  vx: number;
  /** 玻璃管水平加速度 a_x (m/s²) */
  ax: number;
  /** 蜡块竖直匀速 v_y / 小船静水速 v_b (m/s) */
  vy: number;
  /** 船头与下游河岸夹角 θ (°) */
  boatHeadingDeg: number;
  /** 河宽 d (m) */
  riverWidthM: number;
}

export interface TrailPt {
  readonly x: number;
  readonly y: number;
}

export interface MotionCompositionState {
  t: number;
  x: number;
  y: number;
  vxCur: number;
  vyCur: number;
  axCur: number;
  crossedBank: boolean;
  crossTimeS: number;
  trail: readonly TrailPt[];
}

const MAX_TRAIL = 400;

function appendTrail(trail: readonly TrailPt[], x: number, y: number): readonly TrailPt[] {
  const last = trail[trail.length - 1];
  if (last && Math.hypot(x - last.x, y - last.y) < 0.08) return trail;
  if (trail.length >= MAX_TRAIL) {
    // 永不裁切起点 (0,0)，刷新末点
    return [...trail.slice(0, MAX_TRAIL - 1), { x, y }];
  }
  return [...trail, { x, y }];
}

function advanceContinuous(
  state: MotionCompositionState,
  params: MotionCompositionParams,
  dt: number
): MotionCompositionState {
  if (params.mode === 'river-boat') {
    const rad = (params.boatHeadingDeg * Math.PI) / 180;
    const vxRes = params.vx + params.vy * Math.cos(rad);
    const vyRes = Math.max(0.05, params.vy * Math.sin(rad));
    const xNext = state.x + vxRes * dt;
    const yNext = state.y + vyRes * dt;
    return {
      ...state,
      t: state.t + dt,
      x: xNext,
      y: yNext,
      vxCur: vxRes,
      vyCur: vyRes,
      axCur: 0,
      trail: appendTrail(state.trail, xNext, yNext),
    };
  }

  const xNext = state.x + state.vxCur * dt + 0.5 * params.ax * dt * dt;
  const vxNext = state.vxCur + params.ax * dt;
  const yNext = state.y + params.vy * dt;
  return {
    ...state,
    t: state.t + dt,
    x: xNext,
    y: yNext,
    vxCur: vxNext,
    vyCur: params.vy,
    axCur: params.ax,
    trail: appendTrail(state.trail, xNext, yNext),
  };
}

export const motionCompositionEngine: SimulationEngine<MotionCompositionParams, MotionCompositionState> = {
  createInitialState(params) {
    if (params.mode === 'river-boat') {
      const rad = (params.boatHeadingDeg * Math.PI) / 180;
      const vxRes = params.vx + params.vy * Math.cos(rad);
      const vyRes = Math.max(0.05, params.vy * Math.sin(rad));
      return {
        t: 0,
        x: 0,
        y: 0,
        vxCur: vxRes,
        vyCur: vyRes,
        axCur: 0,
        crossedBank: false,
        crossTimeS: 0,
        trail: [{ x: 0, y: 0 }],
      };
    }

    return {
      t: 0,
      x: 0,
      y: 0,
      vxCur: params.vx,
      vyCur: params.vy,
      axCur: params.ax,
      crossedBank: false,
      crossTimeS: 0,
      trail: [{ x: 0, y: 0 }],
    };
  },

  step(state, params, dt): StepResult<MotionCompositionState> {
    if (dt <= 0) return { nextState: state, events: [] };
    if (params.mode === 'river-boat' && state.crossedBank) {
      return { nextState: { ...state, t: state.t + dt }, events: [], halt: true };
    }

    if (params.mode === 'river-boat') {
      const targetY = Math.max(5, params.riverWidthM);
      const hit = bisectEvent(
        state,
        state.t,
        dt,
        (s, d) => advanceContinuous(s, params, d),
        (s) => s.y - targetY,
        { timeTolerance: 1e-8 }
      );
      if (hit) {
        const boundary: MotionCompositionState = {
          ...hit.state,
          y: targetY,
          crossedBank: true,
          crossTimeS: hit.time,
          trail: appendTrail(state.trail, hit.state.x, targetY),
        };
        const events: PhysicsEvent[] = [
          {
            id: `cross-bank-${hit.time.toFixed(4)}`,
            time: hit.time,
            label: `到达对岸（渡河时间 ${hit.time.toFixed(2)} s，下游漂移 ${boundary.x.toFixed(2)} m）`,
            position: { x: boundary.x, y: targetY },
            metrics: { crossTimeS: hit.time, driftM: boundary.x },
          },
        ];
        return {
          nextState: boundary,
          events,
          advancedTime: hit.timeOffset,
          halt: true,
        };
      }
    }

    return {
      nextState: advanceContinuous(state, params, dt),
      events: [],
    };
  },

  computeObservables(state, params) {
    const speed = Math.hypot(state.vxCur, state.vyCur);
    const rad = (params.boatHeadingDeg * Math.PI) / 180;
    const minCrossTimeS = params.riverWidthM / Math.max(0.1, params.vy);
    const vyCross = Math.max(0.05, params.vy * Math.sin(rad));
    const theoreticalCrossTimeS = params.riverWidthM / vyCross;
    return {
      x: state.x,
      y: state.y,
      vx: state.vxCur,
      vy: state.vyCur,
      speed,
      ax: state.axCur,
      minCrossTimeS,
      theoreticalCrossTimeS,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    if (params.mode === 'river-boat') {
      const rad = (params.boatHeadingDeg * Math.PI) / 180;
      const expVx = params.vx + params.vy * Math.cos(rad);
      const expVy = Math.max(0.05, params.vy * Math.sin(rad));
      const velErr = Math.hypot(state.vxCur - expVx, state.vyCur - expVy);
      const posErr = Math.hypot(state.x - expVx * state.t, state.y - expVy * state.t);
      return [
        {
          name: '小船渡河矢量合成法则 v_合 = v_水 + v_船',
          measuredError: Math.max(velErr, posErr),
          tolerance: 1e-4,
          passed: velErr < 1e-5 && posErr < 1e-4,
          unit: 'm',
        },
      ];
    }

    const expX = params.vx * state.t + 0.5 * params.ax * state.t * state.t;
    const expY = params.vy * state.t;
    const posErr = Math.hypot(state.x - expX, state.y - expY);
    return [
      {
        name: '运动的独立性与等时性（x = v_x t + ½a_x t², y = v_y t）',
        measuredError: posErr,
        tolerance: 1e-4,
        passed: posErr < 1e-4,
        unit: 'm',
      },
    ];
  },
};
