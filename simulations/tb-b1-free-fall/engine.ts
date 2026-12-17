import { bisectEvent } from '@physforge/physics-core';
import type { InvariantReport, PhysicsEvent, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type FreeFallMode = 'newton-tube' | 'vertical-throw';

export interface FreeFallParams extends Record<string, number | boolean | string> {
  mode: FreeFallMode;
  /** 是否抽真空（true=无空气阻力，false=含空气阻力） */
  vacuumMode: boolean;
  /** 牛顿管/下落初始高度 H (m) */
  dropHeightM: number;
  /** 竖直上抛初速度 v₀ (m/s) */
  v0: number;
  /** 重力加速度 g (m/s²) */
  gravityG: number;
}

export interface StrobeSnapshot {
  readonly t: number;
  readonly yBall: number;
  readonly yFeather: number;
}

export interface FreeFallState {
  t: number;
  yBall: number;
  vBall: number;
  aBall: number;
  ballLanded: boolean;
  ballLandTime: number;
  yFeather: number;
  vFeather: number;
  aFeather: number;
  featherLanded: boolean;
  featherLandTime: number;
  maxHeightReached: number;
  apexTime: number;
  nextStrobeIndex: number;
  strobes: readonly StrobeSnapshot[];
}

const GAMMA_BALL_AIR = 0.02;
const GAMMA_FEATHER_AIR = 1.65;
const GAMMA_THROW_AIR = 0.14;
const STROBE_DT = 0.2;
const MAX_STROBES = 36;

function bodyAccel(v: number, landed: boolean, gamma: number, g: number): number {
  if (landed) return 0;
  return -g - gamma * v;
}

function advanceSingle(
  y: number,
  v: number,
  landed: boolean,
  gamma: number,
  g: number,
  dt: number
): { y: number; v: number; a: number } {
  if (landed || dt <= 0) {
    return { y, v, a: landed ? 0 : bodyAccel(v, false, gamma, g) };
  }
  if (gamma === 0) {
    const yNext = y + v * dt - 0.5 * g * dt * dt;
    const vNext = v - g * dt;
    return { y: yNext, v: vNext, a: -g };
  }
  // RK4 integration for f = -m * gamma * v
  const k1y = v;
  const k1v = -g - gamma * v;
  const v2 = v + 0.5 * dt * k1v;
  const k2y = v2;
  const k2v = -g - gamma * v2;
  const v3 = v + 0.5 * dt * k2v;
  const k3y = v3;
  const k3v = -g - gamma * v3;
  const v4 = v + dt * k3v;
  const k4y = v4;
  const k4v = -g - gamma * v4;

  const yNext = y + (dt / 6) * (k1y + 2 * k2y + 2 * k3y + k4y);
  const vNext = v + (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
  return { y: yNext, v: vNext, a: -g - gamma * vNext };
}

function advanceBodies(state: FreeFallState, params: FreeFallParams, dt: number): FreeFallState {
  const g = Math.max(0.5, params.gravityG);
  const gammaBall = params.vacuumMode
    ? 0
    : params.mode === 'vertical-throw'
      ? GAMMA_THROW_AIR
      : GAMMA_BALL_AIR;
  const gammaFeather = params.vacuumMode ? 0 : GAMMA_FEATHER_AIR;

  const b = advanceSingle(state.yBall, state.vBall, state.ballLanded, gammaBall, g, dt);
  const f =
    params.mode === 'newton-tube'
      ? advanceSingle(state.yFeather, state.vFeather, state.featherLanded, gammaFeather, g, dt)
      : { y: b.y, v: b.v, a: b.a };

  return {
    ...state,
    t: state.t + dt,
    yBall: b.y,
    vBall: b.v,
    aBall: b.a,
    yFeather: f.y,
    vFeather: f.v,
    aFeather: f.a,
    maxHeightReached: Math.max(state.maxHeightReached, b.y),
  };
}

export const freeFallEngine: SimulationEngine<FreeFallParams, FreeFallState> = {
  createInitialState(params) {
    const g = Math.max(0.5, params.gravityG);
    if (params.mode === 'vertical-throw') {
      return {
        t: 0,
        yBall: 0,
        vBall: params.v0,
        aBall: params.v0 <= 0 ? 0 : -g,
        ballLanded: params.v0 <= 0,
        ballLandTime: 0,
        yFeather: 0,
        vFeather: params.v0,
        aFeather: 0,
        featherLanded: true,
        featherLandTime: 0,
        maxHeightReached: 0,
        apexTime: 0,
        nextStrobeIndex: 1,
        strobes: [{ t: 0, yBall: 0, yFeather: 0 }],
      };
    }

    const h0 = Math.max(0, params.dropHeightM);
    return {
      t: 0,
      yBall: h0,
      vBall: 0,
      aBall: -g,
      ballLanded: h0 <= 0,
      ballLandTime: 0,
      yFeather: h0,
      vFeather: 0,
      aFeather: -g,
      featherLanded: h0 <= 0,
      featherLandTime: 0,
      maxHeightReached: h0,
      apexTime: 0,
      nextStrobeIndex: 1,
      strobes: [{ t: 0, yBall: h0, yFeather: h0 }],
    };
  },

  step(state, params, dt): StepResult<FreeFallState> {
    if (dt <= 0) return { nextState: state, events: [] };
    const allDone =
      params.mode === 'vertical-throw' ? state.ballLanded : state.ballLanded && state.featherLanded;
    if (allDone) {
      return { nextState: { ...state, t: state.t + dt }, events: [], halt: true };
    }

    const events: PhysicsEvent[] = [];
    let cur = state;
    let remaining = dt;

    while (remaining > 1e-10) {
      const nextStrobeTime = cur.nextStrobeIndex * STROBE_DT;
      const dtToStrobe = nextStrobeTime - cur.t;
      const subDt = Math.min(remaining, dtToStrobe > 1e-9 ? dtToStrobe : remaining, 0.01);

      // 1. 检查竖直上抛最高点（vBall 从正跨负或恰好到达 0）
      let apexOffset = Number.POSITIVE_INFINITY;
      let apexBoundary: FreeFallState | null = null;
      if (params.mode === 'vertical-throw' && !cur.ballLanded && cur.vBall > 0) {
        const hitApex = bisectEvent(
          cur,
          cur.t,
          subDt,
          (s, stepDt) => advanceBodies(s, params, stepDt),
          (s) => s.vBall,
          { timeTolerance: 1e-8 }
        );
        if (hitApex) {
          apexOffset = hitApex.timeOffset;
          apexBoundary = hitApex.state;
        }
      }

      // 2. 检查铁球落地（yBall <= 0 且正在下落）
      let ballLandOffset = Number.POSITIVE_INFINITY;
      let ballLandBoundary: FreeFallState | null = null;
      if (!cur.ballLanded && (cur.yBall > 1e-9 || cur.vBall < 0)) {
        const hitBall = bisectEvent(
          cur,
          cur.t,
          subDt,
          (s, stepDt) => advanceBodies(s, params, stepDt),
          (s) => (s.t === cur.t && s.yBall <= 1e-9 && s.vBall > 0 ? 1e-9 : s.yBall),
          { timeTolerance: 1e-8 }
        );
        if (hitBall && hitBall.state.vBall < 0) {
          ballLandOffset = hitBall.timeOffset;
          ballLandBoundary = hitBall.state;
        }
      }

      // 3. 检查羽毛落地（牛顿管模式）
      let featherLandOffset = Number.POSITIVE_INFINITY;
      let featherLandBoundary: FreeFallState | null = null;
      if (params.mode === 'newton-tube' && !cur.featherLanded && (cur.yFeather > 1e-9 || cur.vFeather < 0)) {
        const hitFeather = bisectEvent(
          cur,
          cur.t,
          subDt,
          (s, stepDt) => advanceBodies(s, params, stepDt),
          (s) => s.yFeather,
          { timeTolerance: 1e-8 }
        );
        if (hitFeather) {
          featherLandOffset = hitFeather.timeOffset;
          featherLandBoundary = hitFeather.state;
        }
      }

      const earliestOffset = Math.min(apexOffset, ballLandOffset, featherLandOffset);
      if (Number.isFinite(earliestOffset) && earliestOffset <= subDt + 1e-9) {
        const simultaneousTol = 1e-7;
        const isApex = Math.abs(apexOffset - earliestOffset) <= simultaneousTol && apexBoundary !== null;
        const isBallLand = Math.abs(ballLandOffset - earliestOffset) <= simultaneousTol && ballLandBoundary !== null;
        const isFeatherLand =
          Math.abs(featherLandOffset - earliestOffset) <= simultaneousTol && featherLandBoundary !== null;

        if (isApex && apexBoundary) {
          cur = {
            ...apexBoundary,
            vBall: 0,
            apexTime: apexBoundary.t,
            maxHeightReached: Math.max(cur.maxHeightReached, apexBoundary.yBall),
          };
          events.push({
            id: `apex-${cur.t.toFixed(4)}`,
            time: cur.t,
            label: `到达最高点 H = ${cur.yBall.toFixed(2)} m`,
            position: { x: 0, y: cur.yBall },
            metrics: { maxHeight: cur.yBall },
          });
        } else {
          const baseBoundary = (isBallLand ? ballLandBoundary : featherLandBoundary)!;
          cur = { ...baseBoundary };
          if (isBallLand) {
            cur = {
              ...cur,
              yBall: 0,
              vBall: 0,
              aBall: 0,
              ballLanded: true,
              ballLandTime: cur.t,
              ...(params.mode === 'vertical-throw' ? { yFeather: 0, vFeather: 0, featherLanded: true } : {}),
            };
            events.push({
              id: `ball-land-${cur.t.toFixed(4)}`,
              time: cur.t,
              label: `铁球落地 t = ${cur.t.toFixed(2)} s`,
              position: { x: 0, y: 0 },
              metrics: { landTime: cur.t },
            });
          }
          if (isFeatherLand) {
            cur = {
              ...cur,
              yFeather: 0,
              vFeather: 0,
              aFeather: 0,
              featherLanded: true,
              featherLandTime: cur.t,
            };
            events.push({
              id: `feather-land-${cur.t.toFixed(4)}`,
              time: cur.t,
              label: `羽毛落地 t = ${cur.t.toFixed(2)} s`,
              position: { x: 0, y: 0 },
              metrics: { landTime: cur.t },
            });
          }
        }

        if (cur.t >= nextStrobeTime - 1e-8) {
          const nextStrobes =
            cur.strobes.length < MAX_STROBES
              ? [...cur.strobes, { t: nextStrobeTime, yBall: cur.yBall, yFeather: cur.yFeather }]
              : cur.strobes;
          cur = {
            ...cur,
            strobes: nextStrobes,
            nextStrobeIndex: cur.nextStrobeIndex + 1,
          };
        }

        remaining = Math.max(0, remaining - earliestOffset);
        if (
          (params.mode === 'vertical-throw' && cur.ballLanded) ||
          (params.mode === 'newton-tube' && cur.ballLanded && cur.featherLanded)
        ) {
          return {
            nextState: cur,
            events,
            advancedTime: cur.t - state.t,
            halt: true,
          };
        }
        continue;
      }

      cur = advanceBodies(cur, params, subDt);
      remaining -= subDt;

      if (cur.t >= nextStrobeTime - 1e-8) {
        const nextStrobes =
          cur.strobes.length < MAX_STROBES
            ? [...cur.strobes, { t: nextStrobeTime, yBall: cur.yBall, yFeather: cur.yFeather }]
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
    const theoreticalTime =
      params.mode === 'vertical-throw'
        ? (2 * Math.max(0, params.v0)) / g
        : Math.sqrt((2 * Math.max(0, params.dropHeightM)) / g);
    const theoreticalMaxH =
      params.mode === 'vertical-throw' ? (params.v0 * params.v0) / (2 * g) : params.dropHeightM;

    return {
      yBall: state.yBall,
      vBall: state.vBall,
      yFeather: state.yFeather,
      vFeather: state.vFeather,
      heightGap: Math.abs(state.yBall - state.yFeather),
      maxHeightReached: state.maxHeightReached,
      theoreticalTime,
      theoreticalMaxH,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    const g = Math.max(0.5, params.gravityG);
    if (params.mode === 'newton-tube' && params.vacuumMode) {
      const syncErr = Math.abs(state.yBall - state.yFeather) + Math.abs(state.vBall - state.vFeather);
      const expectedY = state.ballLanded ? 0 : Math.max(0, params.dropHeightM - 0.5 * g * state.t * state.t);
      const trajErr = Math.abs(state.yBall - expectedY);
      return [
        {
          name: '牛顿管抽真空双体同步性 |y_铁 - y_羽| = 0',
          measuredError: syncErr,
          tolerance: 1e-5,
          passed: syncErr < 1e-5,
          unit: 'm',
        },
        {
          name: '自由落体位移公式 y = H - ½gt²',
          measuredError: trajErr,
          tolerance: 1e-4,
          passed: trajErr < 1e-4,
          unit: 'm',
        },
      ];
    }

    if (params.mode === 'vertical-throw' && params.vacuumMode) {
      const e0 = 0.5 * params.v0 * params.v0;
      const eCur = state.ballLanded ? e0 : 0.5 * state.vBall * state.vBall + g * state.yBall;
      const eErr = Math.abs(eCur - e0);
      return [
        {
          name: '竖直上抛机械能守恒 ½v² + gy = ½v₀²',
          measuredError: eErr,
          tolerance: 1e-3,
          passed: eErr < 1e-3,
          unit: 'J/kg',
        },
      ];
    }

    // 有空气阻力情形：羽毛绝不快于铁球，且高度保持在 [0, H] 合理区间
    const lagOk = params.mode === 'newton-tube' ? state.yFeather >= state.yBall - 1e-5 : true;
    return [
      {
        name: '空气阻力下羽毛滞后及边界非负性',
        measuredError: lagOk ? 0 : Math.abs(state.yBall - state.yFeather),
        tolerance: 1e-5,
        passed: lagOk && state.yBall >= -1e-6 && state.yFeather >= -1e-6,
        unit: 'm',
      },
    ];
  },
};
