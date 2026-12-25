import {
  degToRad,
  kineticEnergy3D,
  len2,
  radToDeg,
  signedDistanceCircle2D,
  signedDistanceHalfSpace2D,
  signedDistanceRect2D,
  solveBoundaryParameter,
  vec2,
  vec3,
  ZERO_VEC3,
  type ChargedParticleState,
  type EmFieldEvaluator,
  type Vec2,
  type Vec3
} from '@physforge/physics-core';
import type { InvariantReport, PhysicsEvent, StepResult } from '@physforge/sim-sdk';
import { advanceUniformField, firstBoundaryCrossing } from './fieldFlight.js';

export type FieldGeometryMode = 'half-space' | 'circular' | 'rectangular' | 'crossed-eb';
export type DynamicCircleFamily = 'single' | 'scaling' | 'rotating' | 'translating' | 'focusing';

export type BoundedMagneticParams = {
  mode: FieldGeometryMode;
  family: DynamicCircleFamily;
  mass: number;
  charge: number;
  magneticFieldZ: number;
  electricFieldY: number;
  initialSpeed: number;
  launchAngleDeg: number;
  fieldScale: number;
  beamCount: number;
};

export interface ParticleTrack {
  readonly id: number;
  readonly color: string;
  readonly state: ChargedParticleState;
  readonly initialSpeed: number;
  readonly initialAngleRad: number;
  readonly inField: boolean;
  readonly hasEntered: boolean;
  readonly hasExited: boolean;
  readonly entryPoint?: Vec2;
  readonly exitPoint?: Vec2;
  readonly entryTime?: number;
  readonly exitTime?: number;
  readonly trail: readonly Vec2[];
}

export interface BoundedMagneticState {
  readonly t: number;
  readonly particles: readonly ParticleTrack[];
  readonly events: readonly PhysicsEvent[];
}

const BEAM_COLORS = [
  '#38bdf8',
  '#f472b6',
  '#4ade80',
  '#fbbf24',
  '#a78bfa',
  '#fb7185',
  '#2dd4bf'
] as const;

const MAX_TRAIL_POINTS = 900;

/**
 * 计算给定区域模式下的磁场有向距离（场内 <= 0，场外 > 0）
 */
export function fieldSignedDistance(
  pos: Vec3,
  mode: FieldGeometryMode,
  fieldScale: number
): number {
  const p2 = vec2(pos.x, pos.y);
  switch (mode) {
    case 'half-space':
      // x >= 0 为磁场区域，x < 0 为无场区域；外法向朝 -x
      return signedDistanceHalfSpace2D(p2, vec2(0, 0), vec2(-1, 0));
    case 'circular':
      return signedDistanceCircle2D(p2, vec2(0, 0), Math.max(fieldScale, 0.05));
    case 'rectangular': {
      const w = Math.max(fieldScale, 0.1);
      const h = Math.max(fieldScale * 1.6, 0.2);
      return signedDistanceRect2D(p2, 0, w, -0.5 * h, 0.5 * h);
    }
    case 'crossed-eb':
      return -1;
  }
}

export function createFieldEvaluator(params: BoundedMagneticParams): EmFieldEvaluator {
  const B = vec3(0, 0, params.magneticFieldZ);
  const E = params.mode === 'crossed-eb' ? vec3(0, params.electricFieldY, 0) : ZERO_VEC3;

  return (position: Vec3): { E: Vec3; B: Vec3 } => {
    if (params.mode === 'crossed-eb') {
      return { E, B };
    }
    const inside = fieldSignedDistance(position, params.mode, params.fieldScale) <= 0;
    return inside ? { E: ZERO_VEC3, B } : { E: ZERO_VEC3, B: ZERO_VEC3 };
  };
}

/**
 * 根据教学模式生成主粒子与动态圆簇初始状态
 */
