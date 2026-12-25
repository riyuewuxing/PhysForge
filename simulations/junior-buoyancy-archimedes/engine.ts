import { bisectEvent, CLASSROOM_GRAVITY as g, evaluateArchimedesBuoyancy } from '@physforge/physics-core';
import type { InvariantReport, PhysicsEvent, SimulationEngine, StepResult } from '@physforge/sim-sdk';
import { cubeSideM, TANK_DEPTH_M, TOP_LIMIT_Y_M } from './geometry.js';

export type BuoyancyMode = 'measured' | 'free';

export interface BuoyancyParams extends Record<string, number | boolean | string> {
  mode: BuoyancyMode;
  liquidDensityKgM3: number;
  objectDensityKgM3: number;
  objectVolumeCm3: number;
  /** Controlled immersion fraction [0, 1] used for initial rope length in measured mode */
  submergedFraction: number;
  /** Target center depth below free surface (m) after full immersion (proves depth-independence) */
  depthM: number;
}

export interface BuoyancyState {
  t: number;
  /** Object center y (m), water surface y = 0, positive up */
  y: number;
  vy: number;
  depthM: number;
  submergedFraction: number;
  displacedVolumeCm3: number;
  buoyancyN: number;
  weightN: number;
  /** Spring scale tension (N): strictly >= 0, zero when unattached or slack */
  scaleReadingN: number;
  /** Whether a spring scale is physically attached (true iff mode === 'measured') */
  isScaleAttached: boolean;
  /** True when the attached upper rope goes slack (buoyancy exceeds weight or block rises above ropeHangY) */
  isRopeSlack: boolean;
  /** Lowermost center y allowed by the taut upper rope in measured mode (m) */
  ropeHangY: number;
  /** Upward tank-bottom normal support force (N) */
  normalForceN: number;
  /** Viscous fluid/air drag force (N, signed opposite vy) */
  dragForceN: number;
  /** Whether the block rests on or touches the tank bottom */
  atBottom: boolean;
  /** Exact net vertical force F浮 + F示 + F支 + F阻 - G (N) */
  netForceN: number;
  floatFraction: number;
  /** 1 = float, 0 = neutral, -1 = sink */
  regime: 1 | 0 | -1;
}

const FORCE_EPS = 1e-12;
const POS_EPS = 1e-12;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function safeParams(p: BuoyancyParams) {
  return {
    mode: p.mode === 'free' ? ('free' as const) : ('measured' as const),
    rhoLiq: Math.max(0, Number.isFinite(p.liquidDensityKgM3) ? p.liquidDensityKgM3 : 1000),
    rhoObj: Math.max(10, Number.isFinite(p.objectDensityKgM3) ? p.objectDensityKgM3 : 2500),
    volCm3: Math.max(10, Number.isFinite(p.objectVolumeCm3) ? p.objectVolumeCm3 : 100),
    subFrac: clamp(Number.isFinite(p.submergedFraction) ? p.submergedFraction : 1, 0, 1),
    depthM: clamp(Number.isFinite(p.depthM) ? p.depthM : 0.18, 0, 0.55),
  };
}

function computeRopeHangY(sp: ReturnType<typeof safeParams>): number {
  const hObj = cubeSideM(sp.volCm3);
  const bottomY = -TANK_DEPTH_M + hObj * 0.5;
  const rawY =
    sp.subFrac < 1
      ? hObj * (0.5 - sp.subFrac)
      : -Math.max(hObj * 0.5, sp.depthM);
  return clamp(rawY, bottomY, TOP_LIMIT_Y_M);
}

function viscousDragN(subFrac: number, massKg: number, vy: number): number {
  if (vy === 0) return 0;
  const c = (subFrac > 0 ? 4.2 * subFrac + 0.15 : 0.15) * massKg;
  return -c * vy;
}

