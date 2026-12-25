import {
  CLASSROOM_GRAVITY as g,
  computeDangleStickEnergy,
  getAttachmentPoint,
  getStickInertia,
  stepDangleStick,
  type DangleStickParams,
  type DangleStickState,
} from '@physforge/physics-core';
import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export interface DangleStickSimParams extends Record<string, number | boolean | string> {
  massKg: number;
  lengthM: number;
  stiffnessK: number;
  restLengthM: number;
  inertiaFactor: number;
  initOffsetX: number;
  initOffsetY: number;
  initAngleOffsetDeg: number;
}

export interface DangleStickSimState {
  readonly stick: DangleStickState;
  readonly initialEnergyJ: number;
  readonly energyJ: number;
  readonly transKeJ: number;
  readonly rotKeJ: number;
  readonly gravPeJ: number;
  readonly springPeJ: number;
  readonly energyRelErr: number;
  readonly springExtensionM: number;
  readonly springForceN: number;
  readonly torqueNm: number;
  readonly stickLengthM: number;
  readonly trail: readonly { readonly x: number; readonly y: number; readonly thetaOff: number; readonly omega: number }[];
}

const ANCHOR_X = 0;
const ANCHOR_Y = 1.1;
const MAX_TRAIL = 260;

function toCoreParams(p: DangleStickSimParams): DangleStickParams {
  return {
    massKg: Math.max(0.2, Number.isFinite(p.massKg) ? p.massKg : 1),
    lengthM: Math.max(0.3, Number.isFinite(p.lengthM) ? p.lengthM : 1.0),
    stiffnessK: Math.max(5, Number.isFinite(p.stiffnessK) ? p.stiffnessK : 40),
    restLengthM: Math.max(0.1, Number.isFinite(p.restLengthM) ? p.restLengthM : 0.45),
    anchorX: ANCHOR_X,
    anchorY: ANCHOR_Y,
    gravityG: g,
    inertiaFactor: Math.max(0.25, Number.isFinite(p.inertiaFactor) ? p.inertiaFactor : 1),
  };
}

function enrichState(
  stick: DangleStickState,
  p: DangleStickSimParams,
  initialEnergyJ: number,
  prevTrail: readonly { readonly x: number; readonly y: number; readonly thetaOff: number; readonly omega: number }[]
): DangleStickSimState {
  const cp = toCoreParams(p);
  const e = computeDangleStickEnergy(stick, cp);
  const a = getAttachmentPoint(stick, cp);
  const half = cp.lengthM * 0.5;
  const rx = a.x - stick.x;
  const ry = a.y - stick.y;
  const dx = cp.anchorX - a.x;
  const dy = cp.anchorY - a.y;
  const dist = Math.hypot(dx, dy);
  const ext = dist - cp.restLengthM;
  const fMag = dist > 1e-9 ? cp.stiffnessK * ext : 0;
  const fx = dist > 1e-9 ? (fMag * dx) / dist : 0;
  const fy = dist > 1e-9 ? (fMag * dy) / dist : 0;
  const torqueNm = rx * fy - ry * fx;
  const endB = { x: stick.x - half * Math.cos(stick.theta), y: stick.y - half * Math.sin(stick.theta) };
  const stickLengthM = Math.hypot(a.x - endB.x, a.y - endB.y);
  const denom = Math.max(1, Math.abs(initialEnergyJ));
  const energyRelErr = Math.abs(e.total - initialEnergyJ) / denom;
  const thetaOff = stick.theta - Math.PI * 0.5;
  const last = prevTrail[prevTrail.length - 1];
  const shouldAppend = !last || Math.hypot(stick.x - last.x, stick.y - last.y) > 0.008 || Math.abs(thetaOff - last.thetaOff) > 0.015;
  const nextTrail = shouldAppend
    ? [...prevTrail.slice(-(MAX_TRAIL - 1)), { x: stick.x, y: stick.y, thetaOff, omega: stick.omega }]
    : prevTrail;

  return {
    stick,
    initialEnergyJ,
    energyJ: e.total,
    transKeJ: e.transKe,
    rotKeJ: e.rotKe,
    gravPeJ: e.gravPe,
    springPeJ: e.springPe,
    energyRelErr,
    springExtensionM: ext,
    springForceN: fMag,
    torqueNm,
    stickLengthM,
    trail: nextTrail,
  };
}

