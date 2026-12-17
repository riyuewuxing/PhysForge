import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type AmpereForceMode = 'wire-rail' | 'galvanometer';

export interface AmpereForceParams extends Record<string, number | boolean | string> {
  mode: AmpereForceMode;
  /** 磁感应强度 B (T) */
  bFieldT: number;
  /** 通电电流 I (A) */
  currentA: number;
  /** 导体棒有效长度 L (m) */
  wireLengthM: number;
  /** 导体棒与磁场方向夹角 θ (deg) */
  angleDeg: number;
  /** 导体棒质量 m (kg) */
  massKg: number;
  /** 磁电式电流表线圈匝数 N */
  turnsN: number;
}

export interface AmpereForceState {
  t: number;
  /** 安培力大小（带符号，向右为正）F = B I L sinθ (N) */
  ampereForceN: number;
  /** 导体棒水平加速度 a = F / m (m/s²) */
  accelMps2: number;
  /** 导体棒位置 x (m) */
  wireX: number;
  /** 导体棒速度 v (m/s) */
  wireV: number;
  /** 磁电式电流表磁力矩 M = N B I S (mN·m) */
  torqueMnm: number;
  /** 电流表指针平衡偏转角 α (deg)，严格正比于电流 I */
  galvoAngleDeg: number;
  /** 当前指针瞬时偏转角（带轻微阻尼逼近平衡） */
  needleAngleDeg: number;
}

const COIL_AREA_M2 = 4.0e-4; // 2 cm × 2 cm 电流表线圈面积
const SPRING_K_MNM_PER_DEG = 0.08; // 游丝扭转劲度系数 (mN·m / deg)

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function makeState(
  t: number,
  wireX: number,
  wireV: number,
  needleAngleDeg: number,
  params: AmpereForceParams
): AmpereForceState {
  const sinT = Math.sin((params.angleDeg * Math.PI) / 180);
  const ampereForceN = params.bFieldT * params.currentA * params.wireLengthM * sinT;
  const accelMps2 = ampereForceN / Math.max(0.02, params.massKg);
  // 辐向均匀磁场中，B 始终与线圈平面平行，磁力矩 M = N B I S 与偏角无关
  const torqueNm = params.turnsN * params.bFieldT * (params.currentA * 0.01) * COIL_AREA_M2;
  const torqueMnm = torqueNm * 1000;
  const galvoAngleDeg = clamp(torqueMnm / SPRING_K_MNM_PER_DEG, -65, 65);

  return {
    t,
    ampereForceN,
    accelMps2,
    wireX,
    wireV,
    torqueMnm,
    galvoAngleDeg,
    needleAngleDeg,
  };
}

export const ampereForceEngine: SimulationEngine<AmpereForceParams, AmpereForceState> = {
  createInitialState(params) {
    const s = makeState(0, 0, 0, 0, params);
    return { ...s, needleAngleDeg: s.galvoAngleDeg };
  },

  step(state, params, dt): StepResult<AmpereForceState> {
    if (dt <= 0) return { nextState: state, events: [] };
    const base = makeState(state.t + dt, state.wireX, state.wireV, state.needleAngleDeg, params);

    let x = state.wireX;
    let v = state.wireV;
    if (params.mode === 'wire-rail') {
      v += base.accelMps2 * dt;
      x += v * dt;
      if (x > 1.35) {
        x = 1.35;
        v = 0;
      } else if (x < -1.35) {
        x = -1.35;
        v = 0;
      }
    }

    const nextNeedle = state.needleAngleDeg + (base.galvoAngleDeg - state.needleAngleDeg) * Math.min(1, dt * 10);
    return {
      nextState: makeState(state.t + dt, x, v, nextNeedle, params),
      events: [],
    };
  },

  computeObservables(state) {
    return {
      ampereForceN: state.ampereForceN,
      accelMps2: state.accelMps2,
      wireX: state.wireX,
      wireV: state.wireV,
      torqueMnm: state.torqueMnm,
      galvoAngleDeg: state.galvoAngleDeg,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    const expectedF = params.bFieldT * params.currentA * params.wireLengthM * Math.sin((params.angleDeg * Math.PI) / 180);
    const fErr = Math.abs(state.ampereForceN - expectedF);
    const expectedM = params.turnsN * params.bFieldT * (params.currentA * 0.01) * COIL_AREA_M2 * 1000;
    const mErr = Math.abs(state.torqueMnm - expectedM);
    return [
      {
        name: '安培力定量公式 F = BIL sinθ',
        measuredError: fErr,
        tolerance: 1e-6,
        passed: fErr < 1e-6,
        unit: 'N',
      },
      {
        name: '辐向磁场均匀刻度线性关系 M = NBIS',
        measuredError: mErr,
        tolerance: 1e-6,
        passed: mErr < 1e-6,
        unit: 'mN·m',
      },
    ];
  },
};
