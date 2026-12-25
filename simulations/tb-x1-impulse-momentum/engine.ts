import type { InvariantReport, PhysicsEvent, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export interface ImpulseMomentumParams extends Record<string, number | boolean | string> {
  /** 物体质量 m (kg) */
  massKg: number;
  /** 释放高度 h (m) */
  dropHeightM: number;
  /** 碰撞缓冲时间 Δt (ms) */
  impactTimeMs: number;
  /** 恢复系数 e (0=完全非弹性不反弹, 0.9=高弹性反弹) */
  restitution: number;
}

export interface ImpulseMomentumState {
  t: number;
  /** 物体质心相对未压缩垫面的物理坐标 y (m)，全程严格满足 dy/dt = v */
  yM: number;
  /** 竖直速度 v (m/s)，向上为正 */
  vMs: number;
  /** 当前所受垫面瞬时冲击力 F_撞 (N) */
  instantForceN: number;
  /** 自由下落总时间 (s) */
  fallTimeS: number;
  /** 触地前瞬时速率 |v1| (m/s) */
  impactSpeedMs: number;
  /** 反弹后瞬时速率 |v2| (m/s) */
  reboundSpeedMs: number;
  /** 缓冲结束/离垫时物理位置 y_end (m) */
  impactEndYM: number;
  /** 碰撞阶段合外力冲量 / 动量变化量 Δp = m(v2 - v1) (N·s) */
  netImpulseNs: number;
  /** 碰撞阶段平均冲击力 F_avg = Δp / Δt + mg (N) */
  avgImpactForceN: number;
  /** 半正弦脉冲峰值冲击力 F_peak = (π/2)*(Δp/Δt) + mg (N) */
  peakImpactForceN: number;
  /** 仅供绘制的垫面归一化压缩度 [0, 1]（不回写物理坐标） */
  cushionCompression: number;
  /** 所处阶段：0=自由下落, 1=缓冲碰撞中, 2=碰撞结束(反弹/静止) */
  phase: 0 | 1 | 2;
}

const GRAVITY = 9.8;
const EPS = 1e-9;

function computeKinematics(params: ImpulseMomentumParams) {
  const m = Math.max(0.01, params.massKg);
  const h = Math.max(0.1, params.dropHeightM);
  const dtImpact = Math.max(0.005, params.impactTimeMs / 1000);
  const e = Math.max(0, Math.min(0.95, params.restitution));

  const fallTimeS = Math.sqrt((2 * h) / GRAVITY);
  const impactSpeedMs = Math.sqrt(2 * GRAVITY * h);
  const reboundSpeedMs = e * impactSpeedMs;
  const deltaV = impactSpeedMs + reboundSpeedMs;
  const netImpulseNs = m * deltaV;
  const mg = m * GRAVITY;
  const avgImpactForceN = netImpulseNs / dtImpact + mg;
  const peakImpactForceN = (Math.PI * 0.5) * (netImpulseNs / dtImpact) + mg;
  // Exact integral of v(t) across [t_fall, t_fall + dtImpact]:
  // y_end = ∫_0^1 dtImpact * (-v1 + 0.5*deltaV*(1 - cos(πu))) du = dtImpact * (reboundSpeed - impactSpeed) / 2
  const impactEndYM = dtImpact * (reboundSpeedMs - impactSpeedMs) * 0.5;
  // Minimum y attained inside the contact phase (for visual pad compression scaling)
  const uZeroV = Math.acos(1 - (2 * impactSpeedMs) / Math.max(1e-12, deltaV)) / Math.PI;
  const maxDepthM = Math.max(
    1e-6,
    -dtImpact * (-impactSpeedMs * uZeroV + 0.5 * deltaV * (uZeroV - Math.sin(Math.PI * uZeroV) / Math.PI))
  );

  return {
    m,
    h,
    dtImpact,
    e,
    fallTimeS,
    impactSpeedMs,
    reboundSpeedMs,
    deltaV,
    netImpulseNs,
    mg,
    avgImpactForceN,
    peakImpactForceN,
    impactEndYM,
    maxDepthM,
  };
}

function evaluateAtTime(t: number, params: ImpulseMomentumParams): ImpulseMomentumState {
  const k = computeKinematics(params);
  const tEndImpact = k.fallTimeS + k.dtImpact;

  let yM = k.h;
  let vMs = 0;
  let instantForceN = 0;
  let cushionCompression = 0;
  let phase: 0 | 1 | 2 = 0;

  if (t < k.fallTimeS) {
    phase = 0;
    yM = Math.max(0, k.h - 0.5 * GRAVITY * t * t);
    vMs = -GRAVITY * t;
    instantForceN = 0;
    cushionCompression = 0;
  } else if (t < tEndImpact) {
    phase = 1;
    const u = (t - k.fallTimeS) / k.dtImpact; // [0, 1)
    // 半正弦净力脉冲 F_net(u) = (π/2)*(Δp/Δt)*sin(πu)，严格保证 ∫ F_net dt = Δp
    const fNet = (Math.PI * 0.5) * (k.netImpulseNs / k.dtImpact) * Math.sin(Math.PI * u);
    instantForceN = k.mg + fNet;
    // 速度精确积分：dv/dt = F_net / m
    vMs = -k.impactSpeedMs + k.deltaV * 0.5 * (1 - Math.cos(Math.PI * u));
    // 位移精确积分：dy/dt = vMs，与触地 (0, -v1) 和离垫/停稳 (y_end, +v2) 严格 C^1 连续
    yM = k.dtImpact * (-k.impactSpeedMs * u + k.deltaV * 0.5 * (u - Math.sin(Math.PI * u) / Math.PI));
    cushionCompression = Math.max(0, Math.min(1, -yM / k.maxDepthM));
  } else {
    phase = 2;
    const tau = t - tEndImpact;
    if (k.e <= 1e-4) {
      yM = k.impactEndYM;
      vMs = 0;
      instantForceN = k.mg;
      cushionCompression = Math.max(0, Math.min(1, -k.impactEndYM / k.maxDepthM));
    } else {
      const bounceDur = (2 * k.reboundSpeedMs) / GRAVITY;
      // Stop at pre-impact limit state upon second contact (subsequent collisions are not modeled).
      const clampedTau = Math.min(tau, bounceDur);
      yM = Math.max(k.impactEndYM, k.impactEndYM + k.reboundSpeedMs * clampedTau - 0.5 * GRAVITY * clampedTau * clampedTau);
      vMs = tau >= bounceDur ? -k.reboundSpeedMs : k.reboundSpeedMs - GRAVITY * clampedTau;
      instantForceN = 0;
      cushionCompression = Math.max(0, Math.min(1, -Math.min(0, yM) / k.maxDepthM));
    }
  }

  return {
    t,
    yM,
    vMs,
    instantForceN,
    fallTimeS: k.fallTimeS,
    impactSpeedMs: k.impactSpeedMs,
    reboundSpeedMs: k.reboundSpeedMs,
    impactEndYM: k.impactEndYM,
    netImpulseNs: k.netImpulseNs,
    avgImpactForceN: k.avgImpactForceN,
    peakImpactForceN: k.peakImpactForceN,
    cushionCompression,
    phase,
  };
}

export const impulseMomentumEngine: SimulationEngine<ImpulseMomentumParams, ImpulseMomentumState> = {
  createInitialState(params) {
    return evaluateAtTime(0, params);
  },

  step(state, params, dt): StepResult<ImpulseMomentumState> {
    if (!Number.isFinite(dt) || dt < 0) throw new Error(`Invalid dt: ${dt}`);
    if (dt === 0) return { nextState: state, events: [] };
    const k = computeKinematics(params);
    const tEndImpact = k.fallTimeS + k.dtImpact;
    const isElastic = k.e > 1e-4;
    const tHalt = isElastic ? tEndImpact + (2 * k.reboundSpeedMs) / GRAVITY : tEndImpact + 0.55;

    if (state.t >= tHalt - EPS) {
      return {
        nextState: evaluateAtTime(tHalt, params),
        events: [],
        advancedTime: 0,
        halt: true,
      };
    }

    const rawNext = state.t + dt;
    const hitHalt = rawNext >= tHalt - EPS;
    const tNext = hitHalt ? tHalt : rawNext;
    const advancedTime = tNext - state.t;
    const events: PhysicsEvent[] = [];

    if (state.t < k.fallTimeS - EPS && tNext >= k.fallTimeS - EPS) {
      events.push({
        id: 'touchdown',
        time: k.fallTimeS,
        label: `触地开始缓冲 (v₁ = −${k.impactSpeedMs.toFixed(2)} m/s)`,
        position: { x: 0, y: 0 },
      });
    }
    if (state.t < tEndImpact - EPS && tNext >= tEndImpact - EPS) {
      events.push({
        id: 'impact-end',
        time: tEndImpact,
        label:
          !isElastic
            ? `缓冲结束停稳 (F̄ = ${k.avgImpactForceN.toFixed(1)} N)`
            : `反弹离垫 (v₂ = +${k.reboundSpeedMs.toFixed(2)} m/s)`,
        position: { x: 0, y: k.impactEndYM },
      });
    }
    if (isElastic && hitHalt) {
      events.push({
        id: 'recontact-halt',
        time: tHalt,
        label: `再次落垫（v = −${k.reboundSpeedMs.toFixed(2)} m/s，停在接触前极限态；后续二次碰撞未模拟）`,
        position: { x: 0, y: k.impactEndYM },
      });
    }

    const nextState = evaluateAtTime(tNext, params);
    return {
      nextState,
      events,
      advancedTime,
      ...(hitHalt ? { halt: true } : {}),
    };
  },

  computeObservables(state, params) {
    const mg = params.massKg * GRAVITY;
    return {
      yM: state.yM,
      vMs: state.vMs,
      instantForceN: state.instantForceN,
      avgImpactForceN: state.avgImpactForceN,
      peakImpactForceN: state.peakImpactForceN,
      netImpulseNs: state.netImpulseNs,
      gravityN: mg,
      fallTimeS: state.fallTimeS,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    const k = computeKinematics(params);
    const dtImpact = k.dtImpact;
    const expectedImpulse = k.m * (1 + k.e) * Math.sqrt(2 * GRAVITY * k.h);
    const impulseErr = Math.abs(state.netImpulseNs - expectedImpulse);

    // 验证平均冲击力与冲量定理 (F_avg - mg) * Δt = Δp
    const reconstructedImpulse = (state.avgImpactForceN - k.mg) * dtImpact;
    const theoremErr = Math.abs(reconstructedImpulse - state.netImpulseNs);

    // 数值积分验证半正弦脉冲面积严格等于 Δp
    const samples = 200;
    let numericArea = 0;
    for (let i = 0; i < samples; i++) {
      const u = (i + 0.5) / samples;
      const fNet = (Math.PI * 0.5) * (k.netImpulseNs / dtImpact) * Math.sin(Math.PI * u);
      numericArea += fNet * (dtImpact / samples);
    }
    const pulseAreaErr = Math.abs(numericArea - k.netImpulseNs);

    // 验证缓冲中点中心差分 dy/dt 与 vMs 严格一致
    const epsT = Math.min(1e-5, dtImpact * 1e-3);
    const tMid = k.fallTimeS + 0.5 * dtImpact;
    const sMinus = evaluateAtTime(tMid - epsT, params);
    const sMid = evaluateAtTime(tMid, params);
    const sPlus = evaluateAtTime(tMid + epsT, params);
    const dyDtErr = Math.abs((sPlus.yM - sMinus.yM) / (2 * epsT) - sMid.vMs);

    return [
      {
        name: '动量变化量与恢复系数解析一致性 Δp = m(1+e)√(2gh)',
        measuredError: impulseErr,
        tolerance: 1e-6,
        passed: impulseErr < 1e-6,
        unit: 'N·s',
      },
      {
        name: '动量定理冲量对账 (F̄_撞 − mg)·Δt = Δp',
        measuredError: theoremErr,
        tolerance: 1e-5,
        passed: theoremErr < 1e-5,
        unit: 'N·s',
      },
      {
        name: '半正弦 F(t) 脉冲净冲量积分守恒',
        measuredError: pulseAreaErr,
        tolerance: 1e-3,
        passed: pulseAreaErr < 1e-3,
        unit: 'N·s',
      },
      {
        name: '接触阶段位移导数与速度自洽性 |dy/dt − v|',
        measuredError: dyDtErr,
        tolerance: 1e-4,
        passed: dyDtErr < 1e-4,
        unit: 'm/s',
      },
    ];
  },
};
