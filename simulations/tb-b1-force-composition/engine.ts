import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type ForceCompositionMode = 'composition' | 'incline-decompose';

export interface ForceCompositionParams extends Record<string, number | boolean | string> {
  mode: ForceCompositionMode;
  /** 分力 F₁ 大小 (N) */
  f1N: number;
  /** 分力 F₂ 大小 (N) */
  f2N: number;
  /** 两分力夹角 θ (°) */
  angleDeg: number;
  /** 斜面倾角 θ (°) */
  inclineDeg: number;
  /** 斜面木块质量 m (kg) */
  massKg: number;
}

export interface ForceCompositionState {
  t: number;
  fx: number;
  fy: number;
  /** 合力大小 F (N) */
  resultantN: number;
  /** 合力与 F₁ 夹角 (°)；当 resultantDirectionDefined=false 时保留有限占位值 0，消费方必须显示“无定义” */
  resultantAngleDeg: number;
  /** 合力方向是否数学有定义（F > 1e-9 N 为 true，零合力为 false） */
  resultantDirectionDefined: boolean;
  /** 重力 G (N) */
  gravityN: number;
  /** 沿斜面向下分力 G₁ = G sinθ (N) */
  gParallelN: number;
  /** 垂直斜面分力 G₂ = G cosθ (N) */
  gPerpN: number;
}

const G = 9.8;

function computeStaticState(t: number, params: ForceCompositionParams): ForceCompositionState {
  const thetaRad = (params.angleDeg * Math.PI) / 180;
  const fx = params.f1N + params.f2N * Math.cos(thetaRad);
  const fy = params.f2N * Math.sin(thetaRad);
  const resultantN = Math.hypot(fx, fy);
  const resultantDirectionDefined = resultantN > 1e-9;
  const resultantAngleDeg = resultantDirectionDefined ? (Math.atan2(fy, fx) * 180) / Math.PI : 0;

  const gravityN = Math.max(0.5, params.massKg) * G;
  const incRad = (params.inclineDeg * Math.PI) / 180;
  const gParallelN = gravityN * Math.sin(incRad);
  const gPerpN = gravityN * Math.cos(incRad);

  return {
    t,
    fx,
    fy,
    resultantN,
    resultantAngleDeg,
    resultantDirectionDefined,
    gravityN,
    gParallelN,
    gPerpN,
  };
}

export const forceCompositionEngine: SimulationEngine<ForceCompositionParams, ForceCompositionState> = {
  createInitialState(params) {
    return computeStaticState(0, params);
  },

  step(state, params, dt): StepResult<ForceCompositionState> {
    if (dt <= 0) return { nextState: state, events: [] };
    return {
      nextState: computeStaticState(state.t + dt, params),
      events: [],
    };
  },

  computeObservables(state, params) {
    return {
      f1N: params.f1N,
      f2N: params.f2N,
      angleDeg: params.angleDeg,
      resultantN: state.resultantN,
      resultantAngleDeg: state.resultantAngleDeg,
      resultantDirectionDefined: state.resultantDirectionDefined ? 1 : 0,
      gravityN: state.gravityN,
      gParallelN: state.gParallelN,
      gPerpN: state.gPerpN,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    if (params.mode === 'incline-decompose') {
      const reconG = Math.hypot(state.gParallelN, state.gPerpN);
      const err = Math.abs(reconG - state.gravityN);
      return [
        {
          name: '斜面重力正交分解恒等式 √(G₁² + G₂²) = mg',
          measuredError: err,
          tolerance: 1e-6,
          passed: err < 1e-6,
          unit: 'N',
        },
      ];
    }

    const thetaRad = (params.angleDeg * Math.PI) / 180;
    const expectedF = Math.sqrt(
      Math.max(0, params.f1N * params.f1N + params.f2N * params.f2N + 2 * params.f1N * params.f2N * Math.cos(thetaRad))
    );
    const lawErr = Math.abs(state.resultantN - expectedF);
    const minF = Math.abs(params.f1N - params.f2N);
    const maxF = params.f1N + params.f2N;
    const rangeOk = state.resultantN >= minF - 1e-6 && state.resultantN <= maxF + 1e-6;
    return [
      {
        name: '平行四边形定则余弦律 F = √(F₁² + F₂² + 2F₁F₂cosθ)',
        measuredError: lawErr,
        tolerance: 1e-6,
        passed: lawErr < 1e-6,
        unit: 'N',
      },
      {
        name: '合力范围不等式 |F₁ - F₂| ≤ F ≤ F₁ + F₂',
        measuredError: rangeOk ? 0 : 1,
        tolerance: 1e-6,
        passed: rangeOk,
        unit: 'N',
      },
    ];
  },
};
