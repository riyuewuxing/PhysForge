import { bisectEvent, stepVelocityVerlet } from '@physforge/physics-core';
import type { InvariantReport, PhysicsEvent, StepResult } from '@physforge/sim-sdk';

export type CollisionSpringMode =
  | 'elastic-free'
  | 'wall-spring-rebound'
  | 'inelastic-stick'
  | 'mass-ratio-rebound';

export type CollisionSpringParams = {
  mode: CollisionSpringMode;
  m1: number;
  m2: number;
  v10: number;
  v20: number;
  stiffnessK: number;
  springRestLength: number;
};

export interface CollisionSpringState {
  readonly t: number;
  readonly x1: number;
  readonly x2: number;
  readonly v1: number;
  readonly v2: number;
  readonly phase: 'approach' | 'compressing' | 'wall-hold' | 'locked' | 'separated';
  readonly wallContact: boolean;
  readonly springForce: number;
  readonly compression: number;
  readonly maxCompressionSeen: number;
  readonly maxEpSeen: number;
  readonly epAnalyticMax: number;
  readonly ke1: number;
  readonly ke2: number;
  readonly ep: number;
  readonly totalEnergy: number;
  readonly initialEnergy: number;
  readonly energyLoss: number;
  readonly momentum: number;
  readonly initialMomentum: number;
  readonly freeStageMomentumRef: number | null;
  readonly freeStageMomentumDrift: number;
  readonly events: readonly PhysicsEvent[];
}

export const BLOCK_WIDTH = 0.72;
export const WALL_X = 2.6;

const safeM = (m: number) => Math.max(0.2, Number.isFinite(m) ? m : 1);
const safeK = (k: number) => Math.max(5, Number.isFinite(k) ? k : 40);
const safeL0 = (l: number) => Math.max(0.6, Math.min(2.6, Number.isFinite(l) ? l : 1.6));

export function analyticMaxSpringEnergy(p: CollisionSpringParams): number {
  const m1 = safeM(p.m1);
  const m2 = safeM(p.m2);
  const dv = p.v10 - p.v20;
  if (p.mode === 'wall-spring-rebound') {
    return p.v10 > 0 ? 0.5 * m1 * p.v10 * p.v10 : 0;
  }
  if (dv <= 0) return 0;
  return 0.5 * ((m1 * m2) / (m1 + m2)) * dv * dv;
}

function springGap(x1: number, x2: number, l0: number): number {
  return (x2 - x1 - BLOCK_WIDTH) - l0;
}

export function createInitialState(p: CollisionSpringParams): CollisionSpringState {
  const m1 = safeM(p.m1);
  const m2 = safeM(p.m2);
  const l0 = safeL0(p.springRestLength);
  const hasWall = p.mode === 'wall-spring-rebound';
  const x2 = hasWall ? WALL_X - BLOCK_WIDTH * 0.5 : 1.1;
  const x1 = x2 - BLOCK_WIDTH - l0 - 0.85;
  const v2 = hasWall ? 0 : p.v20;
  const ke1 = 0.5 * m1 * p.v10 * p.v10;
  const ke2 = 0.5 * m2 * v2 * v2;
  const totalE = ke1 + ke2;
  const mom = m1 * p.v10 + m2 * v2;

  return {
    t: 0,
    x1,
    x2,
    v1: p.v10,
    v2,
    phase: 'approach',
    wallContact: hasWall,
    springForce: 0,
    compression: 0,
    maxCompressionSeen: 0,
    maxEpSeen: 0,
    epAnalyticMax: analyticMaxSpringEnergy(p),
    ke1,
    ke2,
    ep: 0,
    totalEnergy: totalE,
    initialEnergy: totalE,
    energyLoss: 0,
    momentum: mom,
    initialMomentum: mom,
    freeStageMomentumRef: hasWall ? null : mom,
    freeStageMomentumDrift: 0,
    events: [],
  };
}

