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
  hitEndStop: boolean;
  breakawayTime: number | null;
  samples: readonly FrictionSample[];
}

const G = 9.8;
const MAX_PULL_RAMP_N = 40;
/** 桌面长木板有效物理滑行/抽出行程 (m)：既满足 6s 级教学与单测，又避免桌面实验跑到上百米 */
export const FRICTION_TRACK_MAX_X_M = 4.0;
const MAX_SAMPLES = 600;

function effectiveParams(params: FrictionTransitionParams): {
  m: number;
  muS: number;
  muK: number;
  fMax: number;
  fK: number;
} {
  const m = Math.max(0.5, params.massKg);
  const muS = Math.max(0.05, params.muStatic);
  const muK = Math.min(muS, Math.max(0.02, params.muKinetic));
  const normal = m * G;
  return { m, muS, muK, fMax: muS * normal, fK: muK * normal };
}

function getPullForceAt(t: number, params: FrictionTransitionParams): number {
  if (params.driveMode === 'manual') {
    return Math.max(0, params.pullForceN);
  }
  return Math.min(MAX_PULL_RAMP_N, Math.max(0, params.rampRateNS) * t);
}

function appendSample(samples: readonly FrictionSample[], sample: FrictionSample): readonly FrictionSample[] {
  const last = samples[samples.length - 1];
  if (last && Math.abs(last.fPull - sample.fPull) < 0.2 && Math.abs(last.fFric - sample.fFric) < 0.2) {
    return samples;
  }
  if (samples.length >= MAX_SAMPLES) {
    // 永不裁切早期静摩擦斜升与突破峰，仅刷新尾端最新点
    return [...samples.slice(0, MAX_SAMPLES - 1), sample];
  }
  return [...samples, sample];
}

