import { bisectEvent, stepBorisPusher, type ChargedParticleState, type EmFields } from '@physforge/physics-core';
import type { InvariantReport, PhysicsEvent, StepResult } from '@physforge/sim-sdk';

export type ThreeStageComboParams = {
  uAccelV: number;
  uDeflectV: number;
  bFieldT: number;
  bWidthM: number;
  chargeC: number;
  massKg: number;
  compareMode: 'single' | 'isotope-2x' | 'opposite-charge';
};

export interface ThreeStagePoint {
  readonly x: number;
  readonly y: number;
}

export interface ThreeStageGeometry {
  readonly accelStartX: number; // -L1
  readonly deflectStartX: number; // 0
  readonly deflectEndX: number; // L2
  readonly bEndX: number; // L2 + W_B
  readonly plateHalfGap: number; // d / 2
}

export interface ThreeStageAnalytics {
  readonly v0: number;
  readonly v1: number;
  readonly exitY: number;
  readonly exitVy: number;
  readonly tanTheta: number;
  readonly cyclotronR: number;
  readonly centerX: number;
  readonly centerY: number;
  readonly bMinTangent: number;
  readonly hitsDeflectPlate: boolean;
  readonly tangentToRight: boolean;
  readonly returnsToDeflect: boolean;
}

export interface ThreeStageComboState {
  readonly t: number;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly stage: 'accel' | 'deflect' | 'magnetic' | 'drift' | 'plate-hit';
  readonly kineticEnergy: number;
  readonly keOnBEntry: number | null;
  readonly keDriftInB: number;
  readonly trail: readonly ThreeStagePoint[];
  readonly secondaryTrail: readonly ThreeStagePoint[];
  readonly events: readonly PhysicsEvent[];
  readonly analytics: ThreeStageAnalytics;
}

export const THREE_STAGE_L1 = 1.6;
export const THREE_STAGE_L2 = 2.4;
export const THREE_STAGE_D = 2.6;

export function getThreeStageGeometry(p: ThreeStageComboParams): ThreeStageGeometry {
  const wb = Math.max(0.8, Math.min(5.0, Number.isFinite(p.bWidthM) ? p.bWidthM : 2.8));
  return {
    accelStartX: -THREE_STAGE_L1,
    deflectStartX: 0,
    deflectEndX: THREE_STAGE_L2,
    bEndX: THREE_STAGE_L2 + wb,
    plateHalfGap: THREE_STAGE_D * 0.5,
  };
}

function fieldAt(x: number, _y: number, p: ThreeStageComboParams, geom: ThreeStageGeometry): EmFields {
  const signQ = p.chargeC >= 0 ? 1 : -1;
  // Accelerating region: E_x pushes charge toward +x regardless of sign if U1 > 0
  if (x >= geom.accelStartX && x < geom.deflectStartX) {
    const eAccel = (Math.abs(p.uAccelV) / THREE_STAGE_L1) * signQ;
    return { E: { x: eAccel, y: 0, z: 0 }, B: { x: 0, y: 0, z: 0 } };
  }
  // Deflecting plates: uniform vertical E_y = -U_2 / d
  if (x >= geom.deflectStartX && x <= geom.deflectEndX) {
    const eDefl = -p.uDeflectV / THREE_STAGE_D;
    return { E: { x: 0, y: eDefl, z: 0 }, B: { x: 0, y: 0, z: 0 } };
  }
  // Bounded uniform B-field: bFieldT > 0 => into page (B_z = -B)
  if (x > geom.deflectEndX && x <= geom.bEndX) {
    return { E: { x: 0, y: 0, z: 0 }, B: { x: 0, y: 0, z: -p.bFieldT } };
  }
  return { E: { x: 0, y: 0, z: 0 }, B: { x: 0, y: 0, z: 0 } };
}