function buildState(t: number, y: number, vy: number, p: BuoyancyParams): BuoyancyState {
  const sp = safeParams(p);
  const volM3 = sp.volCm3 * 1e-6;
  const hObj = cubeSideM(sp.volCm3);
  const massKg = sp.rhoObj * volM3;
  const bottomY = -TANK_DEPTH_M + hObj * 0.5;
  const ropeHangY = computeRopeHangY(sp);
  const clampedY = clamp(y, bottomY, TOP_LIMIT_Y_M);
  const subFrac = clamp((hObj * 0.5 - clampedY) / Math.max(1e-6, hObj), 0, 1);

  const res = evaluateArchimedesBuoyancy({
    liquidDensityKgM3: sp.rhoLiq,
    objectVolumeM3: volM3,
    objectDensityKgM3: sp.rhoObj,
    submergedFraction: subFrac,
    gravityG: g,
  });

  const regime: 1 | 0 | -1 = res.state === 'float' ? 1 : res.state === 'sink' ? -1 : 0;
  const effectiveDepth = Math.max(0, -clampedY);
  const isScaleAttached = sp.mode === 'measured';

  // Upper rope is a unilateral tension constraint: it can ONLY pull upward (T >= 0).
  // It is taut only when attached, at the rope hang elevation, stationary, and F_浮 <= G.
  const atRopeLimit = isScaleAttached && clampedY <= ropeHangY + POS_EPS && Math.abs(vy) <= POS_EPS;
  const ropeCanHold = atRopeLimit && res.buoyancyN <= res.weightN + FORCE_EPS;
  const isRopeSlack = isScaleAttached && !ropeCanHold;

  let scaleReadingN = 0;
  let normalForceN = 0;
  let dragForceN = 0;
  let atBottom = false;
  let netForceN = 0;

  if (ropeCanHold) {
    // Static equilibrium suspended by taut upper spring scale (rope tension T = max(0, G - F_浮))
    scaleReadingN = Math.max(0, res.weightN - res.buoyancyN);
    atBottom = false;
    netForceN = scaleReadingN + res.buoyancyN - res.weightN;
  } else {
    // Unconstrained vertical motion (either free mode or slack upper rope in measured mode)
    dragForceN = viscousDragN(subFrac, massKg, vy);
    atBottom = clampedY <= bottomY + POS_EPS && vy <= POS_EPS;
    const unconstrainedNet = res.buoyancyN - res.weightN + dragForceN;
    if (atBottom && unconstrainedNet < 0) {
      normalForceN = -unconstrainedNet;
      netForceN = 0;
    } else {
      netForceN = unconstrainedNet;
    }
  }

  return {
    t,
    y: clampedY,
    vy,
    depthM: effectiveDepth,
    submergedFraction: subFrac,
    displacedVolumeCm3: res.displacedVolumeM3 * 1e6,
    buoyancyN: res.buoyancyN,
    weightN: res.weightN,
    scaleReadingN,
    isScaleAttached,
    isRopeSlack,
    ropeHangY,
    normalForceN,
    dragForceN,
    atBottom,
    netForceN,
    floatFraction: res.floatFraction,
    regime,
  };
}

export function createInitialState(params: BuoyancyParams): BuoyancyState {
  const sp = safeParams(params);
  const hObj = cubeSideM(sp.volCm3);
  if (sp.mode === 'measured') {
    const ropeHangY = computeRopeHangY(sp);
    return buildState(0, ropeHangY, 0, params);
  }
  // Free mode: start partially submerged near surface so user observes float/sink dynamics immediately
  return buildState(0, -hObj * 0.15, 0, params);
}

interface YvPoint {
  y: number;
  vy: number;
}

