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
  readonly xRightMost: number;
  readonly hitsDeflectPlate: boolean;
  readonly tangentStatus: 'none' | 'exact' | 'returns' | 'exits';
  readonly tangentToRight: boolean;
  readonly returnsToDeflect: boolean;
}

export type ThreeStageRegion = 'accel' | 'deflect' | 'magnetic' | 'drift' | 'plate-hit';

export interface ThreeStageComboState {
  readonly t: number;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly stage: ThreeStageRegion;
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

/** Strict geometric tolerance separating exact tangency from real exit/return. */
export const TANGENT_POS_TOL = 1e-9;
export const TANGENT_B_REL_TOL = 1e-9;
const EVENT_TIME_TOL = 1e-13;
const PLATE_GEO_TOL = 1e-12;
const ZERO_FIELD: EmFields = { E: { x: 0, y: 0, z: 0 }, B: { x: 0, y: 0, z: 0 } };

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

function regionField(region: Exclude<ThreeStageRegion, 'plate-hit'>, p: ThreeStageComboParams): EmFields {
  if (region === 'accel') {
    const signQ = p.chargeC >= 0 ? 1 : -1;
    const eAccel = (Math.abs(p.uAccelV) / THREE_STAGE_L1) * signQ;
    return { E: { x: eAccel, y: 0, z: 0 }, B: { x: 0, y: 0, z: 0 } };
  }
  if (region === 'deflect') {
    const eDefl = -p.uDeflectV / THREE_STAGE_D;
    return { E: { x: 0, y: eDefl, z: 0 }, B: { x: 0, y: 0, z: 0 } };
  }
  if (region === 'magnetic') {
    return { E: { x: 0, y: 0, z: 0 }, B: { x: 0, y: 0, z: -p.bFieldT } };
  }
  return ZERO_FIELD;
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
      xRightMost: Infinity,
      hitsDeflectPlate: false,
      tangentStatus: 'none',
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
  const cyclotronR = absB > 1e-9 ? (m * v1) / (Math.abs(q) * absB) : Infinity;
  const sinTheta = v1 > 1e-9 ? exitVy / v1 : 0;
  const cosTheta = v1 > 1e-9 ? v0 / v1 : 1;

  const nx = -sgnQB * sinTheta;
  const ny = sgnQB * cosTheta;
  const centerX = Number.isFinite(cyclotronR) ? geom.deflectEndX + nx * cyclotronR : geom.deflectEndX;
  const centerY = Number.isFinite(cyclotronR) ? exitY + ny * cyclotronR : exitY;

  const wb = geom.bEndX - geom.deflectEndX;
  const bMinTangent = Math.max(0, (m * v1 * (1 - sgnQB * sinTheta)) / (Math.abs(q) * wb));
  const xRightMost = Number.isFinite(cyclotronR) ? centerX + cyclotronR : Infinity;

  let tangentStatus: ThreeStageAnalytics['tangentStatus'] = 'none';
  if (!hitsDeflectPlate && absB > 1e-9) {
    const bErr = Math.abs(absB - bMinTangent);
    const xErr = Math.abs(xRightMost - geom.bEndX);
    if (xErr <= TANGENT_POS_TOL || bErr <= TANGENT_B_REL_TOL * Math.max(1, bMinTangent)) {
      tangentStatus = 'exact';
    } else if (xRightMost < geom.bEndX - TANGENT_POS_TOL) {
      tangentStatus = 'returns';
    } else {
      tangentStatus = 'exits';
    }
  } else if (!hitsDeflectPlate) {
    tangentStatus = 'exits';
  }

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
    xRightMost,
    hitsDeflectPlate,
    tangentStatus,
    tangentToRight: tangentStatus === 'exact',
    returnsToDeflect: tangentStatus === 'returns',
  };
}

