import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type TransmissionMode = 'belt' | 'gear' | 'coaxial';

export interface CircularTransmissionParams extends Record<string, number | boolean | string> {
  mode: TransmissionMode;
  /** A 轮半径 r_A (m) */
  radiusA: number;
  /** B 轮半径 r_B (m) */
  radiusB: number;
  /** A 轮角速度 ω_A (rad/s) */
  omegaA: number;
}

export interface CircularTransmissionState {
  t: number;
  thetaA: number;
  thetaB: number;
  omegaA: number;
  omegaB: number;
  vA: number;
  vB: number;
  anA: number;
  anB: number;
  periodA: number;
  periodB: number;
}

function computeKinematics(t: number, thetaA: number, thetaB: number, params: CircularTransmissionParams): CircularTransmissionState {
  const rA = Math.max(0.2, params.radiusA);
  const rB = Math.max(0.2, params.radiusB);
  const omegaA = Math.max(0.1, params.omegaA);
  const vA = omegaA * rA;
  const anA = omegaA * omegaA * rA;

  let omegaB: number;
  if (params.mode === 'coaxial') {
    omegaB = omegaA;
  } else if (params.mode === 'gear') {
    omegaB = -(vA / rB); // 齿轮外啮合转向相反
  } else {
    omegaB = vA / rB; // 皮带不打滑同向等线速度
  }

  const vB = Math.abs(omegaB) * rB;
  const anB = omegaB * omegaB * rB;
  const periodA = (2 * Math.PI) / omegaA;
  const periodB = (2 * Math.PI) / Math.max(0.05, Math.abs(omegaB));

  return {
    t,
    thetaA,
    thetaB,
    omegaA,
    omegaB,
    vA,
    vB,
    anA,
    anB,
    periodA,
    periodB,
  };
}

export const circularTransmissionEngine: SimulationEngine<CircularTransmissionParams, CircularTransmissionState> = {
  createInitialState(params) {
    return computeKinematics(0, 0, 0, params);
  },

  step(state, params, dt): StepResult<CircularTransmissionState> {
    if (dt <= 0) return { nextState: state, events: [] };
    const kin = computeKinematics(state.t, state.thetaA, state.thetaB, params);
    const nextThetaA = state.thetaA + kin.omegaA * dt;
    const nextThetaB = state.thetaB + kin.omegaB * dt;
    return {
      nextState: computeKinematics(state.t + dt, nextThetaA, nextThetaB, params),
      events: [],
    };
  },

  computeObservables(state): Record<string, number> {
    return {
      vA: state.vA,
      vB: state.vB,
      omegaA: state.omegaA,
      omegaB: Math.abs(state.omegaB),
      anA: state.anA,
      anB: state.anB,
      periodA: state.periodA,
      periodB: state.periodB,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    if (params.mode === 'coaxial') {
      const omegaErr = Math.abs(state.omegaA - state.omegaB);
      const ratioErr = Math.abs(state.vA / Math.max(0.2, params.radiusA) - state.vB / Math.max(0.2, params.radiusB));
      return [
        {
          name: '同轴转动角速度相等 ω_A = ω_B 且 v ∝ r',
          measuredError: Math.max(omegaErr, ratioErr),
          tolerance: 1e-6,
          passed: omegaErr < 1e-6 && ratioErr < 1e-6,
          unit: 'rad/s',
        },
      ];
    }

    const vErr = Math.abs(state.vA - state.vB);
    const signOk = params.mode === 'gear' ? state.omegaA * state.omegaB < 0 : state.omegaA * state.omegaB > 0;
    return [
      {
        name: params.mode === 'gear' ? '齿轮啮合边缘线速度相等且反向转向' : '皮带传动不打滑边缘线速度相等 v_A = v_B',
        measuredError: vErr,
        tolerance: 1e-6,
        passed: vErr < 1e-6 && signOk,
        unit: 'm/s',
      },
    ];
  },
};
