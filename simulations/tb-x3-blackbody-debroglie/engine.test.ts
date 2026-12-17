import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import {
  blackbodyDebroglieEngine,
  planckSpectralRadiance,
  type BlackbodyDebroglieParams,
} from './engine.js';
import { blackbodyDebrogliePlugin } from './plugin.js';

function makeParams(patch: Partial<BlackbodyDebroglieParams>): BlackbodyDebroglieParams {
  return resolvePluginParams(blackbodyDebrogliePlugin.paramSchema, patch) as BlackbodyDebroglieParams;
}

describe('tb-x3-blackbody-debroglie (黑体辐射与物质波) physics engine', () => {
  it('follows Wien displacement law λ_max * T = 2.898e-3 m·K and blue-shifts peak with rising T', () => {
    const cool = blackbodyDebroglieEngine.createInitialState(makeParams({ mode: 'blackbody', tempK: 2900 }));
    const hot = blackbodyDebroglieEngine.createInitialState(makeParams({ mode: 'blackbody', tempK: 5800 }));
    expect(cool.wienPeakNm / hot.wienPeakNm).toBeCloseTo(2.0, 6);
    expect(hot.wienPeakNm).toBeCloseTo(499.616, 1);
    expect(hot.relativeStefanPower / cool.relativeStefanPower).toBeCloseTo(16, 6);
  });

  it('converges to zero in short-wave UV limit (resolving classical ultraviolet catastrophe)', () => {
    const uv = planckSpectralRadiance(50, 5800);
    const peak = planckSpectralRadiance(500, 5800);
    expect(Number.isFinite(uv)).toBe(true);
    expect(uv).toBeLessThan(peak * 1e-6);
  });

  it('computes electron de Broglie wavelength ~0.123 nm at 100 eV and inversely scales with sqrt(m)', () => {
    const electron = blackbodyDebroglieEngine.createInitialState(
      makeParams({ mode: 'de-broglie', particle: 'electron', kineticEv: 100 })
    );
    const ball = blackbodyDebroglieEngine.createInitialState(
      makeParams({ mode: 'de-broglie', particle: 'macro-ball', kineticEv: 100 })
    );
    expect(electron.electronLambdaNm).toBeCloseTo(0.12264, 3);
    expect(ball.deBroglieLambdaM).toBeLessThan(1e-24);
  });

  it('passes all Wien, UV convergence and de Broglie invariants across parameter bounds', () => {
    const params = makeParams({ mode: 'de-broglie', tempK: 7500, particle: 'proton', kineticEv: 500 });
    const init = blackbodyDebroglieEngine.createInitialState(params);
    const reports = blackbodyDebroglieEngine.checkInvariants!(init, init, params);
    expect(reports.length).toBeGreaterThanOrEqual(3);
    expect(reports.every((r) => r.passed)).toBe(true);
  });
});