function advanceInRegion(
  s0: ChargedParticleState,
  region: Exclude<ThreeStageRegion, 'plate-hit'>,
  p: ThreeStageComboParams,
  stepDt: number
): ChargedParticleState {
  const m = Math.max(0.2, p.massKg);
  if (region === 'magnetic' && stepDt !== 0) {
    const q = p.chargeC;
    const bz = -p.bFieldT;
    const omega = -(q * bz) / m; // dvx/dt = -omega*vy, dvy/dt = +omega*vx (for bz = -B < 0, q > 0 => omega = qB/m > 0)
    if (Math.abs(omega) > 1e-12) {
      const ang = omega * stepDt;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const vx0 = s0.velocity.x;
      const vy0 = s0.velocity.y;
      const vx1 = vx0 * cosA - vy0 * sinA;
      const vy1 = vx0 * sinA + vy0 * cosA;
      // Exact integral of velocity over [0, stepDt]:
      const dx = (vx0 * sinA + vy0 * (cosA - 1)) / omega;
      const dy = (vx0 * (1 - cosA) + vy0 * sinA) / omega;
      return {
        position: { x: s0.position.x + dx, y: s0.position.y + dy, z: s0.position.z + s0.velocity.z * stepDt },
        velocity: { x: vx1, y: vy1, z: s0.velocity.z },
        t: s0.t + stepDt,
      };
    }
    return {
      position: {
        x: s0.position.x + s0.velocity.x * stepDt,
        y: s0.position.y + s0.velocity.y * stepDt,
        z: s0.position.z + s0.velocity.z * stepDt,
      },
      velocity: { ...s0.velocity },
      t: s0.t + stepDt,
    };
  }
  const f = regionField(region, p);
  return stepBorisPusher(s0, () => f, p.chargeC, m, stepDt);
}

interface SubstepOutcome {
  ps: ChargedParticleState;
  stage: ThreeStageRegion;
  keOnBEntry: number | null;
  keDriftInB: number;
  events: PhysicsEvent[];
  points: ThreeStagePoint[];
  halted: boolean;
}

function isExactOrInsideRight(analytics: ThreeStageAnalytics, geom: ThreeStageGeometry): boolean {
  return analytics.tangentStatus === 'exact' || analytics.xRightMost <= geom.bEndX + TANGENT_POS_TOL;
}