export function stepCollisionSpring(
  state: CollisionSpringState,
  p: CollisionSpringParams,
  dt: number
): StepResult<CollisionSpringState> {
  if (!Number.isFinite(dt) || dt < 0) throw new Error(`Invalid dt: ${dt}`);
  if (dt === 0) return { nextState: state, events: [] };

  const m1 = safeM(p.m1);
  const m2 = safeM(p.m2);
  const k = safeK(p.stiffnessK);
  const l0 = safeL0(p.springRestLength);

  const maxSub = 1 / 480;
  const nSub = Math.max(1, Math.ceil(dt / maxSub));
  const h = dt / nSub;

  let { x1, x2, v1, v2, phase, wallContact, maxCompressionSeen, maxEpSeen, energyLoss, freeStageMomentumRef, freeStageMomentumDrift } = state;
  let t = state.t;
  const newEvents: PhysicsEvent[] = [];

  for (let i = 0; i < nSub; i++) {
    const prevGap = springGap(x1, x2, l0);
    const prevRelV = v1 - v2;

    if (phase === 'locked') {
      // Blocks move together at common velocity with compressed spring locked
      x1 += v1 * h;
      x2 += v2 * h;
      t += h;
    } else if (phase === 'approach' || phase === 'separated') {
      const nextX1 = x1 + v1 * h;
      const nextX2 = x2 + v2 * h;
      const nextGap = springGap(nextX1, nextX2, l0);

      if (phase === 'approach' && prevGap > 0 && nextGap <= 0 && prevRelV > 0) {
        const hit = bisectEvent(
          { x1, x2, v1, v2, t },
          t,
          h,
          (z, sd) => ({ ...z, x1: z.x1 + z.v1 * sd, x2: z.x2 + z.v2 * sd, t: z.t + sd }),
          (z) => -springGap(z.x1, z.x2, l0),
          { timeTolerance: 1e-8 }
        );
        const dtHit = hit ? hit.timeOffset : h;
        const hitX1 = hit ? hit.state.x1 : nextX1;
        const hitX2 = hit ? hit.state.x2 : nextX2;
        const hitT = hit ? hit.time : t + h;

        newEvents.push({
          id: `spring-contact-${hitT.toFixed(7)}`,
          time: hitT,
          label: '碰触弹簧 (x₁ + L₀ = x₂)',
          position: { x: (hitX1 + hitX2) * 0.5, y: 0 },
          metrics: { v1, v2 },
        });
        x1 = hitX1;
        x2 = hitX2;
        t = hitT;
        phase = wallContact ? 'wall-hold' : 'compressing';
        // Integrate remaining fractional step smoothly with VelocityVerlet
        const rem = Math.max(0, h - dtHit);
        if (rem > 1e-12) {
          const vv = stepVelocityVerlet(
            { positions: [x1, x2], velocities: [v1, v2], t },
            rem,
            (pos) => {
              const comp = Math.max(0, -springGap(pos[0]!, pos[1]!, l0));
              const f = k * comp;
              return wallContact ? [-f / m1, 0] : [-f / m1, f / m2];
            }
          );
          x1 = vv.positions[0]!;
          x2 = vv.positions[1]!;
          v1 = vv.velocities[0]!;
          v2 = vv.velocities[1]!;
          t = vv.t;
        }
      } else {
        x1 = nextX1;
        x2 = nextX2;
        t += h;
      }
    } else {
      // Coupled spring stage ('compressing' or 'wall-hold') integrated via VelocityVerlet
      const accelFn = (pos: readonly number[]) => {
        const comp = -springGap(pos[0]!, pos[1]!, l0);
        // When B is held by right wall, spring pushes A left during compression only
        if (wallContact) {
          const f = k * Math.max(0, comp);
          return [-f / m1, 0];
        }
        const f = k * comp;
        return [-f / m1, f / m2];
      };

      const adv = (z: { x1: number; x2: number; v1: number; v2: number; t: number }, sd: number) => {
        const vv = stepVelocityVerlet({ positions: [z.x1, z.x2], velocities: [z.v1, z.v2], t: z.t }, sd, accelFn);
        return { x1: vv.positions[0]!, x2: vv.positions[1]!, v1: vv.velocities[0]!, v2: vv.velocities[1]!, t: vv.t };
      };

      const cur = { x1, x2, v1, v2, t };
      const nxt = adv(cur, h);

      // Event 1: Max compression (v1 - v2 crosses zero from positive to negative)
      if (!wallContact && prevRelV > 0 && nxt.v1 - nxt.v2 <= 0) {
        const hit = bisectEvent(cur, t, h, adv, (z) => -(z.v1 - z.v2), { timeTolerance: 1e-8 });
        if (hit) {
          const comp = Math.max(0, -springGap(hit.state.x1, hit.state.x2, l0));
          const epPeak = 0.5 * k * comp * comp;
          maxCompressionSeen = Math.max(maxCompressionSeen, comp);
          maxEpSeen = Math.max(maxEpSeen, epPeak);
          newEvents.push({
            id: `max-comp-${hit.time.toFixed(7)}`,
            time: hit.time,
            label: `共速最大压缩 · E_p,max = ${epPeak.toFixed(2)} J`,
            position: { x: (hit.state.x1 + hit.state.x2) * 0.5, y: 0 },
            metrics: { vEq: hit.state.v1, epMax: epPeak, compression: comp },
          });
          if (p.mode === 'inelastic-stick') {
            const vEq = (m1 * hit.state.v1 + m2 * hit.state.v2) / (m1 + m2);
            const eBefore = 0.5 * m1 * hit.state.v1 ** 2 + 0.5 * m2 * hit.state.v2 ** 2 + epPeak;
            const eAfter = 0.5 * (m1 + m2) * vEq * vEq;
            // Energy stored in locked spring stays as Ep; inelastic loss is relative KE lost
            energyLoss = Math.max(0, eBefore - eAfter - epPeak);
            const rem = Math.max(0, h - hit.timeOffset);
            x1 = hit.state.x1 + vEq * rem;
            x2 = hit.state.x2 + vEq * rem;
            v1 = vEq;
            v2 = vEq;
            t = hit.time + rem;
            phase = 'locked';
            continue;
          }
        }
      }

      // Event 2 (wall mode): A stops & reverses (v1 crosses 0 from positive to negative) -> max compression
      if (wallContact && v1 > 0 && nxt.v1 <= 0) {
        const hit = bisectEvent(cur, t, h, adv, (z) => -z.v1, { timeTolerance: 1e-8 });
        if (hit) {
          const comp = Math.max(0, -springGap(hit.state.x1, hit.state.x2, l0));
          const epPeak = 0.5 * k * comp * comp;
          maxCompressionSeen = Math.max(maxCompressionSeen, comp);
          maxEpSeen = Math.max(maxEpSeen, epPeak);
          newEvents.push({
            id: `wall-max-comp-${hit.time.toFixed(7)}`,
            time: hit.time,
            label: `靠墙最大压缩 · E_p,max = ${epPeak.toFixed(2)} J`,
            position: { x: hit.state.x1, y: 0 },
            metrics: { epMax: epPeak, compression: comp },
          });
        }
      }

      // Event 3 (wall mode): spring returns to natural length with v1 < 0 -> B leaves wall!
      const nxtGap = springGap(nxt.x1, nxt.x2, l0);
      if (wallContact && prevGap <= 0 && nxtGap > 0 && nxt.v1 < 0) {
        const hit = bisectEvent(cur, t, h, adv, (z) => springGap(z.x1, z.x2, l0), { timeTolerance: 1e-8 });
        if (hit) {
          newEvents.push({
            id: `leave-wall-${hit.time.toFixed(7)}`,
            time: hit.time,
            label: '弹簧恢复原长 · 滑块 B 离墙',
            position: { x: hit.state.x2, y: 0 },
            metrics: { v1: hit.state.v1, v2: hit.state.v2 },
          });
          wallContact = false;
          phase = 'compressing'; // Attached spring now pulls B left with momentum conserved!
          freeStageMomentumRef = m1 * hit.state.v1 + m2 * hit.state.v2;
          const rem = Math.max(0, h - hit.timeOffset);
          if (rem > 1e-12) {
            const freeAccel = (pos: readonly number[]) => {
              const comp = -springGap(pos[0]!, pos[1]!, l0);
              const f = k * comp;
              return [-f / m1, f / m2];
            };
            const vv = stepVelocityVerlet(
              { positions: [hit.state.x1, hit.state.x2], velocities: [hit.state.v1, hit.state.v2], t: hit.time },
              rem,
              freeAccel
            );
            x1 = vv.positions[0]!;
            x2 = vv.positions[1]!;
            v1 = vv.velocities[0]!;
            v2 = vv.velocities[1]!;
            t = vv.t;
          } else {
            x1 = hit.state.x1;
            x2 = hit.state.x2;
            v1 = hit.state.v1;
            v2 = hit.state.v2;
            t = hit.time;
          }
          continue;
        }
      }

      // Event 4 (free elastic mode): spring restores natural length while separating -> separate
      if (!wallContact && p.mode !== 'wall-spring-rebound' && prevGap <= 0 && nxtGap > 0 && nxt.v2 > nxt.v1) {
        const hit = bisectEvent(cur, t, h, adv, (z) => springGap(z.x1, z.x2, l0), { timeTolerance: 1e-8 });
        if (hit) {
          newEvents.push({
            id: `separate-${hit.time.toFixed(7)}`,
            time: hit.time,
            label: '弹簧恢复原长 · 两滑块分离',
            position: { x: (hit.state.x1 + hit.state.x2) * 0.5, y: 0 },
            metrics: { v1: hit.state.v1, v2: hit.state.v2 },
          });
          const rem = Math.max(0, h - hit.timeOffset);
          x1 = hit.state.x1 + hit.state.v1 * rem;
          x2 = hit.state.x2 + hit.state.v2 * rem;
          v1 = hit.state.v1;
          v2 = hit.state.v2;
          t = hit.time + rem;
          phase = 'separated';
          continue;
        }
      }

      x1 = nxt.x1;
      x2 = nxt.x2;
      v1 = nxt.v1;
      v2 = nxt.v2;
      t = nxt.t;
    }

    const curComp = phase === 'compressing' || phase === 'wall-hold' || phase === 'locked'
      ? (p.mode === 'wall-spring-rebound' && !wallContact ? -springGap(x1, x2, l0) : Math.max(0, -springGap(x1, x2, l0)))
      : 0;
    const curEp = 0.5 * k * curComp * curComp;
    if (curComp > maxCompressionSeen) maxCompressionSeen = curComp;
    if (curEp > maxEpSeen) maxEpSeen = curEp;

    if (!wallContact && freeStageMomentumRef !== null) {
      const momNow = m1 * v1 + m2 * v2;
      freeStageMomentumDrift = Math.max(freeStageMomentumDrift, Math.abs(momNow - freeStageMomentumRef));
    }
  }

  const gap = springGap(x1, x2, l0);
  const compSigned =
    phase === 'approach' || phase === 'separated'
      ? 0
      : p.mode === 'wall-spring-rebound' && !wallContact
        ? -gap
        : Math.max(0, -gap);
  const springForce = k * compSigned;
  const ke1 = 0.5 * m1 * v1 * v1;
  const ke2 = 0.5 * m2 * v2 * v2;
  const ep = 0.5 * k * compSigned * compSigned;
  const totalEnergy = ke1 + ke2 + ep;
  const momentum = m1 * v1 + m2 * v2;

  return {
    nextState: {
      ...state,
      t,
      x1,
      x2,
      v1,
      v2,
      phase,
      wallContact,
      springForce,
      compression: compSigned,
      maxCompressionSeen,
      maxEpSeen,
      ke1,
      ke2,
      ep,
      totalEnergy,
      energyLoss,
      momentum,
      freeStageMomentumRef,
      freeStageMomentumDrift,
      events: newEvents.length ? [...state.events, ...newEvents] : state.events,
    },
    events: newEvents,
    advancedTime: t - state.t,
  };
}

