import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { oerstedFluxEngine, type OerstedFluxParams } from './engine.js';
import { oerstedFluxPlugin } from './plugin.js';

function makeParams(patch: Partial<OerstedFluxParams>): OerstedFluxParams {
  return resolvePluginParams(oerstedFluxPlugin.paramSchema, patch) as OerstedFluxParams;
}

describe('tb-b3-oersted-flux physics engine', () => {
  it('computes exact straight-wire magnetic field and reverses deflection on negative current', () => {
    const pos = oerstedFluxEngine.createInitialState(makeParams({ mode: 'oersted', currentA: 6, wireDistCm: 4 }));
    const neg = oerstedFluxEngine.createInitialState(makeParams({ mode: 'oersted', currentA: -6, wireDistCm: 4 }));
    // B_I = 2e-7 * 6 / 0.04 = 30 μT -> tanθ = 1 -> θ = 45°
    expect(pos.wireFieldMicroT).toBeCloseTo(30, 4);
    expect(pos.needleAngleDeg).toBeCloseTo(45, 4);
    expect(neg.needleAngleDeg).toBeCloseTo(-45, 4);
  });

  it('gives zero magnetic flux when coil plane is parallel to B (alpha = 90 deg)', () => {
    const s = oerstedFluxEngine.createInitialState(
      makeParams({ mode: 'flux', bFieldT: 0.8, coilAreaM2: 0.25, coilAngleDeg: 90, omegaRadS: 0 })
    );
    expect(s.fluxWb).toBeCloseTo(0, 6);
  });

  it('yields |ΔΦ| = 2BS when coil flips by 180 degrees from initial normal alignment', () => {
    const p = makeParams({ mode: 'flux', bFieldT: 0.8, coilAreaM2: 0.25, coilAngleDeg: 0, omegaRadS: Math.PI });
    const init = oerstedFluxEngine.createInitialState(p);
    const flipped = oerstedFluxEngine.step(init, p, 1.0).nextState;
    expect(init.fluxWb).toBeCloseTo(0.2, 6);
    expect(flipped.fluxWb).toBeCloseTo(-0.2, 6);
    expect(flipped.deltaFluxWb).toBeCloseTo(-0.4, 6);
  });

  it('passes physical invariants across both modes', () => {
    for (const mode of ['oersted', 'flux'] as const) {
      const p = makeParams({ mode, currentA: 5, wireDistCm: 5, bFieldT: 0.6, coilAreaM2: 0.2, coilAngleDeg: 30, omegaRadS: 1 });
      const s = oerstedFluxEngine.step(oerstedFluxEngine.createInitialState(p), p, 0.4).nextState;
      const invs = oerstedFluxEngine.checkInvariants!(s, s, p);
      expect(invs.every((x) => x.passed)).toBe(true);
    }
  });
});
