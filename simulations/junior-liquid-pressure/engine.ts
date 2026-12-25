import { CLASSROOM_GRAVITY as g, evaluateHydrostaticPressure } from '@physforge/physics-core';
import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type VesselShape = 'cylinder' | 'flared' | 'narrow' | 'communicating';

export interface LiquidPressureParams extends Record<string, number | boolean | string> {
  vesselShape: VesselShape;
  liquidDensityKgM3: number;
  depthM: number;
}

export interface LiquidPressureState {
  t: number;
  depthM: number;
  gaugePressurePa: number;
  manometerDiffCm: number;
  compareDepthGaugePa: number;
}

function solve(t: number, p: LiquidPressureParams): LiquidPressureState {
  const rho = Math.max(0, Number.isFinite(p.liquidDensityKgM3) ? p.liquidDensityKgM3 : 1000);
  const depth = Math.max(0, Math.min(0.6, Number.isFinite(p.depthM) ? p.depthM : 0.2));
  const res = evaluateHydrostaticPressure({ liquidDensityKgM3: rho, depthM: depth, gravityG: g });
  // U-tube manometer filled with water (rho_u = 1000 kg/m^3)
  const manometerDiffCm = (res.gaugePressurePa / (1000 * g)) * 100;
  return {
    t,
    depthM: depth,
    gaugePressurePa: res.gaugePressurePa,
    manometerDiffCm,
    compareDepthGaugePa: res.gaugePressurePa,
  };
}

export const liquidPressureEngine: SimulationEngine<LiquidPressureParams, LiquidPressureState> = {
  createInitialState: (p) => solve(0, p),
  step: (s, p, dt): StepResult<LiquidPressureState> => {
    if (!Number.isFinite(dt) || dt < 0) throw new RangeError(`Invalid dt: ${dt}`);
    if (dt === 0) return { nextState: s, events: [] };
    return { nextState: solve(s.t + dt, p), events: [], advancedTime: dt };
  },
  computeObservables: (s) => ({
    gaugePressurePa: s.gaugePressurePa,
    manometerDiffCm: s.manometerDiffCm,
    depthM: s.depthM,
    compareDepthGaugePa: s.compareDepthGaugePa,
  }),
  checkInvariants: (s, _i, p): InvariantReport[] => {
    const rho = Math.max(0, Number.isFinite(p.liquidDensityKgM3) ? p.liquidDensityKgM3 : 1000);
    const depth = Math.max(0, Math.min(0.6, Number.isFinite(p.depthM) ? p.depthM : 0.2));
    const err = Math.abs(s.gaugePressurePa - rho * g * depth);
    return [{ name: '静水表压公式残差 |p - ρgh|', unit: 'Pa', measuredError: err, tolerance: 1e-6, passed: err < 1e-6 }];
  },
};
