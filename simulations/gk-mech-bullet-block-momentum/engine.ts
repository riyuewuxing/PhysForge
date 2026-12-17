import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export interface BulletBlockParams extends Record<string, number | boolean | string> {
  /** 子弹/小滑块质量 m (kg) */
  bulletMassKg: number;
  /** 木块/长木板质量 M (kg) */
  blockMassKg: number;
  /** 子弹/滑块初速度 v0 (m/s) */
  v0Mps: number;
  /** 相互作用恒定滑动摩擦力/阻力 f (N) */
  frictionN: number;
  /** 木块/木板总长度 L (m) */
  blockLengthM: number;
}

export interface BulletBlockState {
  t: number;
  /** 子弹绝对位置 x1 (m) */
  xBullet: number;
  /** 木块左端绝对位置 x2 (m) */
  xBlock: number;
  /** 子弹速度 v1 (m/s) */
  vBullet: number;
  /** 木块速度 v2 (m/s) */
  vBlock: number;
  /** 相对位移 d_rel = x1 - x2 (m) */
  relDispM: number;
  /** 理论共速 v_共 = m v0 / (m + M) (m/s) */
  vCommonMps: number;
  /** 刚好不穿出所需最小木块长度 L_min = M m v0^2 / (2 f (m + M)) (m) */
  minLengthM: number;
  /** 摩擦生热 Q = f * d_rel (J) */
  heatQJ: number;
  /** 系统当前总动能 E_k (J) */
  totalEkJ: number;
  /** 系统初始动能 E_k0 (J) */
  initEkJ: number;
  /** 系统总动量 p_total (kg·m/s) */
  totalMomentum: number;
  /** 阶段状态：0=相对滑动中，1=共速嵌入，2=已穿出木块 */
  phase: 0 | 1 | 2;
}

function makeState(
  t: number,
  xBullet: number,
  xBlock: number,
  vBullet: number,
  vBlock: number,
  phase: 0 | 1 | 2,
  params: BulletBlockParams
): BulletBlockState {
  const m = Math.max(0.05, params.bulletMassKg);
  const M = Math.max(0.2, params.blockMassKg);
  const f = Math.max(1, params.frictionN);
  const v0 = Math.max(0.5, params.v0Mps);
  const vCommonMps = (m * v0) / (m + M);
  const initEkJ = 0.5 * m * v0 * v0;
  const maxHeat = (0.5 * m * M * v0 * v0) / (m + M);
  const minLengthM = maxHeat / f;
  const relDispM = Math.max(0, Math.min(params.blockLengthM, xBullet - xBlock));
  const heatQJ = f * relDispM;
  const totalEkJ = 0.5 * m * vBullet * vBullet + 0.5 * M * vBlock * vBlock;
  const totalMomentum = m * vBullet + M * vBlock;
  return {
    t,
    xBullet,
    xBlock,
    vBullet,
    vBlock,
    relDispM,
    vCommonMps,
    minLengthM,
    heatQJ,
    totalEkJ,
    initEkJ,
    totalMomentum,
    phase,
  };
}

export const bulletBlockEngine: SimulationEngine<BulletBlockParams, BulletBlockState> = {
  createInitialState(params) {
    return makeState(0, 0, 0, params.v0Mps, 0, 0, params);
  },

  step(state, params, dt): StepResult<BulletBlockState> {
    if (dt <= 0) return { nextState: state, events: [] };
    const m = Math.max(0.05, params.bulletMassKg);
    const M = Math.max(0.2, params.blockMassKg);
    const f = Math.max(1, params.frictionN);
    const L = Math.max(0.2, params.blockLengthM);

    let t = state.t;
    let x1 = state.xBullet;
    let x2 = state.xBlock;
    let v1 = state.vBullet;
    let v2 = state.vBlock;
    let phase = state.phase;
    let rem = dt;

    const a1 = -f / m;
    const a2 = f / M;
    const aRel = a1 - a2; // < 0

    while (rem > 1e-9) {
      if (phase !== 0) {
        x1 += v1 * rem;
        x2 += v2 * rem;
        t += rem;
        rem = 0;
        break;
      }

      const vRel = v1 - v2;
      const dRel = x1 - x2;
      const tCommon = vRel > 1e-9 ? -vRel / aRel : 0;

      // 解相对位移达到 L 的时间：dRel + vRel*tau + 0.5*aRel*tau^2 = L
      let tPierce = Number.POSITIVE_INFINITY;
      const disc = vRel * vRel + 2 * aRel * (L - dRel);
      if (disc >= 0) {
        const root = (-vRel + Math.sqrt(disc)) / aRel; // 较小正根（因为 aRel < 0）
        if (root >= 0) tPierce = root;
      }

      const tEvent = Math.min(tCommon, tPierce);
      const sub = Math.min(rem, tEvent);

      x1 += v1 * sub + 0.5 * a1 * sub * sub;
      x2 += v2 * sub + 0.5 * a2 * sub * sub;
      v1 += a1 * sub;
      v2 += a2 * sub;
      t += sub;
      rem -= sub;

      if (sub >= tEvent - 1e-9) {
        if (tPierce <= tCommon + 1e-9) {
          x1 = x2 + L;
          phase = 2;
        } else {
          const vCom = (m * params.v0Mps) / (m + M);
          v1 = vCom;
          v2 = vCom;
          phase = 1;
        }
      }
      if (sub <= 1e-12) break;
    }

    return {
      nextState: makeState(t, x1, x2, v1, v2, phase, params),
      events: [],
    };
  },

  computeObservables(state) {
    return {
      vBullet: state.vBullet,
      vBlock: state.vBlock,
      relDispM: state.relDispM,
      heatQJ: state.heatQJ,
      totalEkJ: state.totalEkJ,
      totalMomentum: state.totalMomentum,
      minLengthM: state.minLengthM,
    };
  },

  checkInvariants(state, initial): InvariantReport[] {
    const pErr = Math.abs(state.totalMomentum - initial.totalMomentum);
    const eErr = Math.abs(state.totalEkJ + state.heatQJ - state.initEkJ);
    return [
      {
        name: '系统水平动量守恒 m v₁ + M v₂ = m v₀',
        measuredError: pErr,
        tolerance: 1e-4,
        passed: pErr < 1e-4,
        unit: 'kg·m/s',
      },
      {
        name: '功能关系与生热守恒 E_k + f·d_相 = E_k0',
        measuredError: eErr,
        tolerance: Math.max(0.05, state.initEkJ * 1e-4),
        passed: eErr <= Math.max(0.05, state.initEkJ * 1e-4),
        unit: 'J',
      },
    ];
  },
};
