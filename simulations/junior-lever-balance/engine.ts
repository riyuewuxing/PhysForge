import { degToRad, evaluateLeverBalance } from '@physforge/physics-core';
import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export interface LeverBalanceParams extends Record<string, number | boolean | string> {
  fulcrumX: number;
  leftForceN: number;
  leftArmM: number;
  leftAngleDeg: number;
  rightForceN: number;
  rightArmM: number;
  rightAngleDeg: number;
}

export interface LeverBalanceState {
  t: number;
  tiltRad: number;
  omega: number;
  leftTorqueNm: number;
  rightTorqueNm: number;
  netTorqueNm: number;
  leftPerpArmM: number;
  rightPerpArmM: number;
  balanced: boolean;
  /** 1 = ccw (left down), -1 = cw (right down), 0 = balanced */
  tiltSign: 1 | -1 | 0;
}

const MAX_TILT = degToRad(22);

function evalTorque(p: LeverBalanceParams, tiltRad = 0) {
  const fL = Math.max(0, Number.isFinite(p.leftForceN) ? p.leftForceN : 2);
  const fR = Math.max(0, Number.isFinite(p.rightForceN) ? p.rightForceN : 3);
  const aL = Math.max(0, Number.isFinite(p.leftArmM) ? p.leftArmM : 0.3);
  const aR = Math.max(0, Number.isFinite(p.rightArmM) ? p.rightArmM : 0.2);
  const tL = degToRad(Number.isFinite(p.leftAngleDeg) ? p.leftAngleDeg : 0);
  const tR = degToRad(Number.isFinite(p.rightAngleDeg) ? p.rightAngleDeg : 0);

  // Fulcrum shift shifts effective arm coords from the lever center; exact 2D r x F includes bar tilt
  const shift = Number.isFinite(p.fulcrumX) ? p.fulcrumX : 0;
  const effLeftX = -(aL + shift);
  const effRightX = aR - shift;
  const cosB = Math.cos(tiltRad);
  const sinB = Math.sin(tiltRad);
  const fxL = fL * Math.sin(tL);
  const fyL = -fL * Math.cos(tL);
  const fxR = fR * Math.sin(tR);
  const fyR = -fR * Math.cos(tR);
  const leftTorqueNm = effLeftX * (cosB * fyL - sinB * fxL);
  const rightTorqueNm = effRightX * (cosB * fyR - sinB * fxR);
  const netTorqueNm = leftTorqueNm + rightTorqueNm;
  const leftPerpArmM = Math.abs(effLeftX * (cosB * Math.cos(tL) + sinB * Math.sin(tL)));
  const rightPerpArmM = Math.abs(effRightX * (cosB * Math.cos(tR) + sinB * Math.sin(tR)));
  const balanced = Math.abs(netTorqueNm) < 1e-6;
  const tiltSign: 1 | -1 | 0 = balanced ? 0 : netTorqueNm > 0 ? 1 : -1;

  // Preserve evaluateLeverBalance reference for horizontal zero-tilt consistency checks
  if (tiltRad === 0) {
    const total = evaluateLeverBalance([
      { armX: effLeftX, fx: fxL, fy: fyL },
      { armX: effRightX, fx: fxR, fy: fyR },
    ]);
    return {
      leftTorqueNm,
      rightTorqueNm,
      netTorqueNm: total.netTorqueNm,
      leftPerpArmM,
      rightPerpArmM,
      balanced: total.balanced,
      tiltSign: total.balanced ? (0 as const) : total.tilt === 'ccw' ? (1 as const) : (-1 as const),
    };
  }

  return { leftTorqueNm, rightTorqueNm, netTorqueNm, leftPerpArmM, rightPerpArmM, balanced, tiltSign };
}

export function createInitialState(p: LeverBalanceParams): LeverBalanceState {
  const q = evalTorque(p, 0);
  return { t: 0, tiltRad: 0, omega: 0, ...q };
}

export function stepLeverBalance(s: LeverBalanceState, p: LeverBalanceParams, dt: number): StepResult<LeverBalanceState> {
  if (!Number.isFinite(dt) || dt < 0) throw new RangeError(`Invalid dt: ${dt}`);
  if (dt === 0) return { nextState: s, events: [] };
  const sub = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / sub;
  let tilt = s.tiltRad;
  let omega = s.omega;
  for (let i = 0; i < sub; i++) {
    const qSub = evalTorque(p, tilt);
    const restore = qSub.balanced ? -3.5 * tilt : -0.45 * tilt;
    const alpha = (qSub.netTorqueNm + restore - 2.6 * omega) / 0.18;
    omega += alpha * h;
    tilt += omega * h;
    if (tilt > MAX_TILT) { tilt = MAX_TILT; if (omega > 0) omega = 0; }
    if (tilt < -MAX_TILT) { tilt = -MAX_TILT; if (omega < 0) omega = 0; }
  }
  const q = evalTorque(p, tilt);
  return { nextState: { t: s.t + dt, tiltRad: tilt, omega, ...q }, events: [], advancedTime: dt };
}

export function computeObservables(s: LeverBalanceState): Record<string, number> {
  return {
    leftTorqueNm: s.leftTorqueNm,
    rightTorqueNm: s.rightTorqueNm,
    netTorqueNm: s.netTorqueNm,
    leftPerpArmM: s.leftPerpArmM,
    rightPerpArmM: s.rightPerpArmM,
    tiltDeg: (s.tiltRad * 180) / Math.PI,
    balanced: s.balanced ? 1 : 0,
  };
}

export function checkInvariants(s: LeverBalanceState): InvariantReport[] {
  const err = Math.abs(s.leftTorqueNm + s.rightTorqueNm - s.netTorqueNm);
  return [{ name: '力矩叠加一致性', unit: 'N·m', measuredError: err, tolerance: 1e-9, passed: err < 1e-9 }];
}

export const leverBalanceEngine: SimulationEngine<LeverBalanceParams, LeverBalanceState> = {
  createInitialState,
  step: stepLeverBalance,
  computeObservables,
  checkInvariants,
};
