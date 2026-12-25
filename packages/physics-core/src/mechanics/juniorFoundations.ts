/**
 * Pure headless physics evaluators for junior high experiments J01-J04.
 * Strictly deterministic and DOM-free.
 */

export interface LeverLoad {
  /** Signed arm x coordinate relative to fulcrum (m); +right, -left */
  readonly armX: number;
  /** Vertical downward force magnitude (N) or general vector (fx, fy) */
  readonly fx?: number;
  readonly fy: number;
}

export function evaluateLeverBalance(loads: readonly LeverLoad[]) {
  let netTorqueNm = 0;
  for (const load of loads) {
    // 2D cross product r x F = x * fy - 0 * fx; negative fy at +x gives CW (-) torque
    netTorqueNm += load.armX * load.fy;
  }
  const balanced = Math.abs(netTorqueNm) < 1e-6;
  const tilt = balanced ? 'balanced' : netTorqueNm > 0 ? 'ccw' : 'cw';
  return { netTorqueNm, balanced, tilt };
}

export function evaluatePulleySystem(params: {
  readonly loadWeightN: number;
  readonly movablePulleyWeightN: number;
  readonly supportingStrands: number;
  readonly liftHeightM: number;
}) {
  if (!Number.isInteger(params.supportingStrands) || params.supportingStrands < 1) {
    throw new RangeError('supportingStrands must be an integer >= 1');
  }
  if (params.loadWeightN < 0 || params.movablePulleyWeightN < 0 || params.liftHeightM < 0) {
    throw new RangeError('weights and liftHeightM must be non-negative');
  }
  const totalWeightN = params.loadWeightN + params.movablePulleyWeightN;
  const pullForceN = totalWeightN / params.supportingStrands;
  const ropePullDistanceM = params.liftHeightM * params.supportingStrands;
  const usefulWorkJ = params.loadWeightN * params.liftHeightM;
  const totalWorkJ = pullForceN * ropePullDistanceM;
  const efficiency = totalWorkJ > 0 ? usefulWorkJ / totalWorkJ : 1;
  return { pullForceN, ropePullDistanceM, usefulWorkJ, totalWorkJ, efficiency };
}

export function evaluateArchimedesBuoyancy(params: {
  readonly liquidDensityKgM3: number;
  readonly objectVolumeM3: number;
  readonly objectDensityKgM3: number;
  readonly submergedFraction: number;
  readonly gravityG?: number;
}) {
  const g = params.gravityG ?? 9.8;
  const frac = Math.max(0, Math.min(1, params.submergedFraction));
  const displacedVolumeM3 = params.objectVolumeM3 * frac;
  const buoyancyN = params.liquidDensityKgM3 * displacedVolumeM3 * g;
  const weightN = params.objectDensityKgM3 * params.objectVolumeM3 * g;
  const scaleReadingN = Math.max(0, weightN - buoyancyN);
  const floatFraction =
    params.liquidDensityKgM3 > 0
      ? Math.min(1, params.objectDensityKgM3 / params.liquidDensityKgM3)
      : 1;
  const state =
    params.objectDensityKgM3 < params.liquidDensityKgM3
      ? 'float'
      : params.objectDensityKgM3 > params.liquidDensityKgM3
        ? 'sink'
        : 'neutral';
  return { displacedVolumeM3, buoyancyN, weightN, scaleReadingN, floatFraction, state };
}

export function evaluateHydrostaticPressure(params: {
  readonly liquidDensityKgM3: number;
  readonly depthM: number;
  readonly gravityG?: number;
}) {
  if (params.liquidDensityKgM3 < 0 || params.depthM < 0) {
    throw new RangeError('liquidDensityKgM3 and depthM must be non-negative');
  }
  const g = params.gravityG ?? 9.8;
  return { gaugePressurePa: params.liquidDensityKgM3 * g * params.depthM };
}