export function createInitialState(params: BoundedMagneticParams): BoundedMagneticState {
  const count = params.family === 'single' ? 1 : Math.max(1, Math.min(9, Math.round(params.beamCount)));
  const R = Math.max(params.fieldScale, 0.1);
  const baseAngleRad = degToRad(params.launchAngleDeg);
  const particles: ParticleTrack[] = [];

  for (let i = 0; i < count; i++) {
    const offsetIndex = count === 1 ? 0 : i - 0.5 * (count - 1);
    let pos = vec3(-0.35 * R, 0, 0);
    let speed = params.initialSpeed;
    let angle = baseAngleRad;

    if (params.mode === 'crossed-eb') {
      pos = vec3(0, 0, 0);
      if (params.family === 'scaling') {
        speed = Math.max(0, params.initialSpeed * (1 + 0.2 * offsetIndex));
      }
    } else if (params.mode === 'circular') {
      if (params.family === 'focusing') {
        // 从圆形左边界水平向右入射，y0 均匀分布，展示 R_c = R_field 时的磁聚焦
        const y0 = (offsetIndex / Math.max(1, Math.ceil(count / 2))) * 0.72 * R;
        const xBoundary = -Math.sqrt(Math.max(0, R * R - y0 * y0));
        // 微微置于边界外侧，实际入射由边界事件捕获
        pos = vec3(xBoundary - 0.04 * R, y0, 0);
        angle = 0;
      } else if (params.family === 'scaling') {
        pos = vec3(-R - 0.12 * R, 0, 0);
        speed = Math.max(0.2, params.initialSpeed * (1 + 0.22 * offsetIndex));
      } else if (params.family === 'rotating') {
        pos = vec3(-R - 0.06 * R, 0, 0);
        angle = baseAngleRad + degToRad(offsetIndex * 18);
      } else if (params.family === 'translating') {
        const y0 = offsetIndex * 0.26 * R;
        const xB = -Math.sqrt(Math.max(0, R * R - y0 * y0));
        pos = vec3(xB - 0.08 * R, y0, 0);
      } else {
        pos = vec3(-R - 0.12 * R, 0, 0);
      }
    } else {
      // half-space 或 rectangular
      if (params.family === 'scaling') {
        pos = vec3(-0.12 * R, 0, 0);
        speed = Math.max(0.2, params.initialSpeed * (1 + 0.22 * offsetIndex));
      } else if (params.family === 'rotating') {
        pos = vec3(-0.04 * R, 0, 0);
        angle = baseAngleRad + degToRad(offsetIndex * 20);
      } else if (params.family === 'translating' || params.family === 'focusing') {
        pos = vec3(-0.12 * R, offsetIndex * 0.25 * R, 0);
      } else {
        pos = vec3(-0.15 * R, 0, 0);
      }
    }

    const vx = speed * Math.cos(angle);
    const vy = speed * Math.sin(angle);
    const inField = fieldSignedDistance(pos, params.mode, params.fieldScale) <= 0;

    particles.push({
      id: i,
      color: BEAM_COLORS[i % BEAM_COLORS.length]!,
      state: {
        position: pos,
        velocity: vec3(vx, vy, 0),
        t: 0
      },
      initialSpeed: speed,
      initialAngleRad: angle,
      inField,
      hasEntered: inField,
      hasExited: false,
      entryPoint: inField ? vec2(pos.x, pos.y) : undefined,
      entryTime: inField ? 0 : undefined,
      trail: [vec2(pos.x, pos.y)]
    });
  }

  return {
    t: 0,
    particles,
    events: []
  };
}

function appendTrail(trail: readonly Vec2[], pt: Vec2): Vec2[] {
  const last = trail[trail.length - 1];
  if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 1e-4) {
    return [...trail];
  }
  if (trail.length >= MAX_TRAIL_POINTS) {
    return [...trail.slice(trail.length - MAX_TRAIL_POINTS + 1), pt];
  }
  return [...trail, pt];
}

/** Record real points of each continuous flight, not a chord across a long arc.
 * The tail is bounded; for an unusually long external step retain the latest
 * samples, never join them to a nonadjacent historical point. */
function appendFlightTrail(trail:readonly Vec2[],start:ChargedParticleState,dt:number,omega:number,a:number):Vec2[]{
  if(dt<=0)return [...trail];
  const pieces=Math.max(1,Math.ceil(Math.abs(omega)*dt/(Math.PI/12)));
  const count=Math.min(pieces,MAX_TRAIL_POINTS-1);
  let result=[...trail];
  if(count<pieces){
    const first=advanceUniformField(start,dt*(1-count/pieces),omega,a);
    result=[vec2(first.position.x,first.position.y)];
  }
  for(let i=1;i<=count;i++){
    const next=advanceUniformField(start,dt*(1-(count-i)/pieces),omega,a);
    result=appendTrail(result,vec2(next.position.x,next.position.y));
  }
  return result;
}

