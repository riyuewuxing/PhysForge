import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import {
  GEO_PERIOD_HOURS,
  keplerSatellitesEngine,
  LEO_PERIOD_MIN,
  SURFACE_PERIOD_MIN,
  V1_KMS,
  type KeplerSatellitesParams,
} from './engine.js';
import { keplerSatellitesPlugin } from './plugin.js';

function makeParams(patch: Partial<KeplerSatellitesParams>): KeplerSatellitesParams {
  return resolvePluginParams(keplerSatellitesPlugin.paramSchema, patch) as KeplerSatellitesParams;
}

describe('tb-b2-kepler-satellites (开普勒三定律与多卫星轨道对比) physics engine', () => {
  it('verifies Kepler 2nd Law equal-time swept areas S1 == S2 and angular momentum conservation', () => {
    const params = makeParams({ mode: 'kepler-area', eccentricity: 0.55, semiMajorA: 2.0 });
    const init = keplerSatellitesEngine.createInitialState(params);
    expect(init.sectorPeri.area).toBeCloseTo(init.sectorApo.area, 3);

    let state = init;
    for (let i = 0; i < 150; i++) {
      state = keplerSatellitesEngine.step(state, params, 0.05).nextState;
    }
    const invs = keplerSatellitesEngine.checkInvariants!(state, init, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('verifies Kepler 3rd Law period scaling T proportional to a^(3/2)', () => {
    const s1 = keplerSatellitesEngine.createInitialState(makeParams({ semiMajorA: 1.5, eccentricity: 0.3 }));
    const s2 = keplerSatellitesEngine.createInitialState(makeParams({ semiMajorA: 3.0, eccentricity: 0.3 }));
    const ratioT = s2.periodSim / s1.periodSim;
    expect(ratioT).toBeCloseTo(Math.pow(2, 1.5), 6);
  });

  it('tracks custom circular orbit strictly in multi-satellite mode without leaking hidden ellipse params', () => {
    const paramsA = makeParams({ mode: 'multi-satellite', customOrbitR: 3.5, semiMajorA: 2.0, eccentricity: 0.4 });
    const paramsB = makeParams({ mode: 'multi-satellite', customOrbitR: 3.5, semiMajorA: 3.0, eccentricity: 0.65 });
    const initA = keplerSatellitesEngine.createInitialState(paramsA);
    const initB = keplerSatellitesEngine.createInitialState(paramsB);

    const expectedV = V1_KMS / Math.sqrt(3.5);
    const expectedPeriodH = (SURFACE_PERIOD_MIN * Math.pow(3.5, 1.5)) / 60;

    let sA = initA;
    let sB = initB;
    for (let i = 0; i < 100; i++) {
      sA = keplerSatellitesEngine.step(sA, paramsA, 0.02).nextState;
      sB = keplerSatellitesEngine.step(sB, paramsB, 0.02).nextState;
      const obsA = keplerSatellitesEngine.computeObservables(sA, paramsA);
      const obsB = keplerSatellitesEngine.computeObservables(sB, paramsB);
      expect(obsA.r).toBeCloseTo(3.5, 9);
      expect(obsA.speedKms).toBeCloseTo(expectedV, 9);
      expect(obsA.periodCustomHours).toBeCloseTo(expectedPeriodH, 9);
      expect(obsA.r).toBeCloseTo(obsB.r!, 9);
      expect(obsA.speedKms).toBeCloseTo(obsB.speedKms!, 9);
    }

    const invs = keplerSatellitesEngine.checkInvariants!(sA, initA, paramsA);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('exposes consistent LEO (1.05 R_E = 90.8 min) and GEO (6.62 R_E = 24.0 h) periods derived from surface 84.4 min', () => {
    expect(LEO_PERIOD_MIN).toBeCloseTo(90.799, 1);
    expect(GEO_PERIOD_HOURS).toBeCloseTo(23.958, 1);
  });

  it('filters hidden params via getParamFields and switches telemetry labels by mode', () => {
    const multiParams = makeParams({ mode: 'multi-satellite' });
    const keplerParams = makeParams({ mode: 'kepler-area' });
    expect(keplerSatellitesPlugin.getParamFields!(multiParams).map((f) => f.key)).toEqual(['mode', 'customOrbitR']);
    expect(keplerSatellitesPlugin.getParamFields!(keplerParams).map((f) => f.key)).toEqual(['mode', 'eccentricity', 'semiMajorA']);
    expect(keplerSatellitesPlugin.getTelemetryChannels!(multiParams)[0]!.label).toContain('自定义');
    expect(keplerSatellitesPlugin.getTelemetryChannels!(keplerParams)[0]!.label).toContain('椭圆');
  });

  it('exports ellipse polyline, equal-time sectors, and distinct third-law title in DiagramIR', () => {
    const p2 = makeParams({ mode: 'kepler-area', eccentricity: 0.55, semiMajorA: 2.0 });
    const s2 = keplerSatellitesEngine.createInitialState(p2);
    const ir2 = keplerSatellitesPlugin.exportDiagramIR!(s2, p2);
    expect(ir2.title).toContain('第二定律');
    const closedPolys2 = ir2.primitives.filter((pr) => pr.kind === 'polyline' && pr.closed);
    expect(closedPolys2.length).toBeGreaterThanOrEqual(3); // ellipse + peri sector + apo sector

    const p3 = makeParams({ mode: 'kepler-area', eccentricity: 0.4, semiMajorA: 2.8 });
    const s3 = keplerSatellitesEngine.createInitialState(p3);
    const ir3 = keplerSatellitesPlugin.exportDiagramIR!(s3, p3);
    expect(ir3.title).toContain('第三定律');
    expect(ir3.primitives.some((pr) => pr.kind === 'text' && pr.text.includes('a³/T*²='))).toBe(true);
  });

  it('handles dt=0 and circular e=0 boundary without NaN or Infinity', () => {
    const params = makeParams({ mode: 'kepler-area', eccentricity: 0, semiMajorA: 2.0 });
    const init = keplerSatellitesEngine.createInitialState(params);
    const same = keplerSatellitesEngine.step(init, params, 0).nextState;
    expect(same).toBe(init);
    const obs = keplerSatellitesEngine.computeObservables(same, params);
    expect(Object.values(obs).every(Number.isFinite)).toBe(true);
  });
});
