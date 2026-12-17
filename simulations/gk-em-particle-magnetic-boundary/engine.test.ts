import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { particleMagneticBoundaryEngine, type ParticleMagneticBoundaryParams } from './engine.js';
import { particleMagneticBoundaryPlugin } from './plugin.js';

function makeParams(patch: Partial<ParticleMagneticBoundaryParams>): ParticleMagneticBoundaryParams {
  return resolvePluginParams(particleMagneticBoundaryPlugin.paramSchema, patch) as ParticleMagneticBoundaryParams;
}

describe('gk-em-particle-magnetic-boundary physics engine', () => {
  it('computes exact Lorentz radius R = mv/(qB) and returns from left boundary below critical speed', () => {
    // theta = 30 deg -> sin(theta) = 0.5, d = 1.5 -> R_crit = 1.0 (major arc deflection = 180 + 2*30 = 240 deg)
    const pSub = makeParams({ mode: 'scaling-circle', bFieldT: 1, qOverM1e6: 1, speed1e6: 0.9, entryAngleDeg: 30, boundarySizeM: 1.5 });
    const sSub = particleMagneticBoundaryEngine.createInitialState(pSub);
    expect(sSub.orbitRadiusM).toBeCloseTo(0.9, 6);
    expect(sSub.crossedRight).toBe(0);
    expect(sSub.deflectionDeg).toBeCloseTo(240, 4);
  });

  it('pierces right boundary when radius exceeds d/(1 + sin theta)', () => {
    const pSuper = makeParams({ mode: 'scaling-circle', bFieldT: 1, qOverM1e6: 1, speed1e6: 1.6, entryAngleDeg: 30, boundarySizeM: 1.5 });
    const sSuper = particleMagneticBoundaryEngine.createInitialState(pSuper);
    expect(sSuper.crossedRight).toBe(1);
    expect(sSuper.deflectionDeg).toBeLessThan(120);
  });

  it('exits strictly horizontally (0 deg) in magnetic-focusing mode for any entry angle when R === R_B', () => {
    for (const deg of [-20, 0, 35]) {
      const p = makeParams({ mode: 'magnetic-focusing', bFieldT: 1, qOverM1e6: 1, speed1e6: 1.1, entryAngleDeg: deg, boundarySizeM: 1.1 });
      const s = particleMagneticBoundaryEngine.createInitialState(p);
      expect(s.crossedRight).toBe(1);
      expect(s.orbitRadiusM).toBeCloseTo(1.1, 6);
      expect(s.exitVelAngleDeg).toBeCloseTo(0, 4);
    }
  });

  it('passes radius and flight-time invariants across all 3 dynamic-circle modes', () => {
    for (const mode of ['scaling-circle', 'rotating-circle', 'magnetic-focusing'] as const) {
      const p = makeParams({ mode, bFieldT: 1.2, qOverM1e6: 1.0, speed1e6: 1.0, entryAngleDeg: 25, boundarySizeM: 1.2 });
      const s = particleMagneticBoundaryEngine.step(particleMagneticBoundaryEngine.createInitialState(p), p, 0.5).nextState;
      expect(particleMagneticBoundaryEngine.checkInvariants!(s, s, p).every((i) => i.passed)).toBe(true);
    }
  });
});
