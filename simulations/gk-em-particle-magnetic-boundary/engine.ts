import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type DynamicCircleMode = 'scaling-circle' | 'rotating-circle' | 'magnetic-focusing';

export interface ParticleMagneticBoundaryParams extends Record<string, number | boolean | string> {
  mode: DynamicCircleMode;
  /** 磁感应强度 B (T) */
  bFieldT: number;
  /** 比荷 q/m (×10^6 C/kg) */
  qOverM1e6: number;
  /** 入射速率 v (×10^6 m/s) */
  speed1e6: number;
  /** 入射角 θ (deg)：缩放圆/旋转圆为与水平 +x 轴夹角；磁聚焦为与竖直向上 +y 轴夹角 */
  entryAngleDeg: number;
  /** 磁场条带宽度 d 或圆形磁场半径 R_B (m) */
  boundarySizeM: number;
}

export interface ParticleMagneticBoundaryState {
  t: number;
  /** 粒子轨道半径 R = mv/(qB) (m) */
  orbitRadiusM: number;
  /** 粒子回旋周期 T = 2πm/(qB) (μs) */
  periodUs: number;
  /** 在磁场内偏转圆心角 α (deg) */
  deflectionDeg: number;
  /** 在磁场内运动时间 t_in (μs) */
  flightTimeUs: number;
  /** 是否与右边界相切/穿出（磁聚焦为正常穿出圆形边界）：1=穿出，0=从原边界返回 */
  crossedRight: 0 | 1;
  /** 粒子轨道圆心 (cx, cy) 与起止极角（供 Canvas 与单测复用） */
  centerX: number;
  centerY: number;
  startPhi: number;
  /** 偏转角方向：-1=顺时针，+1=逆时针 */
  sweepSign: -1 | 1;
  /** 离开磁场时的速度方向角 (deg，0°=水平向右) */
  exitVelAngleDeg: number;
  /** 当前演示粒子位置 (m) */
  x: number;
  y: number;
  /** 当前速度方向角 (rad) */
  velAngleRad: number;
  /** 旋转圆模式在边界上的最大弦长/打击长度 (m) */
  hitSpanM: number;
  /** 磁聚焦模式参考出射点坐标 (m) */
  focusX: number;
  focusY: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeDeg(deg: number): number {
  let d = deg % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}

function evaluateState(t: number, params: ParticleMagneticBoundaryParams): ParticleMagneticBoundaryState {
  const B = Math.max(0.1, params.bFieldT);
  const qm = Math.max(0.2, params.qOverM1e6) * 1e6;
  const v = Math.max(0.2, params.speed1e6) * 1e6;
  const R = v / (qm * B);
  const periodUs = ((2 * Math.PI) / (qm * B)) * 1e6;
  const d = Math.max(0.3, params.boundarySizeM);
  const thetaRad = (params.entryAngleDeg * Math.PI) / 180;

  let deflectionRad = Math.PI;
  let crossedRight: 0 | 1 = 0;
  let hitSpanM = 2 * R;
  let focusX = 0;
  let focusY = R;

  let cx = 0;
  let cy = 0;
  let startPhi = 0;
  let sweepSign: -1 | 1 = -1;

  if (params.mode === 'scaling-circle') {
    // 缩放圆：左边界 x = -1.2，磁场条带 x ∈ [-1.2, -1.2 + d]。
    // 粒子从 (-1.2, 0) 以速度方向 (cosθ, sinθ) 射入并顺时针向下偏转，向心方向 (sinθ, -cosθ)。
    // 圆心位于 (-1.2 + R sinθ, -R cosθ)，最右端 x_max = -1.2 + R(1 + sinθ)，严格满足临界公式 R(1+sinθ) = d！
    sweepSign = -1;
    cx = -1.2 + R * Math.sin(thetaRad);
    cy = -R * Math.cos(thetaRad);
    startPhi = Math.atan2(0 - cy, -1.2 - cx); // = π/2 + θ
    const rightX = -1.2 + d;
    const dxRight = rightX - cx; // = d - R sinθ
    if (dxRight < R - 1e-6) {
      crossedRight = 1;
      // 顺时针从 startPhi = π/2 + θ 减小至 exitPhi = acos(dxRight / R) ∈ (0, startPhi)
      const exitPhi = Math.acos(clamp(dxRight / R, -1, 1));
      deflectionRad = clamp(startPhi - exitPhi, 0.05, 2 * Math.PI - 0.05);
    } else {
      crossedRight = 0;
      // 不穿出右边界，从左边界对称返回（优弧偏转角 π + 2θ）
      deflectionRad = clamp(Math.PI + 2 * thetaRad, 0.15, 2 * Math.PI - 0.15);
    }
    hitSpanM = 2 * R * Math.cos(thetaRad);
  } else if (params.mode === 'rotating-circle') {
    // 旋转圆：粒子从原点 (0, -0.9) 以固定速率 v（固定半径 R）向各方向 θ 射入上半平面磁场，逆时针偏转形成 2R 包络圆
    sweepSign = 1;
    cx = -R * Math.sin(thetaRad);
    cy = -0.9 + R * Math.cos(thetaRad);
    startPhi = Math.atan2(-0.9 - cy, 0 - cx);
    const topY = -0.9 + d;
    if (cy + R > topY && Math.abs(topY - cy) <= R) {
      crossedRight = 1;
      const sinVal = clamp((topY - cy) / R, -1, 1);
      const phiA = Math.asin(sinVal);
      const phiB = Math.PI - phiA;
      const dA = (phiA - startPhi + 4 * Math.PI) % (2 * Math.PI);
      const dB = (phiB - startPhi + 4 * Math.PI) % (2 * Math.PI);
      deflectionRad = Math.min(dA > 1e-4 ? dA : 2 * Math.PI, dB > 1e-4 ? dB : 2 * Math.PI);
    } else {
      crossedRight = 0;
      deflectionRad = Math.PI;
    }
    hitSpanM = 2 * R;
  } else {
    // 磁聚焦/磁发散：圆形磁场圆心 (0, 0)、半径 R_B = d，粒子从最底端 (0, -d) 以与竖直 +y 轴夹角 θ 射入，
    // 速度方向 (sinθ, cosθ)，顺时针向右偏转，向心方向 (cosθ, -sinθ)，圆心 (R cosθ, -d - R sinθ)。
    // 当 R = R_B 时构成标准等边菱形，无论 θ 为何值，出射速度方向严格水平向右 (0°)！
    sweepSign = -1;
    cx = R * Math.cos(thetaRad);
    cy = -d - R * Math.sin(thetaRad);
    startPhi = Math.atan2(-d - cy, 0 - cx); // = π - θ
    const distCC = Math.hypot(cx, cy);
    if (distCC > 1e-6 && distCC < R + d - 1e-6 && distCC > Math.abs(R - d) + 1e-6) {
      const a = (R * R - d * d + distCC * distCC) / (2 * distCC);
      const h = Math.sqrt(Math.max(0, R * R - a * a));
      const ux = -cx / distCC;
      const uy = -cy / distCC;
      const px1 = cx + a * ux - h * uy;
      const py1 = cy + a * uy + h * ux;
      const px2 = cx + a * ux + h * uy;
      const py2 = cy + a * uy - h * ux;
      // 选出非入射点 (0, -d) 的出射交点
      const d1 = Math.hypot(px1, py1 + d);
      const d2 = Math.hypot(px2, py2 + d);
      const ex = d1 > d2 ? px1 : px2;
      const ey = d1 > d2 ? py1 : py2;
      const exitPhi = Math.atan2(ey - cy, ex - cx);
      // 顺时针偏转角：从 startPhi 减小到 exitPhi
      deflectionRad = (startPhi - exitPhi + 4 * Math.PI) % (2 * Math.PI);
      if (deflectionRad < 1e-4) deflectionRad = Math.PI * 0.5;
      crossedRight = 1;
      focusX = ex;
      focusY = ey;
    } else {
      deflectionRad = Math.PI * 0.5;
      crossedRight = 0;
      focusX = d;
      focusY = 0;
    }
    hitSpanM = 2 * Math.min(R, d);
  }

  const flightTimeUs = (deflectionRad / (2 * Math.PI)) * periodUs;
  const frac = (t % 3.0) / 3.0;
  const curPhi = startPhi + sweepSign * deflectionRad * frac;
  const x = cx + R * Math.cos(curPhi);
  const y = cy + R * Math.sin(curPhi);
  const velAngleRad = curPhi + sweepSign * (Math.PI / 2);
  const exitPhiFinal = startPhi + sweepSign * deflectionRad;
  const exitVelAngleDeg = normalizeDeg(((exitPhiFinal + sweepSign * (Math.PI / 2)) * 180) / Math.PI);

  return {
    t,
    orbitRadiusM: R,
    periodUs,
    deflectionDeg: (deflectionRad * 180) / Math.PI,
    flightTimeUs,
    crossedRight,
    centerX: cx,
    centerY: cy,
    startPhi,
    sweepSign,
    exitVelAngleDeg,
    x,
    y,
    velAngleRad,
    hitSpanM,
    focusX,
    focusY,
  };
}

export const particleMagneticBoundaryEngine: SimulationEngine<
  ParticleMagneticBoundaryParams,
  ParticleMagneticBoundaryState
> = {
  createInitialState(params) {
    return evaluateState(0, params);
  },

  step(state, params, dt): StepResult<ParticleMagneticBoundaryState> {
    if (dt <= 0) return { nextState: state, events: [] };
    return {
      nextState: evaluateState(state.t + dt, params),
      events: [],
    };
  },

  computeObservables(state) {
    return {
      orbitRadiusM: state.orbitRadiusM,
      periodUs: state.periodUs,
      deflectionDeg: state.deflectionDeg,
      flightTimeUs: state.flightTimeUs,
      hitSpanM: state.hitSpanM,
      crossedRight: state.crossedRight,
      exitVelAngleDeg: state.exitVelAngleDeg,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    const expectedR = params.speed1e6 / (params.qOverM1e6 * params.bFieldT);
    const rErr = Math.abs(state.orbitRadiusM - expectedR);
    const expectedT = (state.deflectionDeg / 360) * state.periodUs;
    const tErr = Math.abs(state.flightTimeUs - expectedT);
    return [
      {
        name: '洛伦兹力轨道半径 R = mv/(qB)',
        measuredError: rErr,
        tolerance: 1e-5,
        passed: rErr < 1e-5,
        unit: 'm',
      },
      {
        name: '磁场偏转时间 t = (α/2π)T',
        measuredError: tErr,
        tolerance: 1e-5,
        passed: tErr < 1e-5,
        unit: 'μs',
      },
    ];
  },
};