export function analyzeThreeStage(p: ThreeStageComboParams): ThreeStageAnalytics {
  const geom = getThreeStageGeometry(p);
  const m = Math.max(0.2, Number.isFinite(p.massKg) ? p.massKg : 1);
  const q = Math.abs(p.chargeC) < 1e-6 ? 0 : p.chargeC;
  const u1 = Math.max(0, Number.isFinite(p.uAccelV) ? p.uAccelV : 0);
  const u2 = Number.isFinite(p.uDeflectV) ? p.uDeflectV : 0;

  if (q === 0 || u1 === 0) {
    return {
      v0: 0,
      v1: 0,
      exitY: 0,
      exitVy: 0,
      tanTheta: 0,
      cyclotronR: Infinity,
      centerX: geom.deflectEndX,
      centerY: 0,
      bMinTangent: 0,
      hitsDeflectPlate: false,
      tangentToRight: false,
      returnsToDeflect: false,
    };
  }

  const v0 = Math.sqrt((2 * Math.abs(q) * u1) / m);
  const t2 = THREE_STAGE_L2 / v0;
  const ay = (q * (-u2 / THREE_STAGE_D)) / m;
  const exitY = 0.5 * ay * t2 * t2;
  const exitVy = ay * t2;
  const v1 = Math.hypot(v0, exitVy);
  const tanTheta = exitVy / v0;
  const hitsDeflectPlate = Math.abs(exitY) >= geom.plateHalfGap;

  const sgnQB = Math.sign(q * p.bFieldT) || 1;
  const absB = Math.abs(p.bFieldT);
  const cyclotronR = absB > 1e-6 ? (m * v1) / (Math.abs(q) * absB) : Infinity;
  const sinTheta = v1 > 1e-9 ? exitVy / v1 : 0;
  const cosTheta = v1 > 1e-9 ? v0 / v1 : 1;

  const nx = -sgnQB * sinTheta;
  const ny = sgnQB * cosTheta;
  const centerX = Number.isFinite(cyclotronR) ? geom.deflectEndX + nx * cyclotronR : geom.deflectEndX;
  const centerY = Number.isFinite(cyclotronR) ? exitY + ny * cyclotronR : exitY;

  const wb = geom.bEndX - geom.deflectEndX;
  const bMinTangent = Math.max(0, (m * v1 * (1 - sgnQB * sinTheta)) / (Math.abs(q) * wb));
  const xRightMost = Number.isFinite(cyclotronR) ? centerX + cyclotronR : Infinity;
  const tangentToRight = !hitsDeflectPlate && Math.abs(xRightMost - geom.bEndX) < 0.08;
  const returnsToDeflect = !hitsDeflectPlate && Number.isFinite(cyclotronR) && xRightMost < geom.bEndX;

  return {
    v0,
    v1,
    exitY,
    exitVy,
    tanTheta,
    cyclotronR,
    centerX,
    centerY,
    bMinTangent,
    hitsDeflectPlate,
    tangentToRight,
    returnsToDeflect,
  };
}

function tracePreviewTrail(p: ThreeStageComboParams, maxTime = 3.2): ThreeStagePoint[] {
  const geom = getThreeStageGeometry(p);
  const m = Math.max(0.2, p.massKg);
  const q = p.chargeC;
  const pts: ThreeStagePoint[] = [{ x: geom.accelStartX, y: 0 }];
  if (Math.abs(q) < 1e-6 || p.uAccelV <= 0) return pts;

  let ps: ChargedParticleState = {
    position: { x: geom.accelStartX, y: 0, z: 0 },
    velocity: { x: 0, y: 0, z: 0 },
    t: 0,
  };
  const h = 1 / 240;
  const steps = Math.min(900, Math.ceil(maxTime / h));
  for (let i = 0; i < steps; i++) {
    ps = stepBorisPusher(
      ps,
      (pos) => fieldAt(pos.x, pos.y, p, geom),
      q,
      m,
      h
    );
    const { x, y } = ps.position;
    if (i % 2 === 0) pts.push({ x, y });
    if (x >= geom.deflectStartX && x <= geom.deflectEndX && Math.abs(y) >= geom.plateHalfGap) break;
    if (x > geom.bEndX + 1.8 || x < geom.accelStartX - 1.2 || Math.abs(y) > 4.2) break;
  }
  return pts;
}

export function createInitialState(p: ThreeStageComboParams): ThreeStageComboState {
  const geom = getThreeStageGeometry(p);
  const analytics = analyzeThreeStage(p);
  let secondaryTrail: ThreeStagePoint[] = [];
  if (p.compareMode === 'isotope-2x') {
    secondaryTrail = tracePreviewTrail({ ...p, massKg: p.massKg * 2, compareMode: 'single' });
  } else if (p.compareMode === 'opposite-charge') {
    secondaryTrail = tracePreviewTrail({ ...p, chargeC: -p.chargeC, compareMode: 'single' });
  }

  return {
    t: 0,
    x: geom.accelStartX,
    y: 0,
    vx: 0,
    vy: 0,
    stage: 'accel',
    kineticEnergy: 0,
    keOnBEntry: null,
    keDriftInB: 0,
    trail: [{ x: geom.accelStartX, y: 0 }],
    secondaryTrail,
    events: [],
    analytics,
  };
}

