import type { InvariantReport, PhysicsEvent, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export interface KinematicsGraphsParams extends Record<string, number | boolean | string> {
  /** 初速度 v₀ (m/s) */
  v0: number;
  /** 加速度 a (m/s²) */
  accelA: number;
  /** 打点周期 T (s) */
  tickIntervalS: number;
  /** 减速至零是否刹车锁止 */
  brakeStop: boolean;
}

export interface TapeDot {
  readonly index: number;
  readonly t: number;
  readonly x: number;
  readonly v: number;
}

export interface KinematicsGraphsState {
  t: number;
  x: number;
  v: number;
  a: number;
  stopped: boolean;
  totalDistance: number;
  nextTickIndex: number;
  dots: readonly TapeDot[];
}

const MAX_DOTS = 240;
const EPS = 1e-9;

function effectiveAccel(v: number, params: KinematicsGraphsParams, stopped: boolean): number {
  if (stopped) return 0;
  return params.accelA;
}

function appendDot(dots: readonly TapeDot[], dot: TapeDot): readonly TapeDot[] {
  const next = [...dots, dot];
  return next.length > MAX_DOTS ? next.slice(next.length - MAX_DOTS) : next;
}

export const kinematicsGraphsEngine: SimulationEngine<KinematicsGraphsParams, KinematicsGraphsState> = {
  createInitialState(params) {
    return {
      t: 0,
      x: 0,
      v: params.v0,
      a: params.accelA,
      stopped: false,
      totalDistance: 0,
      nextTickIndex: 1,
      dots: [{ index: 0, t: 0, x: 0, v: params.v0 }],
    };
  },

  step(state, params, dt): StepResult<KinematicsGraphsState> {
    if (dt <= 0) return { nextState: state, events: [] };

    const events: PhysicsEvent[] = [];
    const tickT = Math.max(0.02, params.tickIntervalS);

    let tCur = state.t;
    let xCur = state.x;
    let vCur = state.v;
    let stopped = state.stopped;
    let totalDistance = state.totalDistance;
    let nextTickIndex = state.nextTickIndex;
    let dots = state.dots;
    let remaining = dt;

    while (remaining > 1e-10) {
      const aCur = effectiveAccel(vCur, params, stopped);

      // 计算到下一个打点时刻的剩余时间
      const nextTickTime = nextTickIndex * tickT;
      const dtToTick = Math.max(0, nextTickTime - tCur);

      // 检查是否在当前步内触发刹车锁止（v 与 a 异号且将跨过零点）
      let dtToStop = Number.POSITIVE_INFINITY;
      if (params.brakeStop && !stopped && Math.abs(vCur) > EPS && vCur * aCur < 0) {
        dtToStop = -vCur / aCur;
      }

      const subDt = Math.min(remaining, dtToTick > EPS ? dtToTick : remaining, dtToStop > EPS ? dtToStop : remaining);

      const xNext = xCur + vCur * subDt + 0.5 * aCur * subDt * subDt;
      const vNext = vCur + aCur * subDt;

      // 本小段内速度不改号，路程增量即位移绝对值
      totalDistance += Math.abs(xNext - xCur);
      xCur = xNext;
      vCur = vNext;
      tCur += subDt;
      remaining -= subDt;

      if (params.brakeStop && !stopped && Math.abs(dtToStop - subDt) <= 1e-8 && dtToStop <= remaining + subDt + 1e-8) {
        vCur = 0;
        stopped = true;
        events.push({
          id: `brake-stop-${tCur.toFixed(4)}`,
          time: tCur,
          label: '刹车减速至零并锁止（v = 0）',
          position: { x: xCur, y: 0 },
          metrics: { stopDistance: xCur, stopTime: tCur },
        });
      }

      if (tCur >= nextTickTime - 1e-8) {
        dots = appendDot(dots, {
          index: nextTickIndex,
          t: nextTickTime,
          x: xCur,
          v: vCur,
        });
        nextTickIndex += 1;
      }

      if (subDt <= 1e-11) break;
    }

    const finalA = effectiveAccel(vCur, params, stopped);
    return {
      nextState: {
        t: tCur,
        x: xCur,
        v: vCur,
        a: finalA,
        stopped,
        totalDistance,
        nextTickIndex,
        dots,
      },
      events,
    };
  },

  computeObservables(state, params) {
    const tickT = Math.max(0.02, params.tickIntervalS);
    const last = state.dots[state.dots.length - 1];
    const prev = state.dots.length >= 2 ? state.dots[state.dots.length - 2] : undefined;
    const prev2 = state.dots.length >= 3 ? state.dots[state.dots.length - 3] : undefined;
    const lastDeltaX = last && prev ? last.x - prev.x : 0;
    const prevDeltaX = prev && prev2 ? prev.x - prev2.x : 0;
    const deltaDeltaX = state.dots.length >= 3 ? lastDeltaX - prevDeltaX : state.a * tickT * tickT;
    return {
      x: state.x,
      v: state.v,
      a: state.a,
      totalDistance: state.totalDistance,
      lastDeltaX,
      deltaDeltaX,
      theoreticalDeltaDeltaX: state.a * tickT * tickT,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    if (state.stopped) {
      const maxStopDist = Math.abs(params.accelA) > 1e-6 ? (params.v0 * params.v0) / (2 * Math.abs(params.accelA)) : 0;
      const stopErr = Math.abs(state.v) + Math.max(0, Math.abs(state.x) - maxStopDist - 1e-4);
      return [
        {
          name: '刹车锁止态零速度与最大位移上界',
          measuredError: stopErr,
          tolerance: 1e-4,
          passed: stopErr < 1e-4,
          unit: 'm/s',
        },
      ];
    }

    const expectedV = params.v0 + params.accelA * state.t;
    const expectedX = params.v0 * state.t + 0.5 * params.accelA * state.t * state.t;
    const vErr = Math.abs(state.v - expectedV);
    const xErr = Math.abs(state.x - expectedX);
    const vSqErr = Math.abs(state.v * state.v - params.v0 * params.v0 - 2 * params.accelA * state.x);
    return [
      {
        name: '匀变速速度公式 v = v₀ + at',
        measuredError: vErr,
        tolerance: 1e-5,
        passed: vErr < 1e-5,
        unit: 'm/s',
      },
      {
        name: '匀变速位移与速度位移公式 x = v₀t + ½at²',
        measuredError: Math.max(xErr, vSqErr * 0.05),
        tolerance: 1e-4,
        passed: xErr < 1e-4 && vSqErr < 1e-3,
        unit: 'm',
      },
    ];
  },
};
