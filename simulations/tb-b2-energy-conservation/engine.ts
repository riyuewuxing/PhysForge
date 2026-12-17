import { bisectEvent } from '@physforge/physics-core';
import type { InvariantReport, PhysicsEvent, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type EnergyMode = 'roller-track' | 'drop-verify';

export interface EnergyConservationParams extends Record<string, number | boolean | string> {
  mode: EnergyMode;
  /** 释放高度 h₀ (m) */
  releaseHeightM: number;
  /** 物体质量 m (kg) */
  massKg: number;
  /** 轨道动摩擦因数 μ */
  frictionMu: number;
  /** 重锤空气阻力系数 γ (1/s) */
  airDrag: number;
}

export interface DropDot {
  readonly t: number;
  readonly h: number;
  readonly v: number;
  readonly ep: number;
  readonly ek: number;
}

export interface EnergyConservationState {
  t: number;
  x: number;
  y: number;
  /** 沿轨道切向速度或下落速率 */
  v: number;
  ek: number;
  ep: number;
  heatQ: number;
  initialEnergyJ: number;
  landed: boolean;
  nextDotIndex: number;
  dots: readonly DropDot[];
}

const G = 9.8;
const TRACK_A = 0.25; // y(x) = 0.25 * x^2
const DOT_DT = 0.1;
const MAX_DOTS = 24;

function trackGeom(x: number): { y: number; slope: number; cosT: number; sinT: number; kappa: number } {
  const y = TRACK_A * x * x;
  const slope = 2 * TRACK_A * x;
  const sec = Math.sqrt(1 + slope * slope);
  const cosT = 1 / sec;
  const sinT = slope / sec;
  const kappa = (2 * TRACK_A) / (sec * sec * sec);
  return { y, slope, cosT, sinT, kappa };
}

function advanceTrack(state: EnergyConservationState, params: EnergyConservationParams, dt: number): EnergyConservationState {
  const m = Math.max(0.2, params.massKg);
  const mu = Math.max(0, params.frictionMu);
  let x = state.x;
  let v = state.v;
  let q = state.heatQ;

  const sub = Math.max(1, Math.ceil(dt / 0.002));
  const h = dt / sub;

  const deriv = (xx: number, vv: number) => {
    const geom = trackGeom(xx);
    const dxDt = vv * geom.cosT;
    const normal = Math.max(0, m * G * geom.cosT + m * vv * vv * geom.kappa);
    const fricDir = Math.abs(vv) > 1e-6 ? Math.sign(vv) : Math.abs(geom.slope) > mu ? -Math.sign(geom.slope) : 0;
    const dvDt = -G * geom.sinT - (fricDir * mu * normal) / m;
    const dqDt = Math.abs(vv) > 1e-6 ? mu * normal * Math.abs(vv) : 0;
    return { dxDt, dvDt, dqDt };
  };

  for (let i = 0; i < sub; i++) {
    const k1 = deriv(x, v);
    const k2 = deriv(x + 0.5 * h * k1.dxDt, v + 0.5 * h * k1.dvDt);
    const k3 = deriv(x + 0.5 * h * k2.dxDt, v + 0.5 * h * k2.dvDt);
    const k4 = deriv(x + h * k3.dxDt, v + h * k3.dvDt);

    const vNext = v + (h / 6) * (k1.dvDt + 2 * k2.dvDt + 2 * k3.dvDt + k4.dvDt);
    const xNext = x + (h / 6) * (k1.dxDt + 2 * k2.dxDt + 2 * k3.dxDt + k4.dxDt);
    const qNext = q + (h / 6) * (k1.dqDt + 2 * k2.dqDt + 2 * k3.dqDt + k4.dqDt);

    // 若有摩擦且速度过零、坡度不足以克服静摩擦则停驻
    if (mu > 1e-6 && v * vNext <= 0 && Math.abs(trackGeom(xNext).slope) <= mu) {
      x = xNext;
      v = 0;
      q = qNext;
      break;
    }
    x = xNext;
    v = vNext;
    q = qNext;
  }

  const y = trackGeom(x).y;
  const ek = 0.5 * m * v * v;
  const ep = m * G * y;
  return {
    ...state,
    t: state.t + dt,
    x,
    y,
    v,
    ek,
    ep,
    heatQ: q,
  };
}

function advanceDrop(state: EnergyConservationState, params: EnergyConservationParams, dt: number): EnergyConservationState {
  const m = Math.max(0.2, params.massKg);
  const gamma = Math.max(0, params.airDrag);
  let y = state.y;
  let v = state.v; // upward positive (negative while falling)
  let q = state.heatQ;
  const sub = Math.max(1, Math.ceil(dt / 0.002));
  const h = dt / sub;

  for (let i = 0; i < sub; i++) {
    const k1y = v;
    const k1v = -G - gamma * v;
    const k1q = m * gamma * v * v;

    const v2 = v + 0.5 * h * k1v;
    const k2y = v2;
    const k2v = -G - gamma * v2;
    const k2q = m * gamma * v2 * v2;

    const v3 = v + 0.5 * h * k2v;
    const k3y = v3;
    const k3v = -G - gamma * v3;
    const k3q = m * gamma * v3 * v3;

    const v4 = v + h * k3v;
    const k4y = v4;
    const k4v = -G - gamma * v4;
    const k4q = m * gamma * v4 * v4;

    y += (h / 6) * (k1y + 2 * k2y + 2 * k3y + k4y);
    v += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
    q += (h / 6) * (k1q + 2 * k2q + 2 * k3q + k4q);
  }

  const ek = 0.5 * m * v * v;
  const ep = m * G * Math.max(0, y);
  return {
    ...state,
    t: state.t + dt,
    y,
    v,
    ek,
    ep,
    heatQ: q,
  };
}

export const energyConservationEngine: SimulationEngine<EnergyConservationParams, EnergyConservationState> = {
  createInitialState(params) {
    const m = Math.max(0.2, params.massKg);
    const h0 = Math.max(0.5, params.releaseHeightM);
    const e0 = m * G * h0;
    const x0 = params.mode === 'roller-track' ? -Math.sqrt(h0 / TRACK_A) : 0;
    return {
      t: 0,
      x: x0,
      y: h0,
      v: 0,
      ek: 0,
      ep: e0,
      heatQ: 0,
      initialEnergyJ: e0,
      landed: false,
      nextDotIndex: 1,
      dots: [{ t: 0, h: h0, v: 0, ep: e0, ek: 0 }],
    };
  },

  step(state, params, dt): StepResult<EnergyConservationState> {
    if (dt <= 0) return { nextState: state, events: [] };

    if (params.mode === 'drop-verify') {
      if (state.landed) return { nextState: { ...state, t: state.t + dt }, events: [], halt: true };
      const events: PhysicsEvent[] = [];
      let cur = state;
      let remaining = dt;

      while (remaining > 1e-10) {
        const nextDotT = cur.nextDotIndex * DOT_DT;
        const dtToDot = nextDotT - cur.t;
        const subDt = Math.min(remaining, dtToDot > 1e-9 ? dtToDot : remaining, 0.01);

        const hit = bisectEvent(
          cur,
          cur.t,
          subDt,
          (s, d) => advanceDrop(s, params, d),
          (s) => s.y,
          { timeTolerance: 1e-8 }
        );
        if (hit) {
          const landState: EnergyConservationState = {
            ...hit.state,
            y: 0,
            ep: 0,
            landed: true,
          };
          events.push({
            id: `drop-land-${hit.time.toFixed(4)}`,
            time: hit.time,
            label: `重锤落地打点结束（ΔE_p=${landState.initialEnergyJ.toFixed(1)}J, E_k=${landState.ek.toFixed(1)}J）`,
            metrics: { deltaEp: landState.initialEnergyJ, ek: landState.ek },
          });
          return {
            nextState: landState,
            events,
            advancedTime: hit.time - state.t,
            halt: true,
          };
        }

        cur = advanceDrop(cur, params, subDt);
        remaining -= subDt;

        if (cur.t >= nextDotT - 1e-8) {
          const nextDots =
            cur.dots.length < MAX_DOTS
              ? [...cur.dots, { t: nextDotT, h: cur.y, v: Math.abs(cur.v), ep: cur.ep, ek: cur.ek }]
              : cur.dots;
          cur = {
            ...cur,
            dots: nextDots,
            nextDotIndex: cur.nextDotIndex + 1,
          };
        }
        if (subDt <= 1e-11) break;
      }

      return { nextState: cur, events };
    }

    return {
      nextState: advanceTrack(state, params, dt),
      events: [],
    };
  },

  computeObservables(state): Record<string, number> {
    const mechEnergy = state.ek + state.ep;
    const totalEnergy = mechEnergy + state.heatQ;
    return {
      ek: state.ek,
      ep: state.ep,
      mechEnergy,
      heatQ: state.heatQ,
      totalEnergy,
      y: state.y,
      v: state.v,
    };
  },

  checkInvariants(state, initial, params): InvariantReport[] {
    const total = state.ek + state.ep + state.heatQ;
    const totalErr = Math.abs(total - initial.initialEnergyJ);
    const conservative =
      (params.mode === 'roller-track' && params.frictionMu <= 1e-7) ||
      (params.mode === 'drop-verify' && params.airDrag <= 1e-7);

    return [
      {
        name: '总能量守恒 E_k + E_p + Q = mgh₀',
        measuredError: totalErr,
        tolerance: 0.05,
        passed: totalErr < 0.05,
        unit: 'J',
      },
      {
        name: conservative ? '无阻尼机械能严格守恒 E_k + E_p = const' : '存在阻力时机械能减少量等于生热 Q',
        measuredError: conservative ? Math.abs(state.ek + state.ep - initial.initialEnergyJ) : totalErr,
        tolerance: 0.05,
        passed: (conservative ? Math.abs(state.ek + state.ep - initial.initialEnergyJ) : totalErr) < 0.05,
        unit: 'J',
      },
    ];
  },
};
