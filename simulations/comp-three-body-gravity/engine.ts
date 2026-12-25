import { bisectEvent, createScaleContext } from '@physforge/physics-core';
import type { InvariantReport, PhysicsEvent, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type ThreeBodyPresetMode = 'figure-eight' | 'hierarchical' | 'close-encounter';

export interface ThreeBodyParams extends Record<string, number | boolean | string> {
  scenario: ThreeBodyPresetMode;
  m1: number;
  m2: number;
  m3: number;
  collisionRadius: number;
}

export interface BodyState {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
}

export interface ThreeBodyState {
  readonly t: number;
  readonly bodies: readonly [BodyState, BodyState, BodyState];
  readonly trails: readonly [
    readonly { readonly x: number; readonly y: number }[],
    readonly { readonly x: number; readonly y: number }[],
    readonly { readonly x: number; readonly y: number }[]
  ];
  readonly comX: number;
  readonly comY: number;
  readonly px: number;
  readonly py: number;
  readonly totalAngularMomentum: number;
  readonly totalEnergy: number;
  readonly initialEnergy: number;
  readonly initialMomentumX: number;
  readonly initialMomentumY: number;
  readonly initialAngularMomentum: number;
  readonly minSeparation: number;
  readonly collidedPair: string | null;
}

// Dimensionless astronomical ScaleContext (1 AU, ~58.13 days so G = 1, 1 solar mass)
export const THREE_BODY_SCALE = createScaleContext({
  lengthUnit: 1.495978707e11,
  timeUnit: 5.02264289e6,
  massUnit: 1.98847e30,
  chargeUnit: 1,
});
const G = 1;
const MAX_TRAIL = 260;
const SECONDS_PER_DAY = 86400;

export function threeBodyPhysicalSeconds(tReduced: number): number {
  return tReduced * THREE_BODY_SCALE.timeUnit;
}

export function threeBodyPhysicalDays(tReduced: number): number {
  return (tReduced * THREE_BODY_SCALE.timeUnit) / SECONDS_PER_DAY;
}

function masses(p: ThreeBodyParams): readonly [number, number, number] {
  return [
    Math.max(0.05, Number.isFinite(p.m1) ? p.m1 : 1),
    Math.max(0.05, Number.isFinite(p.m2) ? p.m2 : 1),
    Math.max(0, Number.isFinite(p.m3) ? p.m3 : 0),
  ];
}

function computeAccelerations(
  bodies: readonly [BodyState, BodyState, BodyState],
  m: readonly [number, number, number]
): [{ ax: number; ay: number }, { ax: number; ay: number }, { ax: number; ay: number }] {
  const acc = [
    { ax: 0, ay: 0 },
    { ax: 0, ay: 0 },
    { ax: 0, ay: 0 },
  ] as [{ ax: number; ay: number }, { ax: number; ay: number }, { ax: number; ay: number }];

  for (let i = 0; i < 3; i++) {
    for (let j = i + 1; j < 3; j++) {
      const dx = bodies[j]!.x - bodies[i]!.x;
      const dy = bodies[j]!.y - bodies[i]!.y;
      const r2 = dx * dx + dy * dy;
      const r = Math.sqrt(Math.max(1e-12, r2));
      const invR3 = G / (r * r2);
      const fix = dx * invR3;
      const fiy = dy * invR3;
      acc[i]!.ax += m[j]! * fix;
      acc[i]!.ay += m[j]! * fiy;
      acc[j]!.ax -= m[i]! * fix;
      acc[j]!.ay -= m[i]! * fiy;
    }
  }
  return acc;
}

function computeConserved(
  bodies: readonly [BodyState, BodyState, BodyState],
  m: readonly [number, number, number]
) {
  let mSum = 0;
  let cx = 0;
  let cy = 0;
  let px = 0;
  let py = 0;
  let lz = 0;
  let ke = 0;
  for (let i = 0; i < 3; i++) {
    const b = bodies[i]!;
    const mi = m[i]!;
    mSum += mi;
    cx += mi * b.x;
    cy += mi * b.y;
    px += mi * b.vx;
    py += mi * b.vy;
    lz += mi * (b.x * b.vy - b.y * b.vx);
    ke += 0.5 * mi * (b.vx * b.vx + b.vy * b.vy);
  }
  let pe = 0;
  let minSep = Infinity;
  for (let i = 0; i < 3; i++) {
    for (let j = i + 1; j < 3; j++) {
      const r = Math.hypot(bodies[j]!.x - bodies[i]!.x, bodies[j]!.y - bodies[i]!.y);
      if (m[i]! > 0 && m[j]! > 0) {
        minSep = Math.min(minSep, r);
        pe -= (G * m[i]! * m[j]!) / Math.max(1e-9, r);
      } else {
        minSep = Math.min(minSep, r);
      }
    }
  }
  return {
    comX: mSum > 0 ? cx / mSum : 0,
    comY: mSum > 0 ? cy / mSum : 0,
    px,
    py,
    lz,
    energy: ke + pe,
    minSep,
  };
}

function buildInitialBodies(p: ThreeBodyParams): [BodyState, BodyState, BodyState] {
  if (p.scenario === 'figure-eight') {
    // Classic Chenciner–Montgomery figure-8 initial conditions
    const x1 = 0.97000436;
    const y1 = -0.24308753;
    const vx3 = -0.93240737;
    const vy3 = -0.86473146;
    return [
      { x: x1, y: y1, vx: -0.5 * vx3, vy: -0.5 * vy3 },
      { x: -x1, y: -y1, vx: -0.5 * vx3, vy: -0.5 * vy3 },
      { x: 0, y: 0, vx: vx3, vy: vy3 },
    ];
  }
  if (p.scenario === 'close-encounter') {
    return [
      { x: -0.9, y: 0.08, vx: 0.32, vy: 0.04 },
      { x: 0.9, y: -0.06, vx: -0.32, vy: -0.03 },
      { x: 0.0, y: 0.65, vx: 0.0, vy: -0.45 },
    ];
  }
  // Hierarchical binary + outer/perturbing third body (zero net momentum when m1=m2, m3=0; shifted dynamically when m3>0)
  const m = masses(p);
  const vBin = Math.sqrt((G * (m[0] + m[1])) / 2) * 0.5;
  return [
    { x: -0.5, y: 0, vx: 0, vy: -vBin },
    { x: 0.5, y: 0, vx: 0, vy: vBin },
    { x: 1.85, y: 0.15, vx: -0.1, vy: Math.sqrt((G * (m[0] + m[1])) / 1.85) * 0.72 },
  ];
}

function findCollisionPair(
  bodies: readonly [BodyState, BodyState, BodyState],
  m: readonly [number, number, number],
  radius: number
): string | null {
  for (let i = 0; i < 3; i++) {
    for (let j = i + 1; j < 3; j++) {
      if (m[i]! <= 0 || m[j]! <= 0) continue;
      const d = Math.hypot(bodies[j]!.x - bodies[i]!.x, bodies[j]!.y - bodies[i]!.y);
      if (d <= radius) return `${i + 1}-${j + 1}`;
    }
  }
  return null;
}

export function createInitialState(p: ThreeBodyParams): ThreeBodyState {
  const m = masses(p);
  const bodies = buildInitialBodies(p);
  const c = computeConserved(bodies, m);
  return {
    t: 0,
    bodies,
    trails: [
      [{ x: bodies[0].x, y: bodies[0].y }],
      [{ x: bodies[1].x, y: bodies[1].y }],
      [{ x: bodies[2].x, y: bodies[2].y }],
    ],
    comX: c.comX,
    comY: c.comY,
    px: c.px,
    py: c.py,
    totalAngularMomentum: c.lz,
    totalEnergy: c.energy,
    initialEnergy: c.energy,
    initialMomentumX: c.px,
    initialMomentumY: c.py,
    initialAngularMomentum: c.lz,
    minSeparation: c.minSep,
    collidedPair: findCollisionPair(bodies, m, Math.max(0.02, p.collisionRadius)),
  };
}

function verletSubstep(
  bodies: readonly [BodyState, BodyState, BodyState],
  m: readonly [number, number, number],
  h: number
): [BodyState, BodyState, BodyState] {
  const a0 = computeAccelerations(bodies, m);
  const midPos: [BodyState, BodyState, BodyState] = [
    { ...bodies[0], x: bodies[0].x + bodies[0].vx * h + 0.5 * a0[0].ax * h * h, y: bodies[0].y + bodies[0].vy * h + 0.5 * a0[0].ay * h * h },
    { ...bodies[1], x: bodies[1].x + bodies[1].vx * h + 0.5 * a0[1].ax * h * h, y: bodies[1].y + bodies[1].vy * h + 0.5 * a0[1].ay * h * h },
    { ...bodies[2], x: bodies[2].x + bodies[2].vx * h + 0.5 * a0[2].ax * h * h, y: bodies[2].y + bodies[2].vy * h + 0.5 * a0[2].ay * h * h },
  ];
  const a1 = computeAccelerations(midPos, m);
  return [
    { ...midPos[0], vx: bodies[0].vx + 0.5 * (a0[0].ax + a1[0].ax) * h, vy: bodies[0].vy + 0.5 * (a0[0].ay + a1[0].ay) * h },
    { ...midPos[1], vx: bodies[1].vx + 0.5 * (a0[1].ax + a1[1].ax) * h, vy: bodies[1].vy + 0.5 * (a0[1].ay + a1[1].ay) * h },
    { ...midPos[2], vx: bodies[2].vx + 0.5 * (a0[2].ax + a1[2].ax) * h, vy: bodies[2].vy + 0.5 * (a0[2].ay + a1[2].ay) * h },
  ];
}

// Dimensionless tolerance chosen so |Δt_phys| = tol * THREE_BODY_SCALE.timeUnit <= 5.02e-8 s < 1e-7 s
export const THREE_BODY_EVENT_TIME_TOL = 1e-14;

const LOCAL_ENERGY_TOL = 1e-8;
const LOCAL_POS_TOL = 1e-7;
const MIN_SUBSTEP = 1e-12;
const MAX_ADAPTIVE_SUBSTEPS = 32768;

function computeEnergy(
  bodies: readonly [BodyState, BodyState, BodyState],
  m: readonly [number, number, number]
): number {
  let ke = 0;
  for (let i = 0; i < 3; i++) {
    const b = bodies[i]!;
    ke += 0.5 * m[i]! * (b.vx * b.vx + b.vy * b.vy);
  }
  let pe = 0;
  for (let i = 0; i < 3; i++) {
    for (let j = i + 1; j < 3; j++) {
      if (m[i]! <= 0 || m[j]! <= 0) continue;
      const r = Math.hypot(bodies[j]!.x - bodies[i]!.x, bodies[j]!.y - bodies[i]!.y);
      pe -= (G * m[i]! * m[j]!) / Math.max(1e-9, r);
    }
  }
  return ke + pe;
}

function estimateDynamicalStep(
  bodies: readonly [BodyState, BodyState, BodyState],
  m: readonly [number, number, number]
): { hDyn: number; minSep: number } {
  let minTau = Infinity;
  let minSep = Infinity;
  for (let i = 0; i < 3; i++) {
    for (let j = i + 1; j < 3; j++) {
      const mSum = m[i]! + m[j]!;
      if (mSum <= 0) continue;
      const dx = bodies[j]!.x - bodies[i]!.x;
      const dy = bodies[j]!.y - bodies[i]!.y;
      const dvx = bodies[j]!.vx - bodies[i]!.vx;
      const dvy = bodies[j]!.vy - bodies[i]!.vy;
      const r = Math.hypot(dx, dy);
      const rSafe = Math.max(1e-6, r);
      const vRel = Math.hypot(dvx, dvy);
      const aRel = (G * mSum) / (rSafe * rSafe);
      const tauV = rSafe / Math.max(1e-9, vRel);
      const tauA = Math.sqrt(rSafe / Math.max(1e-9, aRel));
      minTau = Math.min(minTau, tauV, tauA);
      if (m[i]! > 0 && m[j]! > 0) {
        minSep = Math.min(minSep, r);
      }
    }
  }
  const hDyn = Number.isFinite(minTau) ? Math.max(MIN_SUBSTEP, 0.04 * minTau) : 0.002;
  return { hDyn, minSep: Number.isFinite(minSep) ? minSep : 1 };
}

function findEarliestCollisionInSubstep(
  startBodies: readonly [BodyState, BodyState, BodyState],
  endBodies: readonly [BodyState, BodyState, BodyState],
  tStart: number,
  h: number,
  m: readonly [number, number, number],
  rColl: number
): {
  pair: string;
  i: number;
  j: number;
  timeOffset: number;
  time: number;
  state: [BodyState, BodyState, BodyState];
} | null {
  let earliest: {
    pair: string;
    i: number;
    j: number;
    timeOffset: number;
    time: number;
    state: [BodyState, BodyState, BodyState];
  } | null = null;

  for (let i = 0; i < 3; i++) {
    for (let j = i + 1; j < 3; j++) {
      if (m[i]! <= 0 || m[j]! <= 0) continue;
      const dist = (bs: readonly [BodyState, BodyState, BodyState]) =>
        Math.hypot(bs[j]!.x - bs[i]!.x, bs[j]!.y - bs[i]!.y) - rColl;
      const gStart = dist(startBodies);
      const gEnd = dist(endBodies);
      if (gStart > 0 && gEnd <= 0) {
        const ev = bisectEvent(
          startBodies as [BodyState, BodyState, BodyState],
          tStart,
          h,
          (b0, subDt) => verletSubstep(b0, m, subDt),
          dist,
          { timeTolerance: THREE_BODY_EVENT_TIME_TOL, maxIterations: 80, biasEndpoint: 'midpoint' }
        );
        if (ev && (!earliest || ev.timeOffset < earliest.timeOffset)) {
          earliest = {
            pair: `${i + 1}-${j + 1}`,
            i,
            j,
            timeOffset: ev.timeOffset,
            time: ev.time,
            state: ev.state,
          };
        }
      }
    }
  }
  return earliest;
}

export function stepThreeBody(
  state: ThreeBodyState,
  p: ThreeBodyParams,
  dt: number
): StepResult<ThreeBodyState> {
  if (!Number.isFinite(dt) || dt < 0) throw new RangeError(`Invalid dt: ${dt}`);
  if (state.collidedPair) return { nextState: state, events: [], advancedTime: 0, halt: true };
  if (dt === 0) return { nextState: state, events: [] };

  const m = masses(p);
  const rColl = Math.max(0.02, Number.isFinite(p.collisionRadius) ? p.collisionRadius : 0.08);
  const initialHit = findCollisionPair(state.bodies, m, rColl);
  if (initialHit) {
    return { nextState: { ...state, collidedPair: initialHit }, events: [], advancedTime: 0, halt: true };
  }

  // Adaptive Velocity-Verlet with dynamical-timescale seeding and step-doubling local error control
  let bodies: [BodyState, BodyState, BodyState] = [
    { ...state.bodies[0] },
    { ...state.bodies[1] },
    { ...state.bodies[2] },
  ];
  let t = state.t;
  const tEnd = state.t + dt;
  const eScale = Math.max(1e-6, Math.abs(state.initialEnergy));
  const { hDyn: h0 } = estimateDynamicalStep(bodies, m);
  let h = Math.min(dt, Math.max(MIN_SUBSTEP, Math.min(dt / 4, h0)));
  let collidedPair: string | null = null;
  const events: PhysicsEvent[] = [];
  let stepsTaken = 0;

  while (t < tEnd - 1e-15 && stepsTaken < MAX_ADAPTIVE_SUBSTEPS) {
    const remaining = tEnd - t;
    const { hDyn, minSep } = estimateDynamicalStep(bodies, m);
    const hTry = Math.min(remaining, Math.max(MIN_SUBSTEP, Math.min(h, hDyn * 2)));
    const halfH = 0.5 * hTry;

    const full = verletSubstep(bodies, m, hTry);
    const half1 = verletSubstep(bodies, m, halfH);
    const half2 = verletSubstep(half1, m, halfH);

    const eFull = computeEnergy(full, m);
    const eHalf = computeEnergy(half2, m);
    const eErr = Math.abs(eHalf - eFull) / eScale;
    let rErr = 0;
    for (let i = 0; i < 3; i++) {
      rErr = Math.max(
        rErr,
        Math.hypot(half2[i]!.x - full[i]!.x, half2[i]!.y - full[i]!.y)
      );
    }
    const rScale = Math.max(1e-6, minSep);
    const scaledErr = Math.max(eErr / LOCAL_ENERGY_TOL, rErr / rScale / LOCAL_POS_TOL);

    if (scaledErr > 1 && hTry > MIN_SUBSTEP * 1.5) {
      const shrink = Math.max(0.2, Math.min(0.5, 0.9 * Math.pow(scaledErr, -1 / 3)));
      h = Math.max(MIN_SUBSTEP, hTry * shrink);
      continue;
    }

    stepsTaken += 1;

    // Check contact independently on each accepted Verlet half-step from its exact start state
    const hit1 = findEarliestCollisionInSubstep(bodies, half1, t, halfH, m, rColl);
    if (hit1) {
      bodies = hit1.state;
      t = hit1.time;
      collidedPair = hit1.pair;
      const bi = bodies[hit1.i]!;
      const bj = bodies[hit1.j]!;
      events.push({
        id: `three-body-collision-${hit1.pair}-${t.toFixed(9)}`,
        time: t,
        label: `近遇碰撞终止（体 ${hit1.pair}，t*=${t.toFixed(4)} ≈ ${threeBodyPhysicalDays(t).toFixed(2)} d，d=${Math.hypot(bj.x - bi.x, bj.y - bi.y).toFixed(4)}）`,
        position: { x: 0.5 * (bi.x + bj.x), y: 0.5 * (bi.y + bj.y) },
      });
      break;
    }

    const hit2 = findEarliestCollisionInSubstep(half1, half2, t + halfH, halfH, m, rColl);
    if (hit2) {
      bodies = hit2.state;
      t = hit2.time;
      collidedPair = hit2.pair;
      const bi = bodies[hit2.i]!;
      const bj = bodies[hit2.j]!;
      events.push({
        id: `three-body-collision-${hit2.pair}-${t.toFixed(9)}`,
        time: t,
        label: `近遇碰撞终止（体 ${hit2.pair}，t*=${t.toFixed(4)} ≈ ${threeBodyPhysicalDays(t).toFixed(2)} d，d=${Math.hypot(bj.x - bi.x, bj.y - bi.y).toFixed(4)}）`,
        position: { x: 0.5 * (bi.x + bj.x), y: 0.5 * (bi.y + bj.y) },
      });
      break;
    }

    bodies = half2;
    t = t + hTry >= tEnd - 1e-15 ? tEnd : t + hTry;

    const grow = scaledErr > 0 ? Math.min(2.0, Math.max(0.5, 0.9 * Math.pow(scaledErr, -1 / 3))) : 2.0;
    h = Math.max(MIN_SUBSTEP, Math.min(dt / 4, hTry * grow));
  }

  const c = computeConserved(bodies, m);
  const appendTrail = (prev: readonly { readonly x: number; readonly y: number }[], b: BodyState) => {
    const last = prev[prev.length - 1];
    if (last && Math.hypot(b.x - last.x, b.y - last.y) < 0.015) return prev;
    return [...prev.slice(-(MAX_TRAIL - 1)), { x: b.x, y: b.y }];
  };

  return {
    nextState: {
      ...state,
      t,
      bodies,
      trails: [
        appendTrail(state.trails[0], bodies[0]),
        appendTrail(state.trails[1], bodies[1]),
        appendTrail(state.trails[2], bodies[2]),
      ],
      comX: c.comX,
      comY: c.comY,
      px: c.px,
      py: c.py,
      totalAngularMomentum: c.lz,
      totalEnergy: c.energy,
      minSeparation: c.minSep,
      collidedPair,
    },
    events,
    advancedTime: t - state.t,
    halt: collidedPair !== null || undefined,
  };
}

export function computeObservables(s: ThreeBodyState): Record<string, number> {
  return {
    tPhysicalS: threeBodyPhysicalSeconds(s.t),
    tPhysicalDays: threeBodyPhysicalDays(s.t),
    x1: s.bodies[0].x,
    y1: s.bodies[0].y,
    x2: s.bodies[1].x,
    y2: s.bodies[1].y,
    x3: s.bodies[2].x,
    y3: s.bodies[2].y,
    comX: s.comX,
    comY: s.comY,
    px: s.px,
    py: s.py,
    totalAngularMomentum: s.totalAngularMomentum,
    totalEnergy: s.totalEnergy,
    energyRelErr: Math.abs(s.totalEnergy - s.initialEnergy) / Math.max(1e-6, Math.abs(s.initialEnergy)),
    minSeparation: s.minSeparation,
    collided: s.collidedPair ? 1 : 0,
  };
}

export function checkInvariants(s: ThreeBodyState): InvariantReport[] {
  const eRel = Math.abs(s.totalEnergy - s.initialEnergy) / Math.max(1e-6, Math.abs(s.initialEnergy));
  const pErr = Math.hypot(s.px - s.initialMomentumX, s.py - s.initialMomentumY);
  const lErr = Math.abs(s.totalAngularMomentum - s.initialAngularMomentum);
  return [
    { name: '总动量守恒误差', unit: '', measuredError: pErr, tolerance: 1e-6, passed: pErr < 1e-6 },
    { name: '总角动量守恒误差', unit: '', measuredError: lErr, tolerance: 1e-5, passed: lErr < 1e-5 },
    { name: '总机械能相对误差', unit: '', measuredError: eRel, tolerance: 1e-3, passed: eRel < 1e-3 },
  ];
}

export const threeBodyGravityEngine: SimulationEngine<ThreeBodyParams, ThreeBodyState> = {
  createInitialState,
  step: stepThreeBody,
  computeObservables,
  checkInvariants,
};
