import type { InvariantReport, PhysicsEvent, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type FrictionDriveMode = 'ramp' | 'manual';
export type FrictionApparatusMode = 'pull-block' | 'pull-board';

export interface FrictionTransitionParams extends Record<string, number | boolean | string> {
  /** 实验装置：静板拉木块 vs 教材改进定测力计抽长木板 */
  apparatusMode: FrictionApparatusMode;
  driveMode: FrictionDriveMode;
  /** 手动模式下的水平拉力 F_pull (N) */
  pullForceN: number;
  /** 自动模式下的拉力增长速率 (N/s) */
  rampRateNS: number;
  /** 木块质量 m (kg) */
  massKg: number;
  /** 可选法向载荷覆盖 F_N (N)；0 时按 m·g 计算，>0 时支持精确教学工况（如 F_N=10 N） */
  normalForceOverrideN: number;
  /** 最大静摩擦因数 μ_s */
  muStatic: number;
  /** 动摩擦因数 μ_k（引擎强制 ≤ μ_s） */
  muKinetic: number;
}

export interface FrictionSample {
  readonly fPull: number;
  readonly fFric: number;
}

export interface FrictionTransitionState {
  t: number;
  /** pull-block: 木块相对静止桌面位移(m)；pull-board: 活动长木板向右抽出位移(m) */
  x: number;
  v: number;
  a: number;
  fPull: number;
  frictionN: number;
  maxStaticN: number;
  kineticN: number;
  isSliding: boolean;
  breakawayTime: number | null;
  samples: readonly FrictionSample[];
}

const G = 9.8;
const MAX_PULL_RAMP_N = 40;
const MAX_SAMPLES = 600;

export interface ResolvedFrictionLoad {
  /** 木块真实惯性质量 m (kg) */
  readonly m: number;
  /** 重力大小 m·g (N) */
  readonly gravityN: number;
  /** 是否启用了外部法向载荷覆盖 */
  readonly isNormalOverridden: boolean;
  /** 接触面实际法向支持力 N (N) */
  readonly normal: number;
  /** 外加竖直力 F_外,y = m·g - N (N)，竖直向上为正（正值表示向上卸载，负值表示向下压载） */
  readonly externalVerticalForceN: number;
  readonly muS: number;
  readonly muK: number;
  readonly fMax: number;
  readonly fK: number;
}

export function resolveFrictionLoad(params: FrictionTransitionParams): ResolvedFrictionLoad {
  const m = Math.max(0.5, params.massKg);
  const gravityN = m * G;
  const muS = Math.max(0.05, params.muStatic);
  const muK = Math.min(muS, Math.max(0.02, params.muKinetic));
  const normalOverride =
    typeof params.normalForceOverrideN === 'number' && Number.isFinite(params.normalForceOverrideN) && params.normalForceOverrideN > 0
      ? params.normalForceOverrideN
      : 0;
  const isNormalOverridden = normalOverride > 0;
  const normal = isNormalOverridden ? normalOverride : gravityN;
  const externalVerticalForceN = isNormalOverridden ? gravityN - normal : 0;
  return {
    m,
    gravityN,
    isNormalOverridden,
    normal,
    externalVerticalForceN,
    muS,
    muK,
    fMax: muS * normal,
    fK: muK * normal,
  };
}

function getPullForceAt(t: number, params: FrictionTransitionParams): number {
  if (params.driveMode === 'manual') {
    return Math.max(0, params.pullForceN);
  }
  return Math.min(MAX_PULL_RAMP_N, Math.max(0, params.rampRateNS) * t);
}

/**
 * 与实际限幅规则完全一致的自动增力起滑时刻求解：
 * 仅当增速 > 0 且量程上限 MAX_PULL_RAMP_N 严格高于 fMax 时才可能起滑。
 */
function getRampBreakawayTime(params: FrictionTransitionParams, fMax: number): number | null {
  if (params.driveMode !== 'ramp') return null;
  const rate = Math.max(0, params.rampRateNS);
  if (rate <= 1e-12 || !(fMax < MAX_PULL_RAMP_N)) return null;
  return fMax / rate;
}

function appendSample(
  samples: readonly FrictionSample[],
  sample: FrictionSample,
  force = false
): readonly FrictionSample[] {
  const last = samples[samples.length - 1];
  if (!force && last && Math.abs(last.fPull - sample.fPull) < 0.2 && Math.abs(last.fFric - sample.fFric) < 0.2) {
    return samples;
  }
  if (samples.length >= MAX_SAMPLES) {
    // 永不裁切早期静摩擦斜升与突破峰，仅刷新尾端最新点
    return [...samples.slice(0, MAX_SAMPLES - 1), sample];
  }
  return [...samples, sample];
}

/** 强制保留同一横坐标 fMax 处的突变前 (fMax, fMax) 与突变后 (fMax, fK) 真实采样对，不被去重吞并。 */
function appendBreakawayPair(
  samples: readonly FrictionSample[],
  fMax: number,
  fK: number
): readonly FrictionSample[] {
  const last = samples[samples.length - 1];
  const hasPeak = Boolean(last && Math.abs(last.fPull - fMax) < 1e-12 && Math.abs(last.fFric - fMax) < 1e-12);
  const toAdd: FrictionSample[] = hasPeak
    ? [{ fPull: fMax, fFric: fK }]
    : [
        { fPull: fMax, fFric: fMax },
        { fPull: fMax, fFric: fK },
      ];
  if (samples.length + toAdd.length > MAX_SAMPLES) {
    return [...samples.slice(0, Math.max(0, MAX_SAMPLES - toAdd.length)), ...toAdd];
  }
  return [...samples, ...toAdd];
}

/**
 * 瞬时刷新手动模式拉力（过程输入）：严格保留 t、x、v、起滑历史与既往采样，
 * 不推进虚构时间，仅按当前运动状态更新拉力、摩擦力、加速度与曲线样本。
 */
export function refreshManualPullState(
  state: FrictionTransitionState,
  params: FrictionTransitionParams
): FrictionTransitionState {
  const load = resolveFrictionLoad(params);
  const movingMass = params.apparatusMode === 'pull-board' ? 1.5 : load.m;
  const fPull = Math.max(0, params.pullForceN);
  let isSliding = state.isSliding;
  let breakawayTime = state.breakawayTime;
  let samples = state.samples;

  if (!isSliding && fPull > load.fMax) {
    isSliding = true;
    breakawayTime = breakawayTime ?? state.t;
    samples = appendBreakawayPair(samples, load.fMax, load.fK);
    samples = appendSample(samples, { fPull, fFric: load.fK }, true);
  } else if (isSliding && state.v <= 1e-9 && fPull <= load.fMax) {
    // 尚未产生速度（例如 t=0 初态）且新拉力不超最大静摩擦时回归静摩擦
    isSliding = false;
    samples = appendSample(samples, { fPull, fFric: fPull });
  } else {
    const curFric = isSliding ? load.fK : Math.min(fPull, load.fMax);
    samples = appendSample(samples, { fPull, fFric: curFric });
  }

  const frictionN = isSliding ? load.fK : Math.min(fPull, load.fMax);
  const a = isSliding ? (fPull - load.fK) / movingMass : 0;

  return {
    t: state.t,
    x: state.x,
    v: state.v,
    a,
    fPull,
    frictionN,
    maxStaticN: load.fMax,
    kineticN: load.fK,
    isSliding,
    breakawayTime,
    samples,
  };
}

export const frictionTransitionEngine: SimulationEngine<FrictionTransitionParams, FrictionTransitionState> = {
  createInitialState(params) {
    const { m, fMax, fK } = resolveFrictionLoad(params);
    const movingMass = params.apparatusMode === 'pull-board' ? 1.5 : m;
    const fPull = getPullForceAt(0, params);
    const isSliding = fPull > fMax;
    const frictionN = isSliding ? fK : fPull;
    const a = isSliding ? (fPull - fK) / movingMass : 0;
    return {
      t: 0,
      x: 0,
      v: 0,
      a,
      fPull,
      frictionN,
      maxStaticN: fMax,
      kineticN: fK,
      isSliding,
      breakawayTime: isSliding ? 0 : null,
      samples: [{ fPull, fFric: frictionN }],
    };
  },

  step(state, params, dt): StepResult<FrictionTransitionState> {
    if (dt <= 0) return { nextState: state, events: [] };

    const { m, fMax, fK } = resolveFrictionLoad(params);
    const isPullBoard = params.apparatusMode === 'pull-board';
    // 抽木板模式中下方活动木板本身质量取 1.5 kg（光滑台面），突出「无论抽板加速多快，木块测力计始终稳读 f_k」
    const movingMass = isPullBoard ? 1.5 : m;
    const events: PhysicsEvent[] = [];
    let tCur = state.t;
    let xCur = state.x;
    let vCur = state.v;
    let isSliding = state.isSliding;
    let breakawayTime = state.breakawayTime;
    let samples = state.samples;
    let remaining = dt;

    while (remaining > 1e-10) {
      const fPullStart = getPullForceAt(tCur, params);

      if (!isSliding) {
        const tEnd = tCur + remaining;
        const fPullEnd = getPullForceAt(tEnd, params);
        const tBreak = getRampBreakawayTime(params, fMax);

        if (fPullStart > fMax) {
          const eventTime = tBreak !== null ? Math.min(tCur, tBreak) : tCur;
          isSliding = true;
          breakawayTime = breakawayTime ?? eventTime;
          samples = appendBreakawayPair(samples, fMax, fK);
          if (fPullStart > fMax + 1e-12) {
            samples = appendSample(samples, { fPull: fPullStart, fFric: fK }, true);
          }
          events.push({
            id: `breakaway-${eventTime.toFixed(4)}`,
            time: eventTime,
            label: `突破最大静摩擦 f_max=${fMax.toFixed(1)}N，突降至 f_k=${fK.toFixed(1)}N`,
            metrics: { fMax, fK },
          });
          continue;
        }

        // 仅当自动增力上限严格高于 fMax 且本步终点严格超过阈值时触发；
        // 步端恰等 F(tEnd) === fMax 保持静止，下一步跨过阈值时立即在精确 tBreak 处起滑不推迟一帧。
        if (tBreak !== null && tEnd > tBreak && fPullEnd > fMax) {
          tCur = Math.max(tCur, tBreak);
          remaining = Math.max(0, tEnd - tCur);
          isSliding = true;
          breakawayTime = tBreak;
          samples = appendBreakawayPair(samples, fMax, fK);
          events.push({
            id: `breakaway-${tBreak.toFixed(4)}`,
            time: tBreak,
            label: `突破最大静摩擦 f_max=${fMax.toFixed(1)}N，突降至 f_k=${fK.toFixed(1)}N`,
            metrics: { fMax, fK },
          });
          continue;
        }

        // 保持静止静摩擦状态（含达到上限 MAX_PULL_RAMP_N <= fMax 饱和与步端恰等）
        tCur = tEnd;
        remaining = 0;
        const lastSample = samples[samples.length - 1];
        const hitCap =
          params.driveMode === 'ramp' &&
          fPullEnd >= MAX_PULL_RAMP_N &&
          (!lastSample || lastSample.fPull < MAX_PULL_RAMP_N - 1e-12);
        const hitEqual = fPullEnd === fMax && (!lastSample || lastSample.fPull < fMax - 1e-12);
        samples = appendSample(samples, { fPull: fPullEnd, fFric: fPullEnd }, hitCap || hitEqual);
        break;
      }

      // 滑动状态：a = (F_pull(t) - f_k) / movingMass，若手动模式拉力减小到小于 f_k 导致 v->0 则捕获停驻
      const subDt = Math.min(remaining, 0.01);
      const fPullMid = getPullForceAt(tCur + 0.5 * subDt, params);
      const aCur = (fPullMid - fK) / movingMass;

      if (vCur > 1e-9 && aCur < -1e-9) {
        const dtToZero = -vCur / aCur;
        if (dtToZero <= subDt + 1e-9) {
          xCur += vCur * dtToZero + 0.5 * aCur * dtToZero * dtToZero;
          vCur = 0;
          tCur += dtToZero;
          remaining = Math.max(0, remaining - dtToZero);
          if (getPullForceAt(tCur, params) <= fMax) {
            isSliding = false;
            events.push({
              id: `stick-${tCur.toFixed(4)}`,
              time: tCur,
              label: isPullBoard ? '活动木板停驻，恢复静摩擦锁定' : '木块减速停驻，恢复静摩擦锁定',
            });
          }
          continue;
        }
      }

      xCur += vCur * subDt + 0.5 * aCur * subDt * subDt;
      vCur = Math.max(0, vCur + aCur * subDt);
      tCur += subDt;
      remaining -= subDt;
      const fPullEnd = getPullForceAt(tCur, params);
      const lastSample = samples[samples.length - 1];
      const hitCap =
        params.driveMode === 'ramp' &&
        fPullEnd >= MAX_PULL_RAMP_N &&
        (!lastSample || lastSample.fPull < MAX_PULL_RAMP_N - 1e-12);
      samples = appendSample(samples, { fPull: fPullEnd, fFric: fK }, hitCap);
    }

    const finalPull = getPullForceAt(tCur, params);
    const finalFriction = isSliding ? fK : Math.min(finalPull, fMax);
    const finalAccel = isSliding ? (finalPull - fK) / movingMass : 0;

    return {
      nextState: {
        t: tCur,
        x: xCur,
        v: vCur,
        a: finalAccel,
        fPull: finalPull,
        frictionN: finalFriction,
        maxStaticN: fMax,
        kineticN: fK,
        isSliding,
        breakawayTime,
        samples,
      },
      events,
    };
  },

  computeObservables(state, params) {
    const load = resolveFrictionLoad(params);
    return {
      x: state.x,
      v: state.v,
      a: state.a,
      fPull: state.fPull,
      frictionN: state.frictionN,
      maxStaticN: state.maxStaticN,
      kineticN: state.kineticN,
      normalForceN: load.normal,
      externalVerticalForceN: load.externalVerticalForceN,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    const { m, fMax, fK } = resolveFrictionLoad(params);
    const movingMass = params.apparatusMode === 'pull-board' ? 1.5 : m;
    if (!state.isSliding) {
      const staticErr = Math.abs(state.frictionN - state.fPull) + Math.abs(state.v);
      return [
        {
          name: '静摩擦平衡关系 f_静 = F_拉 ≤ f_max 且 v = 0',
          measuredError: staticErr,
          tolerance: 1e-5,
          passed: staticErr < 1e-5 && state.frictionN <= fMax + 1e-5,
          unit: 'N',
        },
      ];
    }

    const kineticErr = Math.abs(state.frictionN - fK);
    const newtonErr = Math.abs(state.a - (state.fPull - fK) / movingMass);
    return [
      {
        name: '滑动摩擦力恒定定律 f_滑 = μ_k·N',
        measuredError: kineticErr,
        tolerance: 1e-5,
        passed: kineticErr < 1e-5,
        unit: 'N',
      },
      {
        name:
          params.apparatusMode === 'pull-board'
            ? '活动木板加速方程 a_板 = (F_抽 - f_k)/m_板（木块静止平衡 T = f_k）'
            : '滑动加速阶段牛顿第二定律 a = (F_拉 - f_k)/m',
        measuredError: newtonErr,
        tolerance: 1e-5,
        passed: newtonErr < 1e-5,
        unit: 'm/s²',
      },
    ];
  },
};
