import { bisectEvent } from '@physforge/physics-core';
import type { InvariantReport, PhysicsEvent, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type VehicleLaunchMode = 'const-power' | 'const-accel';

export interface WorkPowerVehicleParams extends Record<string, number | boolean | string> {
  mode: VehicleLaunchMode;
  /** 机车额定功率 P_额 (kW) */
  ratedPowerKw: number;
  /** 机车总质量 m (kg) */
  massKg: number;
  /** 恒定阻力 f (N) */
  dragForceN: number;
  /** 匀加速启动阶段的设定加速度 a₀ (m/s²) */
  initAccel: number;
}

export interface WorkPowerVehicleState {
  t: number;
  x: number;
  v: number;
  a: number;
  tractionForceN: number;
  powerWatts: number;
  ratedPowerWatts: number;
  maxSpeedMps: number;
  phase1EndSpeedMps: number;
  phase1EndTimeS: number | null;
  phase: 1 | 2;
  tractionWorkJ: number;
  dragWorkJ: number;
}

function getDynamics(
  v: number,
  phase: 1 | 2,
  params: WorkPowerVehicleParams
): { fTraction: number; power: number; accel: number; pRated: number; fDrag: number; m: number } {
  const m = Math.max(500, params.massKg);
  const fDrag = Math.max(200, params.dragForceN);
  const pRated = Math.max(10_000, params.ratedPowerKw * 1000);
  const a0 = Math.max(0.2, params.initAccel);

  if (params.mode === 'const-accel' && phase === 1) {
    const fTraction = fDrag + m * a0;
    const power = fTraction * v;
    return { fTraction, power, accel: a0, pRated, fDrag, m };
  }

  // 恒定功率阶段：防止 v=0 时牵引力无穷大，设定机械牵引力抓地上限 fMax = fDrag + 4*m
  const fCap = fDrag + m * 4.0;
  const fTraction = v > 1e-6 ? Math.min(fCap, pRated / v) : fCap;
  const power = fTraction * v;
  const accel = (fTraction - fDrag) / m;
  return { fTraction, power, accel, pRated, fDrag, m };
}

function advancePhaseContinuous(
  state: WorkPowerVehicleState,
  params: WorkPowerVehicleParams,
  dt: number,
  phase: 1 | 2
): WorkPowerVehicleState {
  let x = state.x;
  let v = state.v;
  let wTrac = state.tractionWorkJ;
  let wDrag = state.dragWorkJ;
  const sub = Math.max(1, Math.ceil(dt / 0.005));
  const h = dt / sub;

  for (let i = 0; i < sub; i++) {
    const d1 = getDynamics(v, phase, params);
    const k1x = v;
    const k1v = d1.accel;
    const k1wt = d1.fTraction * v;
    const k1wd = d1.fDrag * v;

    const v2 = v + 0.5 * h * k1v;
    const d2 = getDynamics(v2, phase, params);
    const k2x = v2;
    const k2v = d2.accel;
    const k2wt = d2.fTraction * v2;
    const k2wd = d2.fDrag * v2;

    const v3 = v + 0.5 * h * k2v;
    const d3 = getDynamics(v3, phase, params);
    const k3x = v3;
    const k3v = d3.accel;
    const k3wt = d3.fTraction * v3;
    const k3wd = d3.fDrag * v3;

    const v4 = v + h * k3v;
    const d4 = getDynamics(v4, phase, params);
    const k4x = v4;
    const k4v = d4.accel;
    const k4wt = d4.fTraction * v4;
    const k4wd = d4.fDrag * v4;

    x += (h / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
    v += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
    wTrac += (h / 6) * (k1wt + 2 * k2wt + 2 * k3wt + k4wt);
    wDrag += (h / 6) * (k1wd + 2 * k2wd + 2 * k3wd + k4wd);
  }

  const dEnd = getDynamics(v, phase, params);
  return {
    ...state,
    t: state.t + dt,
    x,
    v,
    a: dEnd.accel,
    tractionForceN: dEnd.fTraction,
    powerWatts: dEnd.power,
    tractionWorkJ: wTrac,
    dragWorkJ: wDrag,
  };
}

export const workPowerVehicleEngine: SimulationEngine<WorkPowerVehicleParams, WorkPowerVehicleState> = {
  createInitialState(params) {
    const pRated = Math.max(10_000, params.ratedPowerKw * 1000);
    const fDrag = Math.max(200, params.dragForceN);
    const m = Math.max(500, params.massKg);
    const a0 = Math.max(0.2, params.initAccel);
    const maxSpeedMps = pRated / fDrag;
    const phase1EndSpeedMps = params.mode === 'const-accel' ? pRated / (fDrag + m * a0) : 0;
    const phase: 1 | 2 = params.mode === 'const-accel' ? 1 : 2;
    const d0 = getDynamics(0, phase, params);

    return {
      t: 0,
      x: 0,
      v: 0,
      a: d0.accel,
      tractionForceN: d0.fTraction,
      powerWatts: 0,
      ratedPowerWatts: pRated,
      maxSpeedMps,
      phase1EndSpeedMps,
      phase1EndTimeS: null,
      phase,
      tractionWorkJ: 0,
      dragWorkJ: 0,
    };
  },

  step(state, params, dt): StepResult<WorkPowerVehicleState> {
    if (dt <= 0) return { nextState: state, events: [] };
    const events: PhysicsEvent[] = [];
    let cur = state;
    let remaining = dt;

    while (remaining > 1e-10) {
      if (params.mode === 'const-accel' && cur.phase === 1) {
        const pRated = Math.max(10_000, params.ratedPowerKw * 1000);
        const hit = bisectEvent(
          cur,
          cur.t,
          remaining,
          (s, d) => advancePhaseContinuous(s, params, d, 1),
          (s) => s.powerWatts - pRated,
          { timeTolerance: 1e-8 }
        );
        if (hit) {
          cur = {
            ...hit.state,
            phase: 2,
            phase1EndTimeS: hit.time,
          };
          events.push({
            id: `rated-power-${hit.time.toFixed(4)}`,
            time: hit.time,
            label: `达到额定功率 P_额（t₁=${hit.time.toFixed(2)}s, v₁=${cur.v.toFixed(2)}m/s），转入变加速阶段`,
            metrics: { t1: hit.time, v1: cur.v },
          });
          remaining = Math.max(0, remaining - hit.timeOffset);
          continue;
        }
      }

      const activePhase: 1 | 2 = params.mode === 'const-accel' && cur.phase === 1 ? 1 : 2;
      cur = advancePhaseContinuous(cur, params, remaining, activePhase);
      remaining = 0;
    }

    return { nextState: cur, events };
  },

  computeObservables(state, params): Record<string, number> {
    const m = Math.max(500, params.massKg);
    const kineticEnergyKj = (0.5 * m * state.v * state.v) / 1000;
    return {
      v: state.v,
      a: state.a,
      tractionForceKn: state.tractionForceN / 1000,
      powerKw: state.powerWatts / 1000,
      maxSpeedMps: state.maxSpeedMps,
      phase1EndSpeedMps: state.phase1EndSpeedMps,
      kineticEnergyKj,
      tractionWorkKj: state.tractionWorkJ / 1000,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    const m = Math.max(500, params.massKg);
    const ek = 0.5 * m * state.v * state.v;
    const netWork = state.tractionWorkJ - state.dragWorkJ;
    const workErr = Math.abs(ek - netWork);
    const relErr = workErr / Math.max(100, ek);
    const pRated = Math.max(10_000, params.ratedPowerKw * 1000);
    const powerBoundOk = state.powerWatts <= pRated + 1.0;
    const speedBoundOk = state.v <= state.maxSpeedMps + 1e-3;
    return [
      {
        name: '动能定理全过程对账 ½mv² = W_牵 - W_阻',
        measuredError: relErr,
        tolerance: 1e-4,
        passed: relErr < 1e-4,
      },
      {
        name: '功率不超过额定功率且速度渐近收尾 v_m = P/f',
        measuredError: powerBoundOk && speedBoundOk ? 0 : 1,
        tolerance: 1e-6,
        passed: powerBoundOk && speedBoundOk,
      },
    ];
  },
};
