import { bisectEvent } from '@physforge/physics-core';
import type { InvariantReport, PhysicsEvent, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type GalileoInclineMode = 'galileo-incline' | 'action-reaction';

export interface GalileoInclineParams extends Record<string, number | boolean | string> {
  mode: GalileoInclineMode;
  /** 右侧斜面倾角 β (°)，0° 表示放平至水平面 */
  rightAngleDeg: number;
  /** 轨道动摩擦因数 μ */
  frictionMu: number;
  /** 左斜面释放高度 h₀ (m) */
  releaseHeightM: number;
  /** 牛顿第三定律双车质量比 m_B / m_A */
  massRatio: number;
}

export interface GalileoInclineState {
  t: number;
  /** 沿折线轨道的弧长位置 s (m)，s < 0 在左斜面，s >= 0 在右斜面/水平面 */
  s: number;
  /** 沿轨道切向速度 v (m/s) */
  v: number;
  /** 小球当前竖直高度 y (m) */
  y: number;
  /** 小球当前水平位置 x (m) */
  x: number;
  /** 经过谷底后在右斜面到达过的最大高度 (m) */
  peakRightHeightM: number;
  /** 初始机械能 (J/kg) */
  initialEnergyPerKg: number;
  /** 是否已到达右斜面最高点或进入水平匀速阶段 */
  reachedRightApex: boolean;
  /** 牛三对拉模式：A 车位置与速度 */
  cartAX: number;
  cartAV: number;
  /** 牛三对拉模式：B 车位置与速度 */
  cartBX: number;
  cartBV: number;
  /** A 对 B 作用力 F_AB (N) */
  forceAB: number;
  /** B 对 A 反作用力 F_BA (N) */
  forceBA: number;
}

const G = 9.8;
const LEFT_ANGLE_RAD = (35 * Math.PI) / 180;
const MASS_A_KG = 2.0;

function inclineCoords(s: number, rightRad: number): { x: number; y: number } {
  if (s < 0) {
    return {
      x: s * Math.cos(LEFT_ANGLE_RAD),
      y: -s * Math.sin(LEFT_ANGLE_RAD),
    };
  }
  return {
    x: s * Math.cos(rightRad),
    y: s * Math.sin(rightRad),
  };
}

function sideAccel(side: 'left' | 'right', v: number, params: GalileoInclineParams): number {
  const mu = Math.max(0, params.frictionMu);
  const rightRad = (clampDeg(params.rightAngleDeg) * Math.PI) / 180;
  if (side === 'left') {
    const gTerm = G * Math.sin(LEFT_ANGLE_RAD);
    const fTerm = Math.abs(v) > 1e-8 ? Math.sign(v) * mu * G * Math.cos(LEFT_ANGLE_RAD) : mu * G * Math.cos(LEFT_ANGLE_RAD);
    return gTerm - fTerm;
  }
  const gTerm = -G * Math.sin(rightRad);
  if (Math.abs(v) <= 1e-8) {
    if (Math.sin(rightRad) <= mu * Math.cos(rightRad) + 1e-8) return 0;
    return gTerm + mu * G * Math.cos(rightRad);
  }
  return gTerm - Math.sign(v) * mu * G * Math.cos(rightRad);
}

function clampDeg(deg: number): number {
  return Math.max(0, Math.min(45, deg));
}

function advanceOnSide(
  state: GalileoInclineState,
  params: GalileoInclineParams,
  dt: number,
  side: 'left' | 'right'
): GalileoInclineState {
  const rightRad = (clampDeg(params.rightAngleDeg) * Math.PI) / 180;
  const a = sideAccel(side, state.v, params);
  const s = state.s + state.v * dt + 0.5 * a * dt * dt;
  const v = state.v + a * dt;
  const pos = s < 0 ? { x: s * Math.cos(LEFT_ANGLE_RAD), y: -s * Math.sin(LEFT_ANGLE_RAD) } : inclineCoords(s, rightRad);
  return {
    ...state,
    t: state.t + dt,
    s,
    v,
    x: pos.x,
    y: pos.y,
    peakRightHeightM: s >= 0 ? Math.max(state.peakRightHeightM, pos.y) : state.peakRightHeightM,
  };
}

function advanceInclineContinuous(state: GalileoInclineState, params: GalileoInclineParams, dt: number): GalileoInclineState {
  const side: 'left' | 'right' = state.s < 0 || (state.s === 0 && state.v < 0) ? 'left' : 'right';
  return advanceOnSide(state, params, dt, side);
}

function sensorForceAt(t: number): number {
  return 12 * Math.sin(2.4 * t) + 5 * Math.sin(4.8 * t);
}

function advanceActionReaction(state: GalileoInclineState, params: GalileoInclineParams, dt: number): GalileoInclineState {
  const mA = MASS_A_KG;
  const mB = MASS_A_KG * Math.max(0.5, params.massRatio);
  let t = state.t;
  let xA = state.cartAX;
  let vA = state.cartAV;
  let xB = state.cartBX;
  let vB = state.cartBV;

  const sub = Math.max(1, Math.ceil(dt / 0.002));
  const h = dt / sub;
  for (let i = 0; i < sub; i++) {
    const f1 = sensorForceAt(t);
    const k1vA = -f1 / mA;
    const k1vB = f1 / mB;

    const f2 = sensorForceAt(t + 0.5 * h);
    const k2vA = -f2 / mA;
    const k2vB = f2 / mB;

    const f3 = f2;
    const k3vA = -f3 / mA;
    const k3vB = f3 / mB;

    const f4 = sensorForceAt(t + h);
    const k4vA = -f4 / mA;
    const k4vB = f4 / mB;

    xA += (h / 6) * (vA + 2 * (vA + 0.5 * h * k1vA) + 2 * (vA + 0.5 * h * k2vA) + (vA + h * k3vA));
    vA += (h / 6) * (k1vA + 2 * k2vA + 2 * k3vA + k4vA);
    xB += (h / 6) * (vB + 2 * (vB + 0.5 * h * k1vB) + 2 * (vB + 0.5 * h * k2vB) + (vB + h * k3vB));
    vB += (h / 6) * (k1vB + 2 * k2vB + 2 * k3vB + k4vB);
    t += h;
  }

  const fNow = sensorForceAt(t);
  return {
    ...state,
    t,
    cartAX: xA,
    cartAV: vA,
    cartBX: xB,
    cartBV: vB,
    forceAB: fNow,
    forceBA: -fNow,
  };
}

export const galileoInclineEngine: SimulationEngine<GalileoInclineParams, GalileoInclineState> = {
  createInitialState(params) {
    if (params.mode === 'action-reaction') {
      const f0 = sensorForceAt(0);
      return {
        t: 0,
        s: 0,
        v: 0,
        y: 0,
        x: 0,
        peakRightHeightM: 0,
        initialEnergyPerKg: 0,
        reachedRightApex: false,
        cartAX: -0.7,
        cartAV: 0,
        cartBX: 0.7,
        cartBV: 0,
        forceAB: f0,
        forceBA: -f0,
      };
    }

    const h0 = Math.max(0.5, params.releaseHeightM);
    const s0 = -h0 / Math.sin(LEFT_ANGLE_RAD);
    const pos = inclineCoords(s0, (clampDeg(params.rightAngleDeg) * Math.PI) / 180);
    return {
      t: 0,
      s: s0,
      v: 0,
      x: pos.x,
      y: pos.y,
      peakRightHeightM: 0,
      initialEnergyPerKg: G * h0,
      reachedRightApex: false,
      cartAX: -0.7,
      cartAV: 0,
      cartBX: 0.7,
      cartBV: 0,
      forceAB: 0,
      forceBA: 0,
    };
  },

  step(state, params, dt): StepResult<GalileoInclineState> {
    if (dt <= 0) return { nextState: state, events: [] };

    if (params.mode === 'action-reaction') {
      return {
        nextState: advanceActionReaction(state, params, dt),
        events: [],
      };
    }

    const events: PhysicsEvent[] = [];
    let cur = state;
    let remaining = dt;

    while (remaining > 1e-10) {
      const subDt = Math.min(remaining, 0.01);

      const curSide: 'left' | 'right' = cur.s < 0 || (cur.s === 0 && cur.v < 0) ? 'left' : 'right';

      // 1. 谷底折点 s = 0 精确二分捕获（仅使用当前侧斜坡方程，不跨斜率）
      let bendOffset = Number.POSITIVE_INFINITY;
      let bendState: GalileoInclineState | null = null;
      if ((cur.s < -1e-9 && cur.v > 0) || (cur.s > 1e-9 && cur.v < 0)) {
        const hitBend = bisectEvent(
          cur,
          cur.t,
          subDt,
          (s, d) => advanceOnSide(s, params, d, curSide),
          (s) => s.s,
          { timeTolerance: 1e-8 }
        );
        if (hitBend) {
          bendOffset = hitBend.timeOffset;
          bendState = hitBend.state;
        }
      }

      // 2. 速度归零最高点精确二分捕获
      let apexOffset = Number.POSITIVE_INFINITY;
      let apexState: GalileoInclineState | null = null;
      if (Math.abs(cur.v) > 1e-6 && ((cur.s >= 0 && cur.v > 0 && params.rightAngleDeg > 0) || (cur.s < 0 && cur.v < 0))) {
        const hitApex = bisectEvent(
          cur,
          cur.t,
          subDt,
          (s, d) => advanceOnSide(s, params, d, curSide),
          (s) => s.v,
          { timeTolerance: 1e-8 }
        );
        if (hitApex) {
          apexOffset = hitApex.timeOffset;
          apexState = hitApex.state;
        }
      }

      const earliest = Math.min(bendOffset, apexOffset);
      if (Number.isFinite(earliest) && earliest <= subDt + 1e-9) {
        if (bendOffset === earliest && bendState) {
          const rightRad = (clampDeg(params.rightAngleDeg) * Math.PI) / 180;
          const pos = inclineCoords(0, rightRad);
          cur = { ...bendState, s: 0, x: pos.x, y: 0 };
          events.push({
            id: `bend-${cur.t.toFixed(4)}`,
            time: cur.t,
            label: `经过斜面谷底 v = ${cur.v.toFixed(2)} m/s`,
            metrics: { bendSpeed: cur.v },
          });
        } else if (apexOffset === earliest && apexState) {
          const enteredRight = apexState.s >= 0;
          cur = {
            ...apexState,
            v: 0,
            reachedRightApex: enteredRight ? true : apexState.reachedRightApex,
            peakRightHeightM: enteredRight ? Math.max(cur.peakRightHeightM, apexState.y) : cur.peakRightHeightM,
          };
          events.push({
            id: `apex-${cur.t.toFixed(4)}`,
            time: cur.t,
            label: `到达最高点 y = ${cur.y.toFixed(3)} m`,
            metrics: { peakHeight: cur.y },
          });
        }
        remaining = Math.max(0, remaining - earliest);
        continue;
      }

      cur = advanceInclineContinuous(cur, params, subDt);
      remaining -= subDt;
    }

    return { nextState: cur, events };
  },

  computeObservables(state, params): Record<string, number> {
    const mA = MASS_A_KG;
    const mB = MASS_A_KG * Math.max(0.5, params.massRatio);
    const energyPerKg = 0.5 * state.v * state.v + G * state.y;
    return {
      x: state.x,
      y: state.y,
      v: state.v,
      peakRightHeightM: state.peakRightHeightM,
      releaseHeightM: params.releaseHeightM,
      energyPerKg,
      heightRatio: params.releaseHeightM > 0 ? state.peakRightHeightM / params.releaseHeightM : 0,
      forceAB: state.forceAB,
      forceBA: state.forceBA,
      sumForces: state.forceAB + state.forceBA,
      accelA: state.forceBA / mA,
      accelB: state.forceAB / mB,
      momentumTotal: mA * state.cartAV + mB * state.cartBV,
    };
  },

  checkInvariants(state, initial, params): InvariantReport[] {
    if (params.mode === 'action-reaction') {
      const mA = MASS_A_KG;
      const mB = MASS_A_KG * Math.max(0.5, params.massRatio);
      const pairErr = Math.abs(state.forceAB + state.forceBA);
      const pErr = Math.abs(mA * state.cartAV + mB * state.cartBV);
      return [
        {
          name: '牛顿第三定律作用力与反作用力等大反向 F_AB + F_BA = 0',
          measuredError: pairErr,
          tolerance: 1e-8,
          passed: pairErr < 1e-8,
          unit: 'N',
        },
        {
          name: '内力系统总动量守恒 m_A·v_A + m_B·v_B = 0',
          measuredError: pErr,
          tolerance: 1e-4,
          passed: pErr < 1e-4,
          unit: 'kg·m/s',
        },
      ];
    }

    const curE = 0.5 * state.v * state.v + G * state.y;
    if (params.frictionMu <= 1e-7) {
      const eErr = Math.abs(curE - initial.initialEnergyPerKg);
      return [
        {
          name: '无摩擦理想斜面机械能守恒 ½v² + gy = gh₀',
          measuredError: eErr,
          tolerance: 1e-3,
          passed: eErr < 1e-3,
          unit: 'J/kg',
        },
      ];
    }

    const leakErr = Math.max(0, curE - initial.initialEnergyPerKg);
    return [
      {
        name: '有摩擦斜面机械能单调不增（能量耗散）',
        measuredError: leakErr,
        tolerance: 1e-4,
        passed: leakErr < 1e-4,
        unit: 'J/kg',
      },
    ];
  },
};
