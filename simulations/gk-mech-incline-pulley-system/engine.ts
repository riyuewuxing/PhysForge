import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type ConnectedBodyMode = 'incline-pulley' | 'two-blocks-push';

export interface InclinePulleyParams extends Record<string, number | boolean | string> {
  mode: ConnectedBodyMode;
  /** 物体 A 质量 m_A (kg)（斜面上的物块或左侧推力物块） */
  massAKg: number;
  /** 物体 B 质量 m_B (kg)（竖直悬挂物块或右侧被推物块） */
  massBKg: number;
  /** 斜面倾角 θ (deg) */
  inclineDeg: number;
  /** 接触面动摩擦因数 μ（两物块相同以验证内力与 μ 无关！） */
  frictionMu: number;
  /** 外推力 F_外 (N)（用于整体法与隔离法内力分配模式） */
  externalForceN: number;
}

export interface InclinePulleyState {
  t: number;
  /** 系统公共加速度 a (m/s²)，沿 B 向下/向右为正 */
  accelMps2: number;
  /** 系统内部相互作用力：绳张力 T 或两物块间弹力 N_AB (N) */
  internalForceN: number;
  /** 系统当前速度 v (m/s) */
  speedMps: number;
  /** 系统当前位移 s (m) */
  dispM: number;
  /** 是否已到达行程限位挡板并停驻 */
  hitEndStop: boolean;
  /** 整体法理论内力比值 m_B / (m_A + m_B) */
  massRatioB: number;
}

const G = 9.8;

function solveDynamics(params: InclinePulleyParams): { a: number; internalF: number } {
  const mA = Math.max(0.5, params.massAKg);
  const mB = Math.max(0.5, params.massBKg);
  const mu = Math.max(0, params.frictionMu);

  if (params.mode === 'two-blocks-push') {
    // 水平面两紧靠物块：F_外 推 A 带动 B，两物块 μ 相同
    // 整体法：a = max(0, (F - μ(mA+mB)g)/(mA+mB))
    // 隔离 B：N_AB = mB(a + μg) = (mB / (mA + mB)) * F（推得动时与 μ 严格无关！）
    const F = Math.max(0, params.externalForceN);
    const fMaxTot = mu * (mA + mB) * G;
    if (F <= fMaxTot) {
      const nStatic = Math.max(0, F - mu * mA * G);
      return { a: 0, internalF: nStatic };
    }
    const a = (F - fMaxTot) / (mA + mB);
    const internalF = mB * (a + mu * G);
    return { a, internalF };
  }

  // 斜面 + 定滑轮：A 在倾角 θ 斜面上，B 竖直悬挂
  const rad = (params.inclineDeg * Math.PI) / 180;
  const gSin = mA * G * Math.sin(rad);
  const fMax = mu * mA * G * Math.cos(rad);
  const drive = mB * G - gSin; // >0 趋势沿 B 向下、A 沿斜面向上

  if (Math.abs(drive) <= fMax) {
    return { a: 0, internalF: mB * G };
  }
  const dir = Math.sign(drive);
  const a = (drive - dir * fMax) / (mA + mB);
  const tension = mB * (G - a);
  return { a, internalF: tension };
}

function makeState(
  t: number,
  dispM: number,
  speedMps: number,
  params: InclinePulleyParams,
  hitEndStop = false
): InclinePulleyState {
  const { a, internalF } = solveDynamics(params);
  return {
    t,
    accelMps2: hitEndStop ? 0 : a,
    internalForceN: internalF,
    speedMps: hitEndStop ? 0 : speedMps,
    dispM,
    hitEndStop,
    massRatioB: params.massBKg / (params.massAKg + params.massBKg),
  };
}

export const inclinePulleyEngine: SimulationEngine<InclinePulleyParams, InclinePulleyState> = {
  createInitialState(params) {
    return makeState(0, 0, 0, params, false);
  },

  step(state, params, dt): StepResult<InclinePulleyState> {
    if (dt <= 0) return { nextState: state, events: [] };
    if (params.mode === 'incline-pulley' && state.hitEndStop) {
      return { nextState: makeState(state.t + dt, state.dispM, 0, params, true), events: [] };
    }
    const { a } = solveDynamics(params);
    let s = state.dispM + state.speedMps * dt + 0.5 * a * dt * dt;
    let v = state.speedMps + a * dt;
    let hitEndStop = false;
    // 仅斜面+定滑轮模式存在真实物理止挡（滑轮顶端与水平桌面）；水平双物块在无限平面上自由加速，不设假挡板
    if (params.mode === 'incline-pulley') {
      if (s >= 1.2) {
        s = 1.2;
        v = 0;
        hitEndStop = true;
      } else if (s <= -1.2) {
        s = -1.2;
        v = 0;
        hitEndStop = true;
      }
    }
    return {
      nextState: makeState(state.t + dt, s, v, params, hitEndStop),
      events: [],
    };
  },

  computeObservables(state) {
    return {
      accelMps2: state.accelMps2,
      internalForceN: state.internalForceN,
      speedMps: state.speedMps,
      dispM: state.dispM,
      massRatioB: state.massRatioB,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    if (state.hitEndStop) {
      const err = Math.abs(state.speedMps) + Math.abs(state.accelMps2);
      return [
        {
          name: '连接体行程限位缓冲止挡（v = 0, a = 0）',
          measuredError: err,
          tolerance: 1e-4,
          passed: err < 1e-4,
          unit: 'm/s',
        },
      ];
    }
    if (params.mode === 'two-blocks-push' && state.accelMps2 > 1e-4) {
      // 高考经典结论：N_AB = (m_B / (m_A + m_B)) * F_外，与摩擦因数 μ 无关！
      const expected = state.massRatioB * params.externalForceN;
      const err = Math.abs(state.internalForceN - expected);
      return [
        {
          name: '连接体内力分配定理 N_AB = [m_B/(m_A+m_B)]·F（与 μ 无关）',
          measuredError: err,
          tolerance: 1e-4,
          passed: err < 1e-4,
          unit: 'N',
        },
      ];
    }
    // 斜面滑轮验证隔离 B 的牛顿第二定律：m_B g - T = m_B a
    const bErr = Math.abs(params.massBKg * G - state.internalForceN - params.massBKg * state.accelMps2);
    return [
      {
        name: '隔离物体 B 牛顿第二定律 m_B g - T = m_B a',
        measuredError: bErr,
        tolerance: 1e-4,
        passed: bErr < 1e-4,
        unit: 'N',
      },
    ];
  },
};