function advancePiecewise(
  startPs: ChargedParticleState,
  startStage: ThreeStageRegion,
  p: ThreeStageComboParams,
  geom: ThreeStageGeometry,
  analytics: ThreeStageAnalytics,
  duration: number,
  initialKeOnBEntry: number | null,
  initialKeDriftInB: number,
  recordEvents: boolean
): SubstepOutcome {
  let ps = startPs;
  let stage: ThreeStageRegion = startStage;
  let keOnBEntry = initialKeOnBEntry;
  let keDriftInB = initialKeDriftInB;
  const m = Math.max(0.2, p.massKg);
  const events: PhysicsEvent[] = [];
  const points: ThreeStagePoint[] = [];

  let remaining = duration;
  let guard = 0;

  while (remaining > 1e-13 && guard < 16) {
    guard++;
    if (stage === 'plate-hit') {
      return { ps, stage, keOnBEntry, keDriftInB, events, points, halted: true };
    }

    const activeRegion: Exclude<ThreeStageRegion, 'plate-hit'> = stage;
    const stepFn = (s0: ChargedParticleState, h: number) => advanceInRegion(s0, activeRegion, p, h);
    const nextPs = stepFn(ps, remaining);

    if (activeRegion === 'accel') {
      if (ps.position.x < geom.deflectStartX && nextPs.position.x >= geom.deflectStartX) {
        const hit = bisectEvent(ps, ps.t, remaining, stepFn, (z) => z.position.x - geom.deflectStartX, { timeTolerance: EVENT_TIME_TOL });
        const crossDt = hit ? Math.max(0, Math.min(remaining, hit.time - ps.t)) : remaining;
        ps = hit ? hit.state : nextPs;
        ps = { ...ps, position: { ...ps.position, x: geom.deflectStartX } };
        remaining -= crossDt;
        stage = 'deflect';
        points.push({ x: ps.position.x, y: ps.position.y });
        if (recordEvents) {
          events.push({
            id: `enter-deflect-${ps.t.toFixed(7)}`,
            time: ps.t,
            label: '进入偏转电场 (x = 0)',
            position: { x: ps.position.x, y: ps.position.y },
            metrics: { vx: ps.velocity.x },
          });
        }
        continue;
      }
      ps = nextPs;
      remaining = 0;
      break;
    }

    if (activeRegion === 'deflect') {
      // Defensive guard: never project an out-of-gap particle onto a plate surface.
      if (Math.abs(ps.position.y) > geom.plateHalfGap + PLATE_GEO_TOL) {
        stage = 'drift';
        continue;
      }
      const crossingPlate =
        Math.abs(ps.position.y) <= geom.plateHalfGap + PLATE_GEO_TOL &&
        Math.abs(nextPs.position.y) >= geom.plateHalfGap &&
        (Math.abs(ps.position.y) < geom.plateHalfGap ||
          (ps.position.y > 0 && nextPs.velocity.y > 0) ||
          (ps.position.y < 0 && nextPs.velocity.y < 0));
      const crossB = ps.position.x < geom.deflectEndX && nextPs.position.x >= geom.deflectEndX && nextPs.velocity.x > 0;
      const crossLeft = ps.position.x > geom.deflectStartX && nextPs.position.x <= geom.deflectStartX && nextPs.velocity.x < 0;

      let plateHitTime = Infinity;
      let enterBTime = Infinity;
      let crossLeftTime = Infinity;
      let plateRes: { time: number; state: ChargedParticleState } | null = null;
      let enterBRes: { time: number; state: ChargedParticleState } | null = null;
      let leftRes: { time: number; state: ChargedParticleState } | null = null;

      if (crossingPlate) {
        plateRes = bisectEvent(ps, ps.t, remaining, stepFn, (z) => Math.abs(z.position.y) - geom.plateHalfGap, { timeTolerance: EVENT_TIME_TOL });
        if (plateRes) plateHitTime = plateRes.time;
      }
      if (crossB) {
        enterBRes = bisectEvent(ps, ps.t, remaining, stepFn, (z) => z.position.x - geom.deflectEndX, { timeTolerance: EVENT_TIME_TOL });
        enterBTime = enterBRes ? enterBRes.time : nextPs.t;
      }
      if (crossLeft) {
        leftRes = bisectEvent(ps, ps.t, remaining, stepFn, (z) => geom.deflectStartX - z.position.x, { timeTolerance: EVENT_TIME_TOL });
        crossLeftTime = leftRes ? leftRes.time : nextPs.t;
      }

      const earliest = Math.min(plateHitTime, enterBTime, crossLeftTime);
      if (plateRes && plateHitTime === earliest) {
        const signY = plateRes.state.position.y >= 0 ? 1 : -1;
        ps = { ...plateRes.state, position: { ...plateRes.state.position, y: signY * geom.plateHalfGap } };
        stage = 'plate-hit';
        remaining = 0;
        points.push({ x: ps.position.x, y: ps.position.y });
        if (recordEvents) {
          events.push({
            id: `plate-hit-${ps.t.toFixed(7)}`,
            time: ps.t,
            label: '打到偏转极板',
            position: { x: ps.position.x, y: ps.position.y },
          });
        }
        return { ps, stage, keOnBEntry, keDriftInB, events, points, halted: true };
      }

      if (crossB && enterBTime === earliest) {
        const crossDt = enterBRes ? Math.max(0, Math.min(remaining, enterBRes.time - ps.t)) : remaining;
        ps = enterBRes ? enterBRes.state : nextPs;
        ps = { ...ps, position: { ...ps.position, x: geom.deflectEndX } };
        remaining -= crossDt;
        stage = 'magnetic';
        const ke = 0.5 * m * (ps.velocity.x ** 2 + ps.velocity.y ** 2);
        keOnBEntry = keOnBEntry ?? ke;
        points.push({ x: ps.position.x, y: ps.position.y });
        if (recordEvents) {
          events.push({
            id: `enter-bfield-${ps.t.toFixed(7)}`,
            time: ps.t,
            label: '进入有界磁场',
            position: { x: ps.position.x, y: ps.position.y },
            metrics: { y: ps.position.y, speed: Math.hypot(ps.velocity.x, ps.velocity.y) },
          });
        }
        continue;
      }

      if (crossLeft && crossLeftTime === earliest) {
        const crossDt = leftRes ? Math.max(0, Math.min(remaining, leftRes.time - ps.t)) : remaining;
        ps = leftRes ? leftRes.state : nextPs;
        ps = { ...ps, position: { ...ps.position, x: geom.deflectStartX } };
        remaining -= crossDt;
        stage = 'accel';
        points.push({ x: ps.position.x, y: ps.position.y });
        continue;
      }

      ps = nextPs;
      remaining = 0;
      break;
    }

    if (activeRegion === 'magnetic') {
      const mayTouchOrReturnRight = isExactOrInsideRight(analytics, geom);
      const crossesTurnVx = ps.velocity.x > 0 && nextPs.velocity.x <= 0;
      // Strict directed exit check: never treat exact tangency as exiting right boundary.
      const crossesRightExit = !mayTouchOrReturnRight && ps.position.x <= geom.bEndX && nextPs.position.x > geom.bEndX;
      const crossesLeftReturn = ps.velocity.x < 0 && ps.position.x >= geom.deflectEndX && nextPs.position.x < geom.deflectEndX;

      if (crossesTurnVx) {
        const turnHit = bisectEvent(ps, ps.t, remaining, stepFn, (z) => -z.velocity.x, { timeTolerance: EVENT_TIME_TOL });
        if (turnHit) {
          const isTangent = analytics.tangentStatus === 'exact' || Math.abs(turnHit.state.position.x - geom.bEndX) <= TANGENT_POS_TOL;
          const clampedX = isTangent ? geom.bEndX : turnHit.state.position.x;
          if (recordEvents) {
            events.push({
              id: isTangent ? `tangent-bfield-${turnHit.time.toFixed(7)}` : `max-penetration-${turnHit.time.toFixed(7)}`,
              time: turnHit.time,
              label: isTangent ? '与磁场右边界精确相切折返' : '磁场内最右端转折点',
              position: { x: clampedX, y: turnHit.state.position.y },
              metrics: { xMax: clampedX, gapToRightM: geom.bEndX - clampedX },
            });
          }
          points.push({ x: clampedX, y: turnHit.state.position.y });
          // Continue remainder inside pure magnetic field from exact apex (vx = 0)
          const dtToTurn = Math.max(0, Math.min(remaining, turnHit.time - ps.t));
          ps = {
            ...turnHit.state,
            position: { ...turnHit.state.position, x: clampedX },
            velocity: { ...turnHit.state.velocity, x: 0 },
          };
          if (keOnBEntry !== null) {
            const keApex = 0.5 * m * (ps.velocity.x ** 2 + ps.velocity.y ** 2);
            keDriftInB = Math.max(keDriftInB, Math.abs(keApex - keOnBEntry));
          }
          remaining -= dtToTurn;
          if (remaining > 1e-13) {
            const remStep = stepFn(ps, remaining);
            ps = remStep;
            remaining = 0;
            if (keOnBEntry !== null) {
              const keNow = 0.5 * m * (ps.velocity.x ** 2 + ps.velocity.y ** 2);
              keDriftInB = Math.max(keDriftInB, Math.abs(keNow - keOnBEntry));
            }
          }
          continue;
        }
      }

      if (crossesRightExit) {
        const exitHit = bisectEvent(ps, ps.t, remaining, stepFn, (z) => z.position.x - geom.bEndX, { timeTolerance: EVENT_TIME_TOL });
        const crossDt = exitHit ? Math.max(0, Math.min(remaining, exitHit.time - ps.t)) : remaining;
        ps = exitHit ? exitHit.state : nextPs;
        ps = { ...ps, position: { ...ps.position, x: geom.bEndX } };
        if (keOnBEntry !== null) {
          const keExit = 0.5 * m * (ps.velocity.x ** 2 + ps.velocity.y ** 2);
          keDriftInB = Math.max(keDriftInB, Math.abs(keExit - keOnBEntry));
        }
        remaining -= crossDt;
        stage = 'drift';
        points.push({ x: ps.position.x, y: ps.position.y });
        if (recordEvents) {
          events.push({
            id: `exit-bfield-${ps.t.toFixed(7)}`,
            time: ps.t,
            label: '射出磁场右边界',
            position: { x: ps.position.x, y: ps.position.y },
          });
        }
        continue;
      }

      if (crossesLeftReturn) {
        const leftHit = bisectEvent(ps, ps.t, remaining, stepFn, (z) => geom.deflectEndX - z.position.x, { timeTolerance: EVENT_TIME_TOL });
        const crossDt = leftHit ? Math.max(0, Math.min(remaining, leftHit.time - ps.t)) : remaining;
        const hitState = leftHit ? leftHit.state : nextPs;
        // Independent circle-line geometry check using conserved magnetic guiding center
        // so bisection time tolerance cannot induce a spurious branch swap near y = ±D/2.
        let yEval = hitState.position.y;
        const omega = (p.chargeC * p.bFieldT) / m;
        if (Math.abs(omega) > 1e-12) {
          const cx = ps.position.x - ps.velocity.y / omega;
          const cy = ps.position.y + ps.velocity.x / omega;
          const r2 = (ps.velocity.x * ps.velocity.x + ps.velocity.y * ps.velocity.y) / (omega * omega);
          const dx = geom.deflectEndX - cx;
          const rad = r2 - dx * dx;
          if (rad >= -1e-12) {
            const sgnArc = hitState.position.y >= cy ? 1 : -1;
            const yArc = cy + sgnArc * Math.sqrt(Math.max(0, rad));
            const convTol =
              Math.abs(hitState.velocity.y) * Math.max(EVENT_TIME_TOL, leftHit?.bracketWidth ?? 0) +
              PLATE_GEO_TOL;
            if (Math.abs(hitState.position.y - yArc) <= convTol) {
              yEval = yArc;
            }
          }
        }
        ps = { ...hitState, position: { ...hitState.position, x: geom.deflectEndX, y: yEval } };
        if (keOnBEntry !== null) {
          const keLeave = 0.5 * m * (ps.velocity.x ** 2 + ps.velocity.y ** 2);
          keDriftInB = Math.max(keDriftInB, Math.abs(keLeave - keOnBEntry));
        }
        const absY = Math.abs(yEval);
        if (absY < geom.plateHalfGap - PLATE_GEO_TOL) {
          remaining -= crossDt;
          stage = 'deflect';
          points.push({ x: ps.position.x, y: ps.position.y });
          if (recordEvents) {
            events.push({
              id: `return-deflect-${ps.t.toFixed(7)}`,
              time: ps.t,
              label: '折返重入偏转电场',
              position: { x: ps.position.x, y: ps.position.y },
            });
          }
          continue;
        }
        if (absY > geom.plateHalfGap + PLATE_GEO_TOL) {
          remaining -= crossDt;
          stage = 'drift';
          points.push({ x: ps.position.x, y: ps.position.y });
          if (recordEvents) {
            events.push({
              id: `bypass-deflect-outside-${ps.t.toFixed(7)}`,
              time: ps.t,
              label: '绕过偏转极板进入无场漂移区',
              position: { x: ps.position.x, y: ps.position.y },
              metrics: { y: ps.position.y, clearanceM: absY - geom.plateHalfGap },
            });
          }
          continue;
        }
        // Grazing the right endpoint of a finite deflecting plate stops here.
        const signY = yEval >= 0 ? 1 : -1;
        ps = { ...ps, position: { ...ps.position, x: geom.deflectEndX, y: signY * geom.plateHalfGap } };
        stage = 'plate-hit';
        remaining = 0;
        points.push({ x: ps.position.x, y: ps.position.y });
        if (recordEvents) {
          events.push({
            id: `plate-hit-${ps.t.toFixed(7)}`,
            time: ps.t,
            label: '打到偏转极板端点',
            position: { x: ps.position.x, y: ps.position.y },
          });
        }
        return { ps, stage, keOnBEntry, keDriftInB, events, points, halted: true };
      }

      // Clamp infinitesimal floating-point noise at an exact tangent apex
      const safeNextPs =
        mayTouchOrReturnRight && nextPs.position.x > geom.bEndX && nextPs.position.x <= geom.bEndX + 1e-6
          ? { ...nextPs, position: { ...nextPs.position, x: geom.bEndX } }
          : nextPs;
      ps = safeNextPs;
      remaining = 0;
      if (keOnBEntry !== null) {
        const keNow = 0.5 * m * (ps.velocity.x ** 2 + ps.velocity.y ** 2);
        keDriftInB = Math.max(keDriftInB, Math.abs(keNow - keOnBEntry));
      }
      break;
    }

    // Drift region (free motion): check earliest intersection with finite plates or region apertures
    let bestDt = Infinity;
    let bestKind: 'plate-top' | 'plate-bot' | 'enter-deflect-right' | 'enter-deflect-left' | 'enter-magnetic' | 'enter-accel' | null = null;
    const x0 = ps.position.x;
    const y0 = ps.position.y;
    const vx0 = ps.velocity.x;
    const vy0 = ps.velocity.y;
    const consider = (dtHit: number, kind: NonNullable<typeof bestKind>) => {
      if (dtHit > PLATE_GEO_TOL && dtHit <= remaining + PLATE_GEO_TOL && dtHit < bestDt) {
        bestDt = Math.min(remaining, dtHit);
        bestKind = kind;
      }
    };

    if (Math.abs(vy0) > 1e-12) {
      for (const [yPlate, kind] of [
        [geom.plateHalfGap, 'plate-top'] as const,
        [-geom.plateHalfGap, 'plate-bot'] as const,
      ]) {
        const dtHit = (yPlate - y0) / vy0;
        if (dtHit > PLATE_GEO_TOL && dtHit <= remaining + PLATE_GEO_TOL) {
          const xHit = x0 + vx0 * dtHit;
          if (xHit >= geom.deflectStartX - PLATE_GEO_TOL && xHit <= geom.deflectEndX + PLATE_GEO_TOL) {
            consider(dtHit, kind);
          }
        }
      }
    }

    if (vx0 < -1e-12 && x0 >= geom.deflectEndX - PLATE_GEO_TOL) {
      const dtHit = (geom.deflectEndX - x0) / vx0;
      if (dtHit > PLATE_GEO_TOL && dtHit <= remaining + PLATE_GEO_TOL) {
        const yHit = y0 + vy0 * dtHit;
        if (Math.abs(yHit) < geom.plateHalfGap - PLATE_GEO_TOL) consider(dtHit, 'enter-deflect-right');
      }
    }
    if (vx0 > 1e-12 && x0 <= geom.deflectEndX + PLATE_GEO_TOL && x0 < geom.deflectEndX) {
      const dtHit = (geom.deflectEndX - x0) / vx0;
      consider(dtHit, 'enter-magnetic');
    }
    if (vx0 > 1e-12 && x0 <= geom.deflectStartX + PLATE_GEO_TOL && x0 < geom.deflectStartX) {
      const dtHit = (geom.deflectStartX - x0) / vx0;
      if (dtHit > PLATE_GEO_TOL && dtHit <= remaining + PLATE_GEO_TOL) {
        const yHit = y0 + vy0 * dtHit;
        if (Math.abs(yHit) < geom.plateHalfGap - PLATE_GEO_TOL) consider(dtHit, 'enter-deflect-left');
      }
    }
    if (vx0 < -1e-12 && x0 >= geom.deflectStartX - PLATE_GEO_TOL && x0 > geom.deflectStartX) {
      const dtHit = (geom.deflectStartX - x0) / vx0;
      if (dtHit > PLATE_GEO_TOL && dtHit <= remaining + PLATE_GEO_TOL) {
        const yHit = y0 + vy0 * dtHit;
        if (Math.abs(yHit) < geom.plateHalfGap - PLATE_GEO_TOL) consider(dtHit, 'enter-accel');
      }
    }

    if (bestKind !== null) {
      const hitPs = stepFn(ps, bestDt);
      remaining = Math.max(0, remaining - bestDt);
      if (bestKind === 'plate-top' || bestKind === 'plate-bot') {
        const signY = bestKind === 'plate-top' ? 1 : -1;
        ps = { ...hitPs, position: { ...hitPs.position, y: signY * geom.plateHalfGap } };
        stage = 'plate-hit';
        remaining = 0;
        points.push({ x: ps.position.x, y: ps.position.y });
        if (recordEvents) {
          events.push({
            id: `plate-hit-${ps.t.toFixed(7)}`,
            time: ps.t,
            label: '打到偏转极板外表面',
            position: { x: ps.position.x, y: ps.position.y },
          });
        }
        return { ps, stage, keOnBEntry, keDriftInB, events, points, halted: true };
      }
      if (bestKind === 'enter-deflect-right' || bestKind === 'enter-deflect-left') {
        const edgeX = bestKind === 'enter-deflect-right' ? geom.deflectEndX : geom.deflectStartX;
        ps = { ...hitPs, position: { ...hitPs.position, x: edgeX } };
        stage = 'deflect';
        points.push({ x: ps.position.x, y: ps.position.y });
        if (recordEvents) {
          events.push({
            id: `return-deflect-${ps.t.toFixed(7)}`,
            time: ps.t,
            label: bestKind === 'enter-deflect-right' ? '从右开口进入偏转电场' : '从左开口进入偏转电场',
            position: { x: ps.position.x, y: ps.position.y },
          });
        }
        continue;
      }
      if (bestKind === 'enter-magnetic') {
        ps = { ...hitPs, position: { ...hitPs.position, x: geom.deflectEndX } };
        stage = 'magnetic';
        const ke = 0.5 * m * (ps.velocity.x ** 2 + ps.velocity.y ** 2);
        keOnBEntry = keOnBEntry ?? ke;
        points.push({ x: ps.position.x, y: ps.position.y });
        if (recordEvents) {
          events.push({
            id: `enter-bfield-${ps.t.toFixed(7)}`,
            time: ps.t,
            label: '再次进入有界磁场',
            position: { x: ps.position.x, y: ps.position.y },
          });
        }
        continue;
      }
      ps = { ...hitPs, position: { ...hitPs.position, x: geom.deflectStartX } };
      stage = 'accel';
      points.push({ x: ps.position.x, y: ps.position.y });
      continue;
    }

    ps = nextPs;
    remaining = 0;
    break;
  }

  return { ps, stage, keOnBEntry, keDriftInB, events, points, halted: false };
}