export function createInitialState(p: DangleStickSimParams): DangleStickSimState {
  const cp = toCoreParams(p);
  const eqExt = (cp.massKg * cp.gravityG) / cp.stiffnessK;
  const eqAttachY = cp.anchorY - (cp.restLengthM + eqExt);
  const eqComY = eqAttachY - cp.lengthM * 0.5;
  const theta = Math.PI * 0.5 + ((Number.isFinite(p.initAngleOffsetDeg) ? p.initAngleOffsetDeg : 0) * Math.PI) / 180;
  const stick: DangleStickState = {
    t: 0,
    x: (Number.isFinite(p.initOffsetX) ? p.initOffsetX : 0),
    y: eqComY + (Number.isFinite(p.initOffsetY) ? p.initOffsetY : 0),
    theta,
    vx: 0,
    vy: 0,
    omega: 0,
    singular: false,
  };
  const e0 = computeDangleStickEnergy(stick, cp).total;
  return enrichState(stick, p, e0, []);
}

export function stepDangleStickSim(
  state: DangleStickSimState,
  p: DangleStickSimParams,
  dt: number
): StepResult<DangleStickSimState> {
  if (!Number.isFinite(dt) || dt < 0) throw new RangeError(`Invalid dt: ${dt}`);
  if (dt === 0 || state.stick.singular) {
    return { nextState: state, events: [], halt: state.stick.singular || undefined, advancedTime: 0 };
  }
  const cp = toCoreParams(p);
  const nextStick = stepDangleStick(state.stick, cp, dt);
  const next = enrichState(nextStick, p, state.initialEnergyJ, state.trail);
  return {
    nextState: next,
    events: nextStick.singular
      ? [{ id: 'dangle-singular', time: nextStick.t, label: '弹簧长度趋零（奇异停驻）', position: { x: nextStick.x, y: nextStick.y } }]
      : [],
    advancedTime: nextStick.t - state.stick.t,
    halt: nextStick.singular || undefined,
  };
}

export function computeObservables(state: DangleStickSimState, p: DangleStickSimParams): Record<string, number> {
  const cp = toCoreParams(p);
  return {
    stickLengthM: state.stickLengthM,
    springExtensionM: state.springExtensionM,
    springForceN: state.springForceN,
    torqueNm: state.torqueNm,
    totalEnergyJ: state.energyJ,
    transKeJ: state.transKeJ,
    rotKeJ: state.rotKeJ,
    gravPeJ: state.gravPeJ,
    springPeJ: state.springPeJ,
    energyRelErr: state.energyRelErr,
    thetaDeg: ((state.stick.theta - Math.PI * 0.5) * 180) / Math.PI,
    omegaRadS: state.stick.omega,
    inertiaKgM2: getStickInertia(cp),
    singular: state.stick.singular ? 1 : 0,
  };
}

export function checkInvariants(state: DangleStickSimState, _initial: DangleStickSimState, p: DangleStickSimParams): InvariantReport[] {
  const lenErr = Math.abs(state.stickLengthM - Math.max(0.3, p.lengthM));
  return [
    {
      name: '总机械能守恒相对误差',
      unit: '',
      measuredError: state.energyRelErr,
      tolerance: 1e-4,
      passed: state.energyRelErr < 1e-4,
    },
    {
      name: '刚杆长度约束误差',
      unit: 'm',
      measuredError: lenErr,
      tolerance: 1e-9,
      passed: lenErr < 1e-9,
    },
  ];
}

export const dangleStickSimEngine: SimulationEngine<DangleStickSimParams, DangleStickSimState> = {
  createInitialState,
  step: stepDangleStickSim,
  computeObservables,
  checkInvariants,
};
