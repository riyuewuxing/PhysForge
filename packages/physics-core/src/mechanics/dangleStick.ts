/**
 * Competition experiment C01: Spring-dangled uniform rigid stick.
 * World coordinates: x right, y up.
 * Anchor b is fixed; stick COM r=(x,y), angle theta from +x axis.
 * Connection point a = r + (L/2)(cos theta, sin theta).
 * Homogeneous rod inertia I = m * L^2 / 12.
 */

export interface DangleStickParams {
  readonly massKg: number;
  readonly lengthM: number;
  readonly stiffnessK: number;
  readonly restLengthM: number;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly gravityG: number;
  /** Optional inertia multiplier relative to uniform rod mL^2/12 (default 1.0). */
  readonly inertiaFactor?: number;
}

export interface DangleStickState {
  readonly t: number;
  readonly x: number;
  readonly y: number;
  readonly theta: number;
  readonly vx: number;
  readonly vy: number;
  readonly omega: number;
  readonly singular: boolean;
}

export interface DangleStickEnergy {
  readonly transKe: number;
  readonly rotKe: number;
  readonly gravPe: number;
  readonly springPe: number;
  readonly total: number;
}

const MIN_SPRING_LEN = 1e-9;

export function getStickInertia(p: DangleStickParams): number {
  const factor = p.inertiaFactor !== undefined && Number.isFinite(p.inertiaFactor) && p.inertiaFactor > 0 ? p.inertiaFactor : 1;
  return ((p.massKg * p.lengthM * p.lengthM) / 12) * factor;
}

export function getAttachmentPoint(s: DangleStickState, p: DangleStickParams): { x: number; y: number } {
  const half = p.lengthM * 0.5;
  return {
    x: s.x + half * Math.cos(s.theta),
    y: s.y + half * Math.sin(s.theta),
  };
}

export function computeDangleStickEnergy(s: DangleStickState, p: DangleStickParams): DangleStickEnergy {
  const I = getStickInertia(p);
  const a = getAttachmentPoint(s, p);
  const dist = Math.hypot(p.anchorX - a.x, p.anchorY - a.y);
  const ext = dist - p.restLengthM;
  const transKe = 0.5 * p.massKg * (s.vx * s.vx + s.vy * s.vy);
  const rotKe = 0.5 * I * s.omega * s.omega;
  const gravPe = p.massKg * p.gravityG * s.y;
  const springPe = 0.5 * p.stiffnessK * ext * ext;
  return { transKe, rotKe, gravPe, springPe, total: transKe + rotKe + gravPe + springPe };
}

function deriv(s: DangleStickState, p: DangleStickParams) {
  const half = p.lengthM * 0.5;
  const rx = half * Math.cos(s.theta);
  const ry = half * Math.sin(s.theta);
  const ax = s.x + rx;
  const ay = s.y + ry;
  const dx = p.anchorX - ax;
  const dy = p.anchorY - ay;
  const dist = Math.hypot(dx, dy);
  if (dist < MIN_SPRING_LEN) {
    return {
      dx: s.vx,
      dy: s.vy,
      dtheta: s.omega,
      dvx: 0,
      dvy: -p.gravityG,
      domega: 0,
      singular: true,
    };
  }
  const fMag = p.stiffnessK * (dist - p.restLengthM);
  const fx = (fMag * dx) / dist;
  const fy = (fMag * dy) / dist;
  const torque = rx * fy - ry * fx;
  const I = getStickInertia(p);
  return {
    dx: s.vx,
    dy: s.vy,
    dtheta: s.omega,
    dvx: fx / p.massKg,
    dvy: fy / p.massKg - p.gravityG,
    domega: torque / I,
    singular: false,
  };
}

export function stepDangleStick(s: DangleStickState, p: DangleStickParams, dt: number): DangleStickState {
  if (!Number.isFinite(dt) || dt < 0) throw new RangeError(`Invalid dt: ${dt}`);
  if (dt === 0 || s.singular) return s;

  const sub = Math.max(1, Math.ceil(dt / (1 / 480)));
  const h = dt / sub;
  let cur: DangleStickState = s;

  for (let i = 0; i < sub; i++) {
    const k1 = deriv(cur, p);
    if (k1.singular) return { ...cur, singular: true };

    const s2: DangleStickState = {
      ...cur,
      x: cur.x + 0.5 * h * k1.dx,
      y: cur.y + 0.5 * h * k1.dy,
      theta: cur.theta + 0.5 * h * k1.dtheta,
      vx: cur.vx + 0.5 * h * k1.dvx,
      vy: cur.vy + 0.5 * h * k1.dvy,
      omega: cur.omega + 0.5 * h * k1.domega,
    };
    const k2 = deriv(s2, p);
    if (k2.singular) return { ...cur, singular: true };

    const s3: DangleStickState = {
      ...cur,
      x: cur.x + 0.5 * h * k2.dx,
      y: cur.y + 0.5 * h * k2.dy,
      theta: cur.theta + 0.5 * h * k2.dtheta,
      vx: cur.vx + 0.5 * h * k2.dvx,
      vy: cur.vy + 0.5 * h * k2.dvy,
      omega: cur.omega + 0.5 * h * k2.domega,
    };
    const k3 = deriv(s3, p);
    if (k3.singular) return { ...cur, singular: true };

    const s4: DangleStickState = {
      ...cur,
      x: cur.x + h * k3.dx,
      y: cur.y + h * k3.dy,
      theta: cur.theta + h * k3.dtheta,
      vx: cur.vx + h * k3.dvx,
      vy: cur.vy + h * k3.dvy,
      omega: cur.omega + h * k3.domega,
    };
    const k4 = deriv(s4, p);
    if (k4.singular) return { ...cur, singular: true };

    cur = {
      t: cur.t + h,
      x: cur.x + (h / 6) * (k1.dx + 2 * k2.dx + 2 * k3.dx + k4.dx),
      y: cur.y + (h / 6) * (k1.dy + 2 * k2.dy + 2 * k3.dy + k4.dy),
      theta: cur.theta + (h / 6) * (k1.dtheta + 2 * k2.dtheta + 2 * k3.dtheta + k4.dtheta),
      vx: cur.vx + (h / 6) * (k1.dvx + 2 * k2.dvx + 2 * k3.dvx + k4.dvx),
      vy: cur.vy + (h / 6) * (k1.dvy + 2 * k2.dvy + 2 * k3.dvy + k4.dvy),
      omega: cur.omega + (h / 6) * (k1.domega + 2 * k2.domega + 2 * k3.domega + k4.domega),
      singular: false,
    };
  }
  return cur;
}