function tracePreviewTrail(p: ThreeStageComboParams, maxTime = 3.2): ThreeStagePoint[] {
  const geom = getThreeStageGeometry(p);
  const analytics = analyzeThreeStage(p);
  const pts: ThreeStagePoint[] = [{ x: geom.accelStartX, y: 0 }];
  if (Math.abs(p.chargeC) < 1e-6 || p.uAccelV <= 0) return pts;

  let ps: ChargedParticleState = {
    position: { x: geom.accelStartX, y: 0, z: 0 },
    velocity: { x: 0, y: 0, z: 0 },
    t: 0,
  };
  let stage: ThreeStageRegion = 'accel';
  const h = 1 / 240;
  const steps = Math.min(900, Math.ceil(maxTime / h));
  for (let i = 0; i < steps; i++) {
    const out = advancePiecewise(ps, stage, p, geom, analytics, h, null, 0, false);
    ps = out.ps;
    stage = out.stage;
    for (const pt of out.points) pts.push(pt);
    if (i % 2 === 0) pts.push({ x: ps.position.x, y: ps.position.y });
    if (out.halted) break;
    if (ps.position.x > geom.bEndX + 1.8 || ps.position.x < geom.accelStartX - 1.2 || Math.abs(ps.position.y) > 4.2) break;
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

export function stepThreeStage(
  state: ThreeStageComboState,
  p: ThreeStageComboParams,
  dt: number
): StepResult<ThreeStageComboState> {
  if (!Number.isFinite(dt) || dt < 0) throw new Error(`Invalid dt: ${dt}`);
  if (dt === 0) return { nextState: state, events: [] };
  if (state.stage === 'plate-hit') return { nextState: state, events: [], advancedTime: 0, halt: true };

  const geom = getThreeStageGeometry(p);
  const analytics = state.analytics;
  const m = Math.max(0.2, p.massKg);
  const maxSub = 1 / 480;
  const nSub = Math.max(1, Math.ceil(dt / maxSub));
  const h = dt / nSub;

  let ps: ChargedParticleState = {
    position: { x: state.x, y: state.y, z: 0 },
    velocity: { x: state.vx, y: state.vy, z: 0 },
    t: state.t,
  };
  let stage: ThreeStageRegion = state.stage;
  let keOnBEntry = state.keOnBEntry;
  let keDriftInB = state.keDriftInB;
  const newEvents: PhysicsEvent[] = [];
  const trail = [...state.trail];

  for (let i = 0; i < nSub; i++) {
    const prevX = ps.position.x;
    const prevY = ps.position.y;
    const out = advancePiecewise(ps, stage, p, geom, analytics, h, keOnBEntry, keDriftInB, true);
    ps = out.ps;
    stage = out.stage;
    keOnBEntry = out.keOnBEntry;
    keDriftInB = out.keDriftInB;
    for (const ev of out.events) newEvents.push(ev);
    for (const pt of out.points) {
      const last = trail[trail.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) > 1e-4) trail.push(pt);
    }

    if (out.halted) {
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
    xRightMost: Number.isFinite(s.analytics.xRightMost) ? s.analytics.xRightMost : 999,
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