export function stepBuoyancy(
  state: BuoyancyState,
  params: BuoyancyParams,
  dt: number
): StepResult<BuoyancyState> {
  if (!Number.isFinite(dt) || dt < 0) throw new RangeError(`Invalid dt: ${dt}`);
  const sp = safeParams(params);
  if (dt === 0) return { nextState: state, events: [] };

  const volM3 = sp.volCm3 * 1e-6;
  const hObj = cubeSideM(sp.volCm3);
  const massKg = sp.rhoObj * volM3;
  const weightN = massKg * g;
  const bottomY = -TANK_DEPTH_M + hObj * 0.5;
  const ropeHangY = computeRopeHangY(sp);
  const isScaleAttached = sp.mode === 'measured';

  const accel = (cy: number, cv: number) => {
    const frac = clamp((hObj * 0.5 - cy) / Math.max(1e-6, hObj), 0, 1);
    const fb = sp.rhoLiq * volM3 * frac * g;
    return (fb - weightN + viscousDragN(frac, massKg, cv)) / massKg;
  };

  const rk4Substep = (pt: YvPoint, stepDt: number): YvPoint => {
    const k1y = pt.vy;
    const k1v = accel(pt.y, pt.vy);
    const k2y = pt.vy + 0.5 * stepDt * k1v;
    const k2v = accel(pt.y + 0.5 * stepDt * k1y, k2y);
    const k3y = pt.vy + 0.5 * stepDt * k2v;
    const k3v = accel(pt.y + 0.5 * stepDt * k2y, k3y);
    const k4y = pt.vy + stepDt * k3v;
    const k4v = accel(pt.y + stepDt * k3y, k4y);
    return {
      y: pt.y + (stepDt / 6) * (k1y + 2 * k2y + 2 * k3y + k4y),
      vy: pt.vy + (stepDt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v),
    };
  };

  const sub = Math.max(1, Math.ceil(dt / (1 / 480)));
  const h = dt / sub;
  let y = state.y;
  let vy = state.vy;
  const events: PhysicsEvent[] = [];

  for (let i = 0; i < sub; i++) {
    const subT0 = state.t + i * h;

    // Measured-mode taut upper rope constraint: stays suspended iff F_浮 <= G
    if (isScaleAttached && y <= ropeHangY + POS_EPS && Math.abs(vy) <= POS_EPS && accel(ropeHangY, 0) <= 0) {
      y = ropeHangY;
      vy = 0;
      continue;
    }

    // Bottom contact constraint: stays at rest iff net vertical acceleration points down/zero
    if (y <= bottomY + POS_EPS && vy <= POS_EPS && accel(bottomY, 0) <= 0) {
      y = bottomY;
      vy = 0;
      continue;
    }

    // Emit slack transition event if previously taut and now accelerating upward
    if (isScaleAttached && !state.isRopeSlack && i === 0 && accel(y, 0) > 0) {
      events.push({
        id: `buoyancy-rope-slack-${subT0.toFixed(7)}`,
        time: subT0,
        label: '上吊绳松弛：F浮 > G，测力计示数归零，物体向上浮起',
        position: { x: 0, y },
      });
    }

    const start: YvPoint = { y, vy };
    const next = rk4Substep(start, h);

    // Measured mode: catch descending object when rope becomes taut at ropeHangY
    if (isScaleAttached && start.y > ropeHangY && next.y <= ropeHangY && accel(ropeHangY, 0) <= 0) {
      const hit = bisectEvent(start, subT0, h, rk4Substep, (pt) => pt.y - ropeHangY, {
        timeTolerance: 1e-9,
        maxIterations: 64,
        biasEndpoint: 'midpoint',
      });
      y = ropeHangY;
      vy = 0;
      events.push({
        id: `buoyancy-rope-taut-${(hit?.time ?? subT0 + h).toFixed(7)}`,
        time: hit?.time ?? subT0 + h,
        label: '上吊绳重新拉紧：测力计承接拉力 F示 = G - F浮',
        position: { x: 0, y: ropeHangY },
      });
      continue;
    }

    // Bottom collision constraint
    if (start.y > bottomY && next.y <= bottomY) {
      const hit = bisectEvent(start, subT0, h, rk4Substep, (pt) => pt.y - bottomY, {
        timeTolerance: 1e-9,
        maxIterations: 64,
        biasEndpoint: 'midpoint',
      });
      y = bottomY;
      vy = 0;
      events.push({
        id: `buoyancy-bottom-${(hit?.time ?? subT0 + h).toFixed(7)}`,
        time: hit?.time ?? subT0 + h,
        label: '触底接触：槽底提供支持力 F支，竖直速度清零',
        position: { x: 0, y: bottomY },
      });
      continue;
    }

    // Upper tank clearance limit
    if (start.y < TOP_LIMIT_Y_M && next.y >= TOP_LIMIT_Y_M) {
      const hit = bisectEvent(start, subT0, h, rk4Substep, (pt) => pt.y - TOP_LIMIT_Y_M, {
        timeTolerance: 1e-9,
        maxIterations: 64,
        biasEndpoint: 'midpoint',
      });
      y = TOP_LIMIT_Y_M;
      vy = 0;
      events.push({
        id: `buoyancy-top-${(hit?.time ?? subT0 + h).toFixed(7)}`,
        time: hit?.time ?? subT0 + h,
        label: '达到容器上界限位',
        position: { x: 0, y: TOP_LIMIT_Y_M },
      });
      continue;
    }

    y = next.y;
    vy = next.vy;
    if (y < bottomY) {
      y = bottomY;
      if (vy < 0) vy = 0;
    }
    if (y > TOP_LIMIT_Y_M) {
      y = TOP_LIMIT_Y_M;
      if (vy > 0) vy = 0;
    }
  }

  return {
    nextState: buildState(state.t + dt, y, vy, params),
    events,
    advancedTime: dt,
  };
}

