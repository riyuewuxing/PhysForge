import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type LenzPolarity = 'N-down' | 'S-down';

export interface LenzLawParams extends Record<string, number | boolean | string> {
  /** 条形磁铁朝向线圈的磁极 */
  polarity: LenzPolarity;
  /** 磁铁往返运动速度幅值（带方向符号：正=靠近线圈，负=远离线圈，m/s） */
  motionSpeedMps: number;
  /** 螺线管匝数 N */
  coilTurns: number;
  /** 闭合回路总电阻 R (Ω) */
  coilROhm: number;
  /** 磁铁磁性强度系数 (T·m³ 标度) */
  magnetStrength: number;
  /** 是否自动往返演示“来拒去留” */
  autoOscillate: boolean;
}

export interface LenzLawState {
  t: number;
  /** 磁铁前端距线圈口的距离 z (m)，范围 [0.25, 1.55] */
  magnetDistM: number;
  /** 磁铁瞬时速度 dz/dt (m/s)，负表示靠近线圈，正表示远离线圈 */
  dzDt: number;
  /** 原磁场穿过线圈的磁通量 Φ (mWb)，向下为正 */
  fluxMwb: number;
  /** 磁通量变化率 dΦ/dt (mWb/s) */
  fluxRateMwbS: number;
  /** 感应电动势 E = -N dΦ/dt (V) */
  emfV: number;
  /** 感应电流 I = E / R (A) */
  inducedCurrentA: number;
  /** 感应磁场方向与原磁场比较：-1=增反，+1=减同，0=无变化 */
  lenzRelation: -1 | 0 | 1;
  /** 线圈对磁铁施加的磁场阻力 F_opp (N)，沿 +z 方向为正（始终阻碍相对运动） */
  opposingForceN: number;
}

const COIL_SCALE_A = 0.55;

function evalFluxAndDeriv(z: number, params: LenzLawParams): { fluxWb: number; dFluxDz: number } {
  const sign = params.polarity === 'N-down' ? 1 : -1;
  // 偶极近场解析模型：Φ(z) = sign * M / (z^2 + a^2)^(3/2)
  const denom = z * z + COIL_SCALE_A * COIL_SCALE_A;
  const k = 0.008 * params.magnetStrength;
  const fluxWb = (sign * k) / Math.pow(denom, 1.5);
  const dFluxDz = (-3 * sign * k * z) / Math.pow(denom, 2.5);
  return { fluxWb, dFluxDz };
}

function makeState(t: number, z: number, dzDt: number, params: LenzLawParams): LenzLawState {
  const { fluxWb, dFluxDz } = evalFluxAndDeriv(z, params);
  const dFluxDt = dFluxDz * dzDt;
  const emfV = -params.coilTurns * dFluxDt;
  const R = Math.max(0.5, params.coilROhm);
  const inducedCurrentA = emfV / R;

  // 电磁阻尼功率 = I^2 R = -F_opp * dzDt => F_opp = - (N dFluxDz)^2 / R * dzDt
  const kDamp = ((params.coilTurns * dFluxDz) ** 2) / R;
  const opposingForceN = -kDamp * dzDt;

  // 增反减同判定：当 |Φ| 增大（fluxWb * dFluxDt > 0）时感应磁场与原磁场反向 (-1)
  const prod = fluxWb * dFluxDt;
  const lenzRelation: -1 | 0 | 1 = Math.abs(prod) < 1e-9 ? 0 : prod > 0 ? -1 : 1;

  return {
    t,
    magnetDistM: z,
    dzDt,
    fluxMwb: fluxWb * 1000,
    fluxRateMwbS: dFluxDt * 1000,
    emfV,
    inducedCurrentA,
    lenzRelation,
    opposingForceN,
  };
}

export const lenzLawEngine: SimulationEngine<LenzLawParams, LenzLawState> = {
  createInitialState(params) {
    // motionSpeedMps > 0 表示靠近线圈，即 z 减小（dzDt < 0）
    const initDzDt = -params.motionSpeedMps;
    return makeState(0, 0.8, initDzDt, params);
  },

  step(state, params, dt): StepResult<LenzLawState> {
    if (dt <= 0) return { nextState: state, events: [] };
    const nextT = state.t + dt;
    let z = state.magnetDistM;
    let dzDt = state.dzDt;

    if (params.autoOscillate) {
      const amp = 0.55;
      const center = 0.88;
      const omega = Math.max(0.4, Math.abs(params.motionSpeedMps) * 1.4);
      const dir = params.motionSpeedMps >= 0 ? 1 : -1;
      z = center - dir * amp * Math.sin(omega * nextT);
      dzDt = -dir * amp * omega * Math.cos(omega * nextT);
    } else {
      dzDt = -params.motionSpeedMps;
      z += dzDt * dt;
      if (z < 0.25) z = 1.45;
      if (z > 1.55) z = 0.35;
    }

    return {
      nextState: makeState(nextT, z, dzDt, params),
      events: [],
    };
  },

  computeObservables(state) {
    return {
      magnetDistM: state.magnetDistM,
      fluxMwb: state.fluxMwb,
      fluxRateMwbS: state.fluxRateMwbS,
      emfV: state.emfV,
      inducedCurrentA: state.inducedCurrentA,
      opposingForceN: state.opposingForceN,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    const faradayErr = Math.abs(state.emfV + params.coilTurns * (state.fluxRateMwbS * 1e-3));
    const opposeCheck = state.opposingForceN * state.dzDt <= 1e-9;
    return [
      {
        name: '法拉第电磁感应定律 E = -N dΦ/dt',
        measuredError: faradayErr,
        tolerance: 1e-5,
        passed: faradayErr < 1e-5,
        unit: 'V',
      },
      {
        name: '楞次定律能量守恒（来拒去留 F_阻·v ≤ 0）',
        measuredError: Math.max(0, state.opposingForceN * state.dzDt),
        tolerance: 1e-6,
        passed: opposeCheck,
        unit: 'W',
      },
    ];
  },
};