export function computeObservables(s: CollisionSpringState, _p: CollisionSpringParams): Record<string, number> {
  return {
    x1: s.x1,
    x2: s.x2,
    v1: s.v1,
    v2: s.v2,
    ke1: s.ke1,
    ke2: s.ke2,
    ep: s.ep,
    totalEnergy: s.totalEnergy,
    energyLoss: s.energyLoss,
    maxEpSeen: s.maxEpSeen,
    epAnalyticMax: s.epAnalyticMax,
    compression: s.compression,
    springForce: s.springForce,
    momentum: s.momentum,
    freeStageMomentumDrift: s.freeStageMomentumDrift,
  };
}

export function checkInvariants(
  s: CollisionSpringState,
  initial: CollisionSpringState,
  p: CollisionSpringParams
): InvariantReport[] {
  const reports: InvariantReport[] = [];
  if (s.freeStageMomentumRef !== null) {
    const scale = Math.max(1, Math.abs(s.freeStageMomentumRef));
    const relP = s.freeStageMomentumDrift / scale;
    reports.push({
      name: '无墙自由阶段总动量守恒相对误差',
      unit: '',
      measuredError: relP,
      tolerance: 1e-6,
      passed: relP < 1e-6,
    });
  }
  if (p.mode !== 'inelastic-stick') {
    const scale = Math.max(1, Math.abs(initial.initialEnergy));
    const relE = Math.abs(s.totalEnergy - initial.initialEnergy) / scale;
    reports.push({
      name: '弹性阶段总机械能守恒相对误差',
      unit: '',
      measuredError: relE,
      tolerance: 1e-4,
      passed: relE < 1e-4,
    });
  }
  return reports;
}