/** Exact constant-field subflows with independently bracketed, bisected boundary events. */
export function stepBoundedMagnetic(
  state: BoundedMagneticState,
  params: BoundedMagneticParams,
  dt: number
): StepResult<BoundedMagneticState> {
  if (!Number.isFinite(dt) || dt < 0) {
    throw new Error(`Time step dt must be non-negative finite, got ${dt}.`);
  }
  if (dt === 0) {
    return { nextState: state, events: [] };
  }

  const mass = Math.max(params.mass, 1e-12);
  const omega=params.charge*params.magneticFieldZ/mass;
  const a=params.charge*params.electricFieldY/mass;
  const distance=(s:ChargedParticleState)=>fieldSignedDistance(s.position,params.mode,params.fieldScale);

  const stepEvents: PhysicsEvent[] = [];
  const nextParticles: ParticleTrack[] = [];

  for (const track of state.particles) {
    let cur = track.state;
    let inField = track.inField;
    let hasEntered = track.hasEntered;
    let hasExited = track.hasExited;
    let entryPoint = track.entryPoint;
    let exitPoint = track.exitPoint;
    let entryTime = track.entryTime;
    let exitTime = track.exitTime;
    let trail = [...track.trail];

    if (params.mode === 'crossed-eb') {
      trail=appendFlightTrail(trail,cur,dt,omega,a);
      cur=advanceUniformField(cur,dt,omega,a);
    } else {
      let remaining=dt,transitions=0;
      while(remaining>0){
        // A convex static field admits at most entry + exit for a free ray
        // followed by a magnetic arc. Never discard residual time on a guard.
        if(transitions>=8)throw new Error('Too many B1 boundary transitions in one step');
        const activeOmega=inField?omega:0;
        const advanceSeg=(s:ChargedParticleState,h:number)=>advanceUniformField(s,h,activeOmega,0);
        const eventRes=firstBoundaryCrossing(cur,params,remaining,inField,activeOmega,distance,advanceSeg);
        if(!eventRes){
          trail=appendFlightTrail(trail,cur,remaining,activeOmega,0);
          cur=advanceSeg(cur,remaining);
          remaining=0;
        }else{
          transitions++;
          trail=appendFlightTrail(trail,cur,eventRes.timeOffset,activeOmega,0);
          const hitPos=vec2(eventRes.state.position.x,eventRes.state.position.y);
          trail=appendTrail(trail,hitPos);

          if (!inField) {
            inField = true;
            hasEntered = true;
            entryPoint = hitPos;
            entryTime = eventRes.time;
            if (track.id === 0) {
              stepEvents.push({
                id: `entry-${eventRes.time.toFixed(6)}`,
                time: eventRes.time,
                label: '进入磁场边界',
                position: { x: hitPos.x, y: hitPos.y },
                metrics: { speed: len2(vec2(eventRes.state.velocity.x, eventRes.state.velocity.y)) }
              });
            }
          } else {
            inField = false;
            hasExited = true;
            exitPoint = hitPos;
            exitTime = eventRes.time;
            if (track.id === 0) {
              const deflectionRad = Math.atan2(
                eventRes.state.velocity.y,
                eventRes.state.velocity.x
              ) - track.initialAngleRad;
              stepEvents.push({
                id: `exit-${eventRes.time.toFixed(6)}`,
                time: eventRes.time,
                label: '穿出磁场边界',
                position: { x: hitPos.x, y: hitPos.y },
                metrics: {
                  deflectionDeg: radToDeg(deflectionRad),
                  durationInField: entryTime !== undefined ? eventRes.time - entryTime : eventRes.time
                }
              });
            }
          }

          cur = eventRes.state;
          remaining=Math.max(0,remaining-eventRes.timeOffset);
        }
      }
    }

    nextParticles.push({
      ...track,
      state: {...cur,t:state.t+dt},
      inField,
      hasEntered,
      hasExited,
      entryPoint,
      exitPoint,
      entryTime,
      exitTime,
      trail
    });
  }

  return {
    nextState: {
      t: state.t + dt,
      particles: nextParticles,
      events: [...state.events, ...stepEvents]
    },
    events: stepEvents
  };
}

/**
 * 计算主粒子瞬时观测量及配速法分量
 */
export function computeObservables(
  state: BoundedMagneticState,
  params: BoundedMagneticParams
): Record<string, number> {
  const primary = state.particles[0];
  if (!primary) {
    return { x: 0, y: 0, vx: 0, vy: 0, speed: 0, kineticEnergy: 0, larmorRadius: 0 };
  }

  const { position, velocity } = primary.state;
  const speed = Math.hypot(velocity.x, velocity.y);
  const ke = kineticEnergy3D(Math.max(params.mass, 1e-12), velocity);
  const qB = Math.abs(params.charge * params.magneticFieldZ);
  let vDriftX=0;
  if(params.mode==='crossed-eb'&&qB>0)vDriftX=params.electricFieldY/params.magneticFieldZ;
  const vRotMag=Math.hypot(velocity.x-vDriftX,velocity.y);
  // For crossed fields the radius belongs to the translating drift frame.
  // In a bounded pure-B model this is the radius IF the particle is in B.
  const larmorRadius=qB>0?params.mass*vRotMag/qB:0;

  return {
    x: position.x,
    y: position.y,
    vx: velocity.x,
    vy: velocity.y,
    speed,
    kineticEnergy: ke,
    larmorRadius,
    vDriftX,
    vRotMag
  };
}