export const frictionTransitionEngine: SimulationEngine<FrictionTransitionParams, FrictionTransitionState> = {
  createInitialState(params) {
    const { m, fMax, fK } = effectiveParams(params);
    const fPull = getPullForceAt(0, params);
    const isSliding = fPull > fMax;
    const frictionN = isSliding ? fK : fPull;
    const a = isSliding ? (fPull - fK) / m : 0;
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
      hitEndStop: false,
      breakawayTime: isSliding ? 0 : null,
      samples: [{ fPull, fFric: frictionN }],
    };
  },

  step(state, params, dt): StepResult<FrictionTransitionState> {
    if (dt <= 0) return { nextState: state, events: [] };

    const { m, fMax, fK } = effectiveParams(params);
    const isPullBoard = params.apparatusMode === 'pull-board';
    // 抽木板模式中下方活动木板本身质量取 1.5 kg（光滑台面），突出「无论抽板加速多快，木块测力计始终稳读 f_k」
    const movingMass = isPullBoard ? 1.5 : m;
    const events: PhysicsEvent[] = [];
    let tCur = state.t;
    let xCur = state.x;
    let vCur = state.v;
    let isSliding = state.isSliding;
    let hitEndStop = state.hitEndStop;
    let breakawayTime = state.breakawayTime;
    let samples = state.samples;
    let remaining = dt;

    while (remaining > 1e-10) {
      if (hitEndStop) {
        tCur += remaining;
        remaining = 0;
        const fPullEnd = getPullForceAt(tCur, params);
        samples = appendSample(samples, { fPull: fPullEnd, fFric: isSliding ? fK : Math.min(fPullEnd, fMax) });
        break;
      }

      const fPullStart = getPullForceAt(tCur, params);

      if (!isSliding) {
        if (fPullStart > fMax) {
          isSliding = true;
          breakawayTime = breakawayTime ?? tCur;
          samples = appendSample(samples, { fPull: fMax, fFric: fMax });
          samples = appendSample(samples, { fPull: fPullStart, fFric: fK });
          events.push({
            id: `breakaway-${tCur.toFixed(4)}`,
            time: tCur,
            label: `突破最大静摩擦 f_max=${fMax.toFixed(1)}N，突降至 f_k=${fK.toFixed(1)}N`,
            metrics: { fMax, fK },
          });
          continue;
        }

        if (params.driveMode === 'ramp' && params.rampRateNS > 1e-6 && fPullStart < fMax) {
          const tBreak = fMax / params.rampRateNS;
          const dtToBreak = tBreak - tCur;
          if (dtToBreak > 1e-9 && dtToBreak <= remaining + 1e-9) {
            tCur = tBreak;
            remaining = Math.max(0, remaining - dtToBreak);
            isSliding = true;
            breakawayTime = tBreak;
            samples = appendSample(samples, { fPull: fMax, fFric: fMax });
            samples = appendSample(samples, { fPull: fMax + 0.01, fFric: fK });
            events.push({
              id: `breakaway-${tBreak.toFixed(4)}`,
              time: tBreak,
              label: `突破最大静摩擦 f_max=${fMax.toFixed(1)}N，突降至 f_k=${fK.toFixed(1)}N`,
              metrics: { fMax, fK },
            });
            continue;
          }
        }

        // 保持静止静摩擦状态
        tCur += remaining;
        remaining = 0;
        const fPullEnd = getPullForceAt(tCur, params);
        samples = appendSample(samples, { fPull: fPullEnd, fFric: fPullEnd });
        break;
      }

      // 滑动状态：a = (F_pull(t) - f_k) / movingMass，若手动模式拉力减小到小于 f_k 导致 v->0 则捕获停驻
      const subDt = Math.min(remaining, 0.01);
      const fPullMid = getPullForceAt(tCur + 0.5 * subDt, params);
      const aCur = (fPullMid - fK) / movingMass;

      if (vCur > 1e-9 && aCur < -1e-9) {
        const dtToZero = -vCur / aCur;
        if (dtToZero <= subDt + 1e-9) {
          xCur = Math.min(FRICTION_TRACK_MAX_X_M, xCur + vCur * dtToZero + 0.5 * aCur * dtToZero * dtToZero);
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

      const nextX = xCur + vCur * subDt + 0.5 * aCur * subDt * subDt;
      const nextV = Math.max(0, vCur + aCur * subDt);
      tCur += subDt;
      remaining -= subDt;
      if (nextX >= FRICTION_TRACK_MAX_X_M) {
        xCur = FRICTION_TRACK_MAX_X_M;
        vCur = 0;
        hitEndStop = true;
        events.push({
          id: `end-stop-${tCur.toFixed(4)}`,
          time: tCur,
          label: isPullBoard ? '长木板已抽出最大行程' : '木块已滑抵长木板右端缓冲挡板',
        });
      } else {
        xCur = nextX;
        vCur = nextV;
      }
      const fPullEnd = getPullForceAt(tCur, params);
      samples = appendSample(samples, { fPull: fPullEnd, fFric: fK });
    }

    const finalPull = getPullForceAt(tCur, params);
    const finalFriction = isSliding ? fK : Math.min(finalPull, fMax);
    const finalAccel = hitEndStop ? 0 : isSliding ? (finalPull - fK) / movingMass : 0;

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
        hitEndStop,
        breakawayTime,
        samples,
      },
      events,
    };
  },

  computeObservables(state, params) {
    const { m } = effectiveParams(params);
    return {
      x: state.x,
      v: state.v,
      a: state.a,
      fPull: state.fPull,
      frictionN: state.frictionN,
      maxStaticN: state.maxStaticN,
      kineticN: state.kineticN,
      normalForceN: m * G,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    const { m, fMax, fK } = effectiveParams(params);
    const movingMass = params.apparatusMode === 'pull-board' ? 1.5 : m;
    if (state.hitEndStop) {
      const stopErr = Math.abs(state.x - FRICTION_TRACK_MAX_X_M) + Math.abs(state.v) + Math.abs(state.a);
      return [
        {
          name: '行程终点缓冲止挡（x = L_板，v = 0）',
          measuredError: stopErr,
          tolerance: 1e-5,
          passed: stopErr < 1e-5,
          unit: 'm',
        },
      ];
    }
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
