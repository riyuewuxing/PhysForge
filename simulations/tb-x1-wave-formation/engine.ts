import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type WaveDirection = 'right' | 'left';

export interface WaveFormationParams extends Record<string, number | boolean | string> {
  /** 波长 λ (m) */
  wavelengthM: number;
  /** 周期 T (s) */
  periodS: number;
  /** 振幅 A (m) */
  amplitudeM: number;
  /** 追踪质点编号 (1–20) */
  probeIndex: number;
  /** 波传播方向 */
  direction: WaveDirection;
  /** 因果起振模式（展示波前逐点带动；关闭则直接展示已建立行波） */
  causalStartup: boolean;
}

export interface WaveParticleSample {
  readonly index: number;
  readonly xM: number;
  readonly yM: number;
  readonly vyMs: number;
  readonly started: boolean;
}

export interface WaveFormationState {
  t: number;
  /** 波速 v = λ / T (m/s) */
  waveSpeedMs: number;
  /** 波前已传播距离 (m) */
  wavefrontDistM: number;
  /** 波前当前在介质中的位置 x_front (m) */
  wavefrontXM: number;
  /** 25 个等距质点当前振动状态 */
  particles: readonly WaveParticleSample[];
  /** 追踪质点横坐标 x_p (m) */
  probeXM: number;
  /** 追踪质点竖直位移 y_p (m) */
  probeYM: number;
  /** 追踪质点下一瞬间竖直速度 vy_p (m/s) */
  probeVyMs: number;
  /** 追踪质点是否已被波前带动起振 */
  probeStarted: boolean;
}

export const WAVE_PARTICLE_COUNT = 25;
export const WAVE_SPACING_M = 0.25;
export const WAVE_SPAN_M = (WAVE_PARTICLE_COUNT - 1) * WAVE_SPACING_M; // 6.0 m

function evaluateWave(t: number, params: WaveFormationParams): WaveFormationState {
  const lambda = Math.max(0.2, params.wavelengthM);
  const T = Math.max(0.2, params.periodS);
  const A = Math.max(0.05, params.amplitudeM);
  const probeIdx = Math.max(1, Math.min(20, Math.round(params.probeIndex)));
  const omega = (2 * Math.PI) / T;
  const waveSpeedMs = lambda / T;

  const k = (2 * Math.PI) / lambda;
  const dirSign = params.direction === 'right' ? 1 : -1;
  const wavefrontDistM = params.causalStartup ? waveSpeedMs * t : WAVE_SPAN_M + lambda;
  const wavefrontXM =
    params.direction === 'right'
      ? Math.min(WAVE_SPAN_M, wavefrontDistM)
      : Math.max(0, WAVE_SPAN_M - wavefrontDistM);

  const particles: WaveParticleSample[] = [];
  for (let i = 0; i < WAVE_PARTICLE_COUNT; i++) {
    const xM = i * WAVE_SPACING_M;
    let started = true;
    let yM = 0;
    let vyMs = 0;
    if (params.causalStartup) {
      const distFromSource = params.direction === 'right' ? xM : WAVE_SPAN_M - xM;
      const tau = t - distFromSource / waveSpeedMs;
      started = tau >= 0;
      yM = started ? A * Math.sin(omega * tau) : 0;
      vyMs = started ? A * omega * Math.cos(omega * tau) : 0;
    } else {
      // 已建立稳态行波：t=0 时向右与向左保持同一空间波形 A sin(kx)，质点速度严格反向
      const phase = k * xM - dirSign * omega * t;
      yM = A * Math.sin(phase);
      vyMs = -dirSign * A * omega * Math.cos(phase);
    }
    particles.push({ index: i, xM, yM, vyMs, started });
  }

  const probe = particles[probeIdx]!;
  return {
    t,
    waveSpeedMs,
    wavefrontDistM,
    wavefrontXM,
    particles,
    probeXM: probe.xM,
    probeYM: probe.yM,
    probeVyMs: probe.vyMs,
    probeStarted: probe.started,
  };
}

export const waveFormationEngine: SimulationEngine<WaveFormationParams, WaveFormationState> = {
  createInitialState(params) {
    return evaluateWave(0, params);
  },

  step(state, params, dt): StepResult<WaveFormationState> {
    if (dt <= 0) return { nextState: state, events: [] };
    return {
      nextState: evaluateWave(state.t + dt, params),
      events: [],
    };
  },

  computeObservables(state) {
    return {
      waveSpeedMs: state.waveSpeedMs,
      probeYM: state.probeYM,
      probeVyMs: state.probeVyMs,
      wavefrontXM: state.wavefrontXM,
      sourceYM: state.particles[0]?.yM ?? 0,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    const expectedV = params.wavelengthM / params.periodS;
    const speedErr = Math.abs(state.waveSpeedMs - expectedV);

    let maxPosErr = 0;
    let maxAmpExcess = 0;
    for (let i = 0; i < WAVE_PARTICLE_COUNT; i++) {
      const p = state.particles[i]!;
      maxPosErr = Math.max(maxPosErr, Math.abs(p.xM - i * WAVE_SPACING_M));
      maxAmpExcess = Math.max(maxAmpExcess, Math.abs(p.yM) - params.amplitudeM);
    }

    // 波前因果性检验：波前未到质点静止
    let causalViolation = 0;
    for (const p of state.particles) {
      if (!p.started && (Math.abs(p.yM) > 1e-12 || Math.abs(p.vyMs) > 1e-12)) {
        causalViolation += 1;
      }
    }

    return [
      {
        name: '波速波长周期基本关系 v = λ / T',
        measuredError: speedErr,
        tolerance: 1e-7,
        passed: speedErr < 1e-7,
        unit: 'm/s',
      },
      {
        name: '质点只上下振动绝不随波横向迁移（x_i 恒定）',
        measuredError: maxPosErr,
        tolerance: 1e-9,
        passed: maxPosErr < 1e-9 && maxAmpExcess <= 1e-9,
        unit: 'm',
      },
      {
        name: '带动起振因果性（波前未到达质点静止于平衡位置）',
        measuredError: causalViolation,
        tolerance: 0,
        passed: causalViolation === 0,
      },
    ];
  },
};