/**
 * 解析计算动态圆（圆心与回旋半径）供渲染辅助层使用
 */
export function computeLarmorCircleForTrack(
  track: ParticleTrack,
  params: BoundedMagneticParams
): { center: Vec2; radius: number } | null {
  const qB = params.charge * params.magneticFieldZ;
  if (qB === 0) return null;
  const vx = track.state.velocity.x;
  const vy = track.state.velocity.y;
  const speed = Math.hypot(vx, vy);
  if (speed === 0) return null;

  // a_Lorentz = (q/m)(vx, vy, 0) × (0, 0, Bz) = (qBz/m)(vy, -vx, 0)
  // 向心方向单位矢量 = sgn(qBz) * (vy, -vx) / speed
  const radius = (params.mass * speed) / Math.abs(qB);
  const sgn = qB > 0 ? 1 : -1;
  const cx = track.state.position.x + sgn * radius * (vy / speed);
  const cy = track.state.position.y - sgn * radius * (vx / speed);
  return { center: vec2(cx, cy), radius };
}

/**
 * 守恒律校验
 */
export function checkInvariants(
  state: BoundedMagneticState,
  initial: BoundedMagneticState,
  params: BoundedMagneticParams
): InvariantReport[] {
  const p0 = initial.particles[0];
  const p1 = state.particles[0];
  if (!p0 || !p1) return [];

  if (params.mode !== 'crossed-eb') {
    const ke0 = kineticEnergy3D(Math.max(params.mass, 1e-12), p0.state.velocity);
    const ke1 = kineticEnergy3D(Math.max(params.mass, 1e-12), p1.state.velocity);
    const relErr = Math.abs(ke1 - ke0) / Math.max(ke0, 1e-12);
    return [
      {
        name: '纯磁场动能守恒 (ΔEk / Ek0)',
        measuredError: relErr,
        tolerance: 1e-6,
        passed: relErr < 1e-6
      }
    ];
  }

  // In uniform crossed fields the electric work is exactly q E_y Δy.
  // Normalize by the characteristic energy scale (J) so cycloid cusps where
  // K1 ≈ 0 and W ≈ 0 do not amplify O(N·ε·K_char) round-off into false failures,
  // while keeping the strict 1e-8 relative tolerance on every step without skipping.
  const mass=Math.max(params.mass,1e-12);
  const work=params.charge*params.electricFieldY*(p1.state.position.y-p0.state.position.y);
  const k0=kineticEnergy3D(mass,p0.state.velocity);
  const k1=kineticEnergy3D(mass,p1.state.velocity);
  let kChar=0;
  if(params.charge*params.magneticFieldZ!==0){
    const vd=params.electricFieldY/params.magneticFieldZ;
    const vRot0=Math.hypot(p0.state.velocity.x-vd,p0.state.velocity.y);
    const vMax=Math.abs(vd)+vRot0;
    kChar=0.5*mass*vMax*vMax;
  }
  const eScale=Math.max(Math.abs(k0),Math.abs(k1),Math.abs(work),kChar,1e-12);
  const err=Math.abs(k1-k0-work)/eScale;
  return [{name:'匀强电场功与动能变化一致',measuredError:err,tolerance:1e-8,passed:err<1e-8}];
}

/**
 * 逆问题求解器（基于 Brent 求根）：计算垂直射入半空间/圆形磁场达到指定临界回旋半径所需的初速率
 */
export function solveCriticalSpeedForRadius(
  params: BoundedMagneticParams,
  targetRadius: number,
  speedBounds: readonly [number, number] = [0.05, 20]
): number | null {
  const qB = Math.abs(params.charge * params.magneticFieldZ);
  if (qB < 1e-12) return null;
  const mass = Math.max(params.mass, 1e-12);
  const roots = solveBoundaryParameter(
    (v) => (mass * v) / qB - targetRadius,
    speedBounds,
    { tolerance: 1e-10, gridSamples: 24 }
  );
  return roots[0]?.root ?? null;
}