function classifyStage(x: number, y: number, geom: ThreeStageGeometry): ThreeStageComboState['stage'] {
  if (x < geom.deflectStartX) return 'accel';
  if (x <= geom.deflectEndX) {
    if (Math.abs(y) >= geom.plateHalfGap) return 'plate-hit';
    return 'deflect';
  }
  if (x <= geom.bEndX) return 'magnetic';
  return 'drift';
}

export function stepThreeStage(
  state: ThreeStageComboState,
  p: ThreeStageComboParams,
  dt: number
): StepResult<ThreeStageComboState> {
  if (!Number.isFinite(dt) || dt < 0) throw new Error(`Invalid dt: ${dt}`);
  if (dt === 0) return { nextState: state, events: [] };
  if (state.stage === 'plate-hit') return { nextState: state, events: [], advancedTime: 0, halt: true };

  const geom = getThreeStageGeometry(p);
  const m = Math.max(0.2, p.massKg);
  const q = p.chargeC;
  const maxSub = 1 / 480;
  const nSub = Math.max(1, Math.ceil(dt / maxSub));
  const h = dt / nSub;

  let ps: ChargedParticleState = {
    position: { x: state.x, y: state.y, z: 0 },
    velocity: { x: state.vx, y: state.vy, z: 0 },
    t: state.t,
  };
  let stage: ThreeStageComboState['stage'] = state.stage;
  let keOnBEntry = state.keOnBEntry;
  let keDriftInB = state.keDriftInB;
  const newEvents: PhysicsEvent[] = [];
  const trail = [...state.trail];

  const advanceParticle = (s0: ChargedParticleState, stepDt: number) =>
    stepBorisPusher(s0, (pos) => fieldAt(pos.x, pos.y, p, geom), q, m, stepDt);

  for (let i = 0; i < nSub; i++) {
    const prevX = ps.position.x;
    const prevY = ps.position.y;
    const nextPs = advanceParticle(ps, h);

    // Exact event capture: deflect entry (x = 0)
    if (prevX < geom.deflectStartX && nextPs.position.x >= geom.deflectStartX) {
      const hit = bisectEvent(ps, ps.t, h, advanceParticle, (z) => z.position.x - geom.deflectStartX, { timeTolerance: 1e-8 });
      if (hit) {
        newEvents.push({
          id: `enter-deflect-${hit.time.toFixed(7)}`,
          time: hit.time,
          label: '进入偏转电场 (x = 0)',
          position: { x: hit.state.position.x, y: hit.state.position.y },
          metrics: { vx: hit.state.velocity.x },
        });
      }
    }

    // Exact event capture: B-field entry (x = L2)
    if (prevX < geom.deflectEndX && nextPs.position.x >= geom.deflectEndX) {
      const hit = bisectEvent(ps, ps.t, h, advanceParticle, (z) => z.position.x - geom.deflectEndX, { timeTolerance: 1e-8 });
      if (hit) {
        const ke = 0.5 * m * (hit.state.velocity.x ** 2 + hit.state.velocity.y ** 2);
        keOnBEntry = ke;
        newEvents.push({
          id: `enter-bfield-${hit.time.toFixed(7)}`,
          time: hit.time,
          label: '进入有界磁场',
          position: { x: hit.state.position.x, y: hit.state.position.y },
          metrics: { y: hit.state.position.y, speed: Math.hypot(hit.state.velocity.x, hit.state.velocity.y) },
        });
      }
    }

    // Exact event capture: plate hit inside deflecting region
    if (nextPs.position.x >= geom.deflectStartX && nextPs.position.x <= geom.deflectEndX && Math.abs(nextPs.position.y) >= geom.plateHalfGap) {
      const signY = nextPs.position.y >= 0 ? 1 : -1;
      const hit = bisectEvent(ps, ps.t, h, advanceParticle, (z) => Math.abs(z.position.y) - geom.plateHalfGap, { timeTolerance: 1e-8 });
      ps = hit ? hit.state : { ...nextPs, position: { ...nextPs.position, y: signY * geom.plateHalfGap } };
      stage = 'plate-hit';
      newEvents.push({
        id: `plate-hit-${ps.t.toFixed(7)}`,
        time: ps.t,
        label: '打到偏转极板',
        position: { x: ps.position.x, y: ps.position.y },
      });
      trail.push({ x: ps.position.x, y: ps.position.y });
      break;
    }

    // Exact event capture: turning point / right tangent inside B-field
    if (prevX >= geom.deflectEndX && prevX <= geom.bEndX && ps.velocity.x > 0 && nextPs.velocity.x <= 0) {
      const hit = bisectEvent(ps, ps.t, h, advanceParticle, (z) => -z.velocity.x, { timeTolerance: 1e-8 });
      if (hit) {
        newEvents.push({
          id: `max-penetration-${hit.time.toFixed(7)}`,
          time: hit.time,
          label: '磁场内最右端转折点',
          position: { x: hit.state.position.x, y: hit.state.position.y },
        });
      }
    }

    // Exact event capture: B-field exit right boundary
    if (prevX <= geom.bEndX && nextPs.position.x > geom.bEndX) {
      const hit = bisectEvent(ps, ps.t, h, advanceParticle, (z) => z.position.x - geom.bEndX, { timeTolerance: 1e-8 });
      if (hit) {
        newEvents.push({
          id: `exit-bfield-${hit.time.toFixed(7)}`,
          time: hit.time,
          label: '射出磁场右边界',
          position: { x: hit.state.position.x, y: hit.state.position.y },
        });
      }
    }

    ps = nextPs;
    stage = classifyStage(ps.position.x, ps.position.y, geom);
    if (stage === 'magnetic' && keOnBEntry !== null) {
      const keNow = 0.5 * m * (ps.velocity.x ** 2 + ps.velocity.y ** 2);
      keDriftInB = Math.max(keDriftInB, Math.abs(keNow - keOnBEntry));
    }

    // Prevent drifting infinitely off screen
    if (ps.position.x > geom.bEndX + 2.5 || ps.position.x < geom.accelStartX - 1.5 || Math.abs(ps.position.y) > 5.0) {
      trail.push({ x: ps.position.x, y: ps.position.y });
      return {
        nextState: {
          ...state,
          t: ps.t,
          x: ps.position.x,
          y: ps.position.y,
          vx: ps.velocity.x,
          vy: ps.velocity.y,
          stage,
          kineticEnergy: 0.5 * m * (ps.velocity.x ** 2 + ps.velocity.y ** 2),
          keOnBEntry,
          keDriftInB,
          trail: trail.slice(-420),
          events: [...state.events, ...newEvents],
        },
        events: newEvents,
        advancedTime: ps.t - state.t,
        halt: true,
      };
    }

    if (Math.hypot(ps.position.x - prevX, ps.position.y - prevY) > 0.015 || i === nSub - 1) {
      const last = trail[trail.length - 1];
      if (!last || Math.hypot(ps.position.x - last.x, ps.position.y - last.y) > 0.03) {
        trail.push({ x: ps.position.x, y: ps.position.y });
      }
    }
  }

  return {
    nextState: {
      ...state,
      t: ps.t,
      x: ps.position.x,
      y: ps.position.y,
      vx: ps.velocity.x,
      vy: ps.velocity.y,
      stage,
      kineticEnergy: 0.5 * m * (ps.velocity.x ** 2 + ps.velocity.y ** 2),
      keOnBEntry,
      keDriftInB,
      trail: trail.slice(-420),
      events: newEvents.length ? [...state.events, ...newEvents] : state.events,
    },
    events: newEvents,
    advancedTime: ps.t - state.t,
    halt: stage === 'plate-hit',
  };
}

export function computeObservables(s: ThreeStageComboState, p: ThreeStageComboParams): Record<string, number> {
  return {
    x: s.x,
    y: s.y,
    vx: s.vx,
    vy: s.vy,
    speed: Math.hypot(s.vx, s.vy),
    kineticEnergy: s.kineticEnergy,
    v0Analytic: s.analytics.v0,
    v1Analytic: s.analytics.v1,
    tanTheta: s.analytics.tanTheta,
    cyclotronR: Number.isFinite(s.analytics.cyclotronR) ? s.analytics.cyclotronR : 999,
    bMinTangent: s.analytics.bMinTangent,
    keDriftInB: s.keDriftInB,
    qOverM: p.chargeC / Math.max(0.2, p.massKg),
  };
}

export function checkInvariants(
  s: ThreeStageComboState,
  _initial: ThreeStageComboState,
  _p: ThreeStageComboParams
): InvariantReport[] {
  const scale = Math.max(1, s.keOnBEntry ?? 1);
  const rel = s.keDriftInB / scale;
  return [
    {
      name: '纯磁场阶段动能守恒相对误差 (BorisPusher)',
      unit: '',
      measuredError: rel,
      tolerance: 1e-6,
      passed: rel < 1e-6,
    },
  ];
}
