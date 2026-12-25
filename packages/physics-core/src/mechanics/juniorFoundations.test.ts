import { describe, expect, it } from 'vitest';
import {
  evaluateArchimedesBuoyancy,
  evaluateHydrostaticPressure,
  evaluateLeverBalance,
  evaluatePulleySystem,
} from './juniorFoundations.js';

describe('Junior foundations J01-J04 pure physics', () => {
  it('J01 lever balance: 2N*0.30m balances 3N*0.20m and along-rod force produces zero torque', () => {
    const bal = evaluateLeverBalance([
      { armX: -0.3, fy: -2 },
      { armX: 0.2, fy: -3 },
    ]);
    expect(bal.balanced).toBe(true);
    expect(bal.netTorqueNm).toBeCloseTo(0, 12);

    const radial = evaluateLeverBalance([{ armX: 0.4, fx: 5, fy: 0 }]);
    expect(radial.balanced).toBe(true);
    expect(radial.netTorqueNm).toBe(0);

    const tilted = evaluateLeverBalance([
      { armX: -0.3, fy: -2 },
      { armX: 0.25, fy: -3 },
    ]);
    expect(tilted.balanced).toBe(false);
    expect(tilted.tilt).toBe('cw');
  });

  it('J02 pulley system: 100N with 2 strands needs 50N and pulls 0.4m for 0.2m lift', () => {
    const ideal = evaluatePulleySystem({
      loadWeightN: 100,
      movablePulleyWeightN: 0,
      supportingStrands: 2,
      liftHeightM: 0.2,
    });
    expect(ideal.pullForceN).toBeCloseTo(50, 12);
    expect(ideal.ropePullDistanceM).toBeCloseTo(0.4, 12);
    expect(ideal.efficiency).toBeCloseTo(1, 12);

    const real = evaluatePulleySystem({
      loadWeightN: 100,
      movablePulleyWeightN: 20,
      supportingStrands: 2,
      liftHeightM: 0.2,
    });
    expect(real.pullForceN).toBeCloseTo(60, 12);
    expect(real.ropePullDistanceM).toBeCloseTo(0.4, 12);
    expect(real.efficiency).toBeCloseTo(100 / 120, 6);
  });

  it('J03 Archimedes buoyancy: 1000 kg/m³ and 100 cm³ gives 0.98 N independent of depth', () => {
    const res = evaluateArchimedesBuoyancy({
      liquidDensityKgM3: 1000,
      objectVolumeM3: 1e-4,
      objectDensityKgM3: 2500,
      submergedFraction: 1,
      gravityG: 9.8,
    });
    expect(res.buoyancyN).toBeCloseTo(0.98, 12);
    expect(res.state).toBe('sink');
    expect(res.scaleReadingN).toBeCloseTo(res.weightN - 0.98, 12);
  });

  it('J04 hydrostatic pressure: water depth 0.20 m gives gauge pressure 1960 Pa and 0 at surface', () => {
    expect(evaluateHydrostaticPressure({ liquidDensityKgM3: 1000, depthM: 0.2, gravityG: 9.8 }).gaugePressurePa).toBeCloseTo(1960, 12);
    expect(evaluateHydrostaticPressure({ liquidDensityKgM3: 1000, depthM: 0, gravityG: 9.8 }).gaugePressurePa).toBe(0);
  });
});
