import { degToRad } from '@physforge/physics-core';
import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export interface PlaneMirrorParams extends Record<string, number | boolean | string> {
  objectX: number;
  objectY: number;
  mirrorAngleDeg: number;
  mirrorHalfLength: number;
  eyeX: number;
  eyeY: number;
}

export interface PlaneMirrorState {
  t: number;
  objectX: number;
  objectY: number;
  imageX: number;
  imageY: number;
  footX: number;
  footY: number;
  objectDistM: number;
  imageDistM: number;
  objectImageDistM: number;
  reflectionX: number;
  reflectionY: number;
  hasReflectionHit: boolean;
  /** True when P and E lie on the same side of the mirror plane and hit falls within finite mirror */
  imageVisibleFromEye: boolean;
  /** Symmetry residual |(P' - P)·t_hat| */
  perpResidualM: number;
  incidenceDeg: number;
  reflectionDeg: number;
}

function solvePlaneMirror(t: number, p: PlaneMirrorParams): PlaneMirrorState {
  const alpha = degToRad(Number.isFinite(p.mirrorAngleDeg) ? p.mirrorAngleDeg : 0);
  // Mirror normal n points toward +x when alpha = 0; mirror surface runs along tangent t = (-sin, cos)
  const nx = Math.cos(alpha);
  const ny = Math.sin(alpha);
  const tx = -Math.sin(alpha);
  const ty = Math.cos(alpha);
  const halfLen = Math.max(0.05, Number.isFinite(p.mirrorHalfLength) ? p.mirrorHalfLength : 0.4);

  const px = Number.isFinite(p.objectX) ? p.objectX : -0.3;
  const py = Number.isFinite(p.objectY) ? p.objectY : 0;
  const ex = Number.isFinite(p.eyeX) ? p.eyeX : -0.45;
  const ey = Number.isFinite(p.eyeY) ? p.eyeY : 0.32;

  const signedObj = px * nx + py * ny;
  const footX = px - signedObj * nx;
  const footY = py - signedObj * ny;
  const imageX = px - 2 * signedObj * nx;
  const imageY = py - 2 * signedObj * ny;
  const signedImg = imageX * nx + imageY * ny;

  const objectDistM = Math.abs(signedObj);
  const imageDistM = Math.abs(signedImg);
  const objectImageDistM = Math.hypot(imageX - px, imageY - py);
  const perpResidualM = Math.abs((imageX - px) * tx + (imageY - py) * ty);

  // Intersect ray E -> P' with mirror plane (r·n = 0)
  const dirX = imageX - ex;
  const dirY = imageY - ey;
  const denom = dirX * nx + dirY * ny;
  const signedEye = ex * nx + ey * ny;
  const sameSide = signedEye * signedObj > 1e-9;

  let reflectionX = footX;
  let reflectionY = footY;
  let hasReflectionHit = false;
  let imageVisibleFromEye = false;
  let incidenceDeg = 0;
  let reflectionDeg = 0;

  if (Math.abs(denom) > 1e-9) {
    const s = -signedEye / denom;
    if (s > 0 && s < 1) {
      reflectionX = ex + s * dirX;
      reflectionY = ey + s * dirY;
      hasReflectionHit = true;
      const hitAlongMirror = reflectionX * tx + reflectionY * ty;
      imageVisibleFromEye = sameSide && Math.abs(hitAlongMirror) <= halfLen + 1e-9;

      const incX = px - reflectionX;
      const incY = py - reflectionY;
      const refX = ex - reflectionX;
      const refY = ey - reflectionY;
      const incLen = Math.hypot(incX, incY);
      const refLen = Math.hypot(refX, refY);
      if (incLen > 1e-9 && refLen > 1e-9) {
        const cosI = Math.min(1, Math.abs(incX * nx + incY * ny) / incLen);
        const cosR = Math.min(1, Math.abs(refX * nx + refY * ny) / refLen);
        incidenceDeg = (Math.acos(cosI) * 180) / Math.PI;
        reflectionDeg = (Math.acos(cosR) * 180) / Math.PI;
      }
    }
  }

  return {
    t,
    objectX: px,
    objectY: py,
    imageX,
    imageY,
    footX,
    footY,
    objectDistM,
    imageDistM,
    objectImageDistM,
    reflectionX,
    reflectionY,
    hasReflectionHit,
    imageVisibleFromEye,
    perpResidualM,
    incidenceDeg,
    reflectionDeg,
  };
}

export const planeMirrorEngine: SimulationEngine<PlaneMirrorParams, PlaneMirrorState> = {
  createInitialState: (p) => solvePlaneMirror(0, p),
  step: (s, p, dt): StepResult<PlaneMirrorState> => {
    if (!Number.isFinite(dt) || dt < 0) throw new RangeError(`Invalid dt: ${dt}`);
    if (dt === 0) return { nextState: s, events: [] };
    return { nextState: solvePlaneMirror(s.t + dt, p), events: [], advancedTime: dt };
  },
  computeObservables: (s) => ({
    objectDistM: s.objectDistM,
    imageDistM: s.imageDistM,
    objectImageDistM: s.objectImageDistM,
    incidenceDeg: s.incidenceDeg,
    reflectionDeg: s.reflectionDeg,
    imageVisibleFromEye: s.imageVisibleFromEye ? 1 : 0,
    perpResidualM: s.perpResidualM,
  }),
  checkInvariants: (s): InvariantReport[] => {
    const distErr = Math.abs(s.objectDistM - s.imageDistM);
    const angleErr = s.hasReflectionHit ? Math.abs(s.incidenceDeg - s.reflectionDeg) : 0;
    return [
      {
        name: '物距与像距对称残差 |d物 - d像|',
        unit: 'm',
        measuredError: distErr,
        tolerance: 1e-9,
        passed: distErr < 1e-9,
      },
      {
        name: '反射角等于入射角残差',
        unit: '°',
        measuredError: angleErr,
        tolerance: 1e-6,
        passed: angleErr < 1e-6,
      },
    ];
  },
};