export function computeObservables(state: BuoyancyState, params: BuoyancyParams): Record<string, number> {
  const obs: Record<string, number> = {
    buoyancyN: state.buoyancyN,
    weightN: state.weightN,
    normalForceN: state.normalForceN,
    dragForceN: state.dragForceN,
    atBottom: state.atBottom ? 1 : 0,
    isRopeSlack: state.isRopeSlack ? 1 : 0,
    displacedVolumeCm3: state.displacedVolumeCm3,
    submergedFraction: state.submergedFraction,
    depthM: state.depthM,
    netForceN: state.netForceN,
    regime: state.regime,
  };
  if (params.mode !== 'free') {
    obs.scaleReadingN = state.scaleReadingN;
  }
  return obs;
}

export function checkInvariants(
  state: BuoyancyState,
  _initial: BuoyancyState,
  params: BuoyancyParams
): InvariantReport[] {
  const sp = safeParams(params);
  const expectedFb = sp.rhoLiq * (state.displacedVolumeCm3 * 1e-6) * g;
  const err = Math.abs(state.buoyancyN - expectedFb);
  // Strict physical sum of ALL active forces actually rendered and reported (no max(Fb, G) shortcut)
  const balanceErr = Math.abs(
    state.scaleReadingN + state.buoyancyN + state.normalForceN + state.dragForceN - state.weightN - state.netForceN
  );
  const unilateralViolation =
    state.scaleReadingN < -1e-12 ||
    state.normalForceN < -1e-12 ||
    (state.isRopeSlack && state.scaleReadingN > 1e-12) ||
    (!state.isScaleAttached && state.scaleReadingN > 1e-12)
      ? 1
      : 0;
  return [
    {
      name: '阿基米德定律残差 |F浮 - ρ液·g·V排|',
      unit: 'N',
      measuredError: err,
      tolerance: 1e-9,
      passed: err < 1e-9,
    },
    {
      name: '实际受力矢量之和一致性 |ΣF_actual - netForceN|',
      unit: 'N',
      measuredError: balanceErr,
      tolerance: 1e-9,
      passed: balanceErr < 1e-9,
    },
    {
      name: '单边约束非负性（绳仅受拉、槽底仅支持）',
      unit: 'flag',
      measuredError: unilateralViolation,
      tolerance: 0,
      passed: unilateralViolation === 0,
    },
  ];
}

export const buoyancyArchimedesEngine: SimulationEngine<BuoyancyParams, BuoyancyState> = {
  createInitialState,
  step: stepBuoyancy,
  computeObservables,
  checkInvariants,
};
