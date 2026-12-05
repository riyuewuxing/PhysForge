import { createWorldMapper, resolvePluginParams, type Viewport } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { astroOrbitalMechanicsPlugin, binaryRocheFrameRadius, binaryRocheViewportFits, closedKeplerOrbitBounds, fitBinaryRocheViewport, openOrbitViewportFits, fitOpenOrbitViewport, orbitAnalyticalGuide, orbitRenderSnapshot } from './plugin.js';
import { astroOrbitalPresets } from './presets.js';
import { computeObservables, createInitialState, extractRocheIsolines, stepAstroOrbital } from './engine.js';

describe('M10 binary workbench safe framing', () => {
  const params = resolvePluginParams(astroOrbitalMechanicsPlugin.paramSchema, astroOrbitalPresets[3]!.params);
  const layers = new Set(['orbit', 'rocheIsolines', 'corotatingView']);
  it('fits every sampled contour endpoint, including rotated frames, without modifying the state', () => {
    for (const q of [.01, .03, .4]) {
      const p = {...params, massRatioQ: q}, state = createInitialState(p), before = JSON.stringify(state);
      const radius = binaryRocheFrameRadius(state,p,layers);
      const points = extractRocheIsolines(q).flatMap(c => c.segments.flatMap(s => [s.a,s.b]));
      expect(points.length).toBeGreaterThan(100);
      for (const width of [976,1392]) {
        const vp: Viewport = {width,height:width===976?720:852,dpr:2,scale:1,offsetX:0,offsetY:0};
        const safe = {left:30,right:width-301,top:112,bottom:vp.height-230};
        const fitted = fitBinaryRocheViewport(vp,radius,safe)!;
        expect(fitted).not.toBeNull();
        expect(fitted.dpr).toBe(vp.dpr);
        expect(fitted.scale).toBeLessThanOrEqual((.42/.24)/2.6);
        expect(binaryRocheViewportFits(fitted,radius,safe)).toBe(true);
        const m = createWorldMapper(fitted);
        for (const theta of [0,.8,2.1]) for (const pt of points) {
          const xy = m.toScreen(pt.x*Math.cos(theta)-pt.y*Math.sin(theta),pt.x*Math.sin(theta)+pt.y*Math.cos(theta));
          expect(xy.x).toBeGreaterThanOrEqual(safe.left+28-1e-6);
          expect(xy.x).toBeLessThanOrEqual(safe.right-28+1e-6);
          expect(xy.y).toBeGreaterThanOrEqual(safe.top+28-1e-6);
          expect(xy.y).toBeLessThanOrEqual(safe.bottom-28+1e-6);
        }
      }
      expect(JSON.stringify(state)).toBe(before);
    }
  });
  it('rejects invalid radius and infeasible viewport without changing the input', () => {
    const vp: Viewport = {width:976,height:720,dpr:1,scale:1,offsetX:0,offsetY:0};
    const safe={left:30,right:50,top:112,bottom:490};
    expect(fitBinaryRocheViewport(vp,2,safe)).toBeNull();
    expect(fitBinaryRocheViewport(vp,NaN,{...safe,right:670})).toBeNull();
    expect(vp).toEqual({width:976,height:720,dpr:1,scale:1,offsetX:0,offsetY:0});
  });
});

describe('M10 open-orbit continuous follow',()=>{
  const p=resolvePluginParams(astroOrbitalMechanicsPlugin.paramSchema,astroOrbitalPresets[2]!.params);
  it('keeps the actual escape point and velocity endpoint visible without zoom-in or physics changes',()=>{
    const safe={left:30,right:920,top:112,bottom:590};
    let s=createInitialState(p),v=fitOpenOrbitViewport(s,{width:1280,height:720,dpr:2,scale:1,offsetX:0,offsetY:0},safe)!;
    for(let i=0;i<900;i++){
      s=stepAstroOrbital(s,p,1/60).nextState;
      const before=JSON.stringify(s),old=v;
      if(!openOrbitViewportFits(s,v,safe))v=fitOpenOrbitViewport(s,v,safe,true)!;
      expect(openOrbitViewportFits(s,v,safe)).toBe(true);
      expect(v.scale).toBeLessThanOrEqual(old.scale+1e-12);
      expect(v.scale/old.scale).toBeGreaterThan(.9);
      const m=createWorldMapper(v),pt=m.toScreen(s.xNorm,s.yNorm);
      expect(pt.x).toBeGreaterThan(safe.left);expect(pt.x).toBeLessThan(safe.right);
      expect(pt.y).toBeGreaterThan(safe.top);expect(pt.y).toBeLessThan(safe.bottom);
      expect(JSON.stringify(s)).toBe(before);
    }
    expect(s.tNorm).toBeCloseTo(15,8);
    expect(Math.hypot(s.xNorm,s.yNorm)).toBeGreaterThan(6);
    expect(createWorldMapper(v).ppm).toBeGreaterThanOrEqual(18-1e-6);
  });
  it('leaves initial-condition handles available only before physical evolution',()=>{
    const init=createInitialState(p);
    const handles=astroOrbitalMechanicsPlugin.getControlHandles!(init,p);
    expect(handles).toHaveLength(1);
    expect(handles[0]!.position).toEqual({x:1,y:0.35*p.v0Ratio});
    expect(handles[0]!.origin).toEqual({x:1,y:0});
    const after=stepAstroOrbital(init,p,1/60).nextState;
    expect(astroOrbitalMechanicsPlugin.getControlHandles!(after,p)).toHaveLength(0);
  });
});

describe('M10 closed Kepler cutoff & time semantics', () => {
  it('separates finite closed Kepler guides from analytically clipped guides around cutoff sqrt(12/7)', () => {
    for (const v0Ratio of [0.7, 1.0, 1.2, 1.3, 1.309]) {
      const guide = orbitAnalyticalGuide({ mode: 'kepler-ellipse', v0Ratio, r2OverR1: 2.4 });
      const bounds = closedKeplerOrbitBounds({ mode: 'kepler-ellipse', v0Ratio, r2OverR1: 2.4 });
      expect(guide?.closed).toBe(true);
      expect(bounds).not.toBeNull();
      expect(bounds!.minX).toBeLessThanOrEqual(0);
      expect(bounds!.maxX).toBeGreaterThanOrEqual(1);
    }
    for (const v0Ratio of [1.31, 1.41, Math.SQRT2, 1.45]) {
      const guide = orbitAnalyticalGuide({ mode: 'kepler-ellipse', v0Ratio, r2OverR1: 2.4 });
      const bounds = closedKeplerOrbitBounds({ mode: 'kepler-ellipse', v0Ratio, r2OverR1: 2.4 });
      expect(guide?.closed).toBe(false);
      expect(guide?.kind).toBe('clipped');
      expect(bounds).toBeNull();
    }
  });

  it('distinguishes demo tSim, normalized tau, and SI tPhysicalS across simSpeed and scaleRegime', () => {
    const base = resolvePluginParams(astroOrbitalMechanicsPlugin.paramSchema, {
      ...astroOrbitalPresets[0]!.params,
      simSpeed: 2,
      scaleRegime: 'earth-orbit'
    });
    let s = createInitialState(base);
    s = stepAstroOrbital(s, base, 1.2).nextState;
    const obs = computeObservables(s, base);
    expect(obs.tSim).toBeCloseTo(1.2, 12);
    expect(obs.tNorm).toBeCloseTo(2.4, 12);
    expect(obs.tPhysicalS).toBeGreaterThan(2000);
    const snap = orbitRenderSnapshot(s, base, new Set(['orbit']));
    expect(snap.tSim).toBeCloseTo(1.2, 12);
    expect(snap.tNorm).toBeCloseTo(2.4, 12);
    expect(snap.tPhysicalS).toBeCloseTo(obs.tPhysicalS!, 12);
    const formulas = astroOrbitalMechanicsPlugin.formatFormulas!(s, base);
    expect(formulas[0]!.substitutedLatex).toContain('\\tau=2.400');
    expect(formulas[0]!.substitutedLatex).toContain('t_{\\rm phys}=');
    expect(formulas[2]?.id).toBe('kepler-area');
    expect(formulas[2]!.substitutedLatex).toContain('A_{n-1}/r_1^2=');
    expect(formulas[2]!.substitutedLatex).toContain('A_n/r_1^2=');
    expect(formulas[2]!.substitutedLatex).not.toContain('\\\\');

    const solar = resolvePluginParams(astroOrbitalMechanicsPlugin.paramSchema, {
      ...astroOrbitalPresets[2]!.params,
      simSpeed: 1,
      scaleRegime: 'solar-au'
    });
    let ss = createInitialState(solar);
    ss = stepAstroOrbital(ss, solar, 1.0).nextState;
    const obsSolar = computeObservables(ss, solar);
    expect(obsSolar.tSim).toBeCloseTo(1.0, 12);
    expect(obsSolar.tNorm).toBeCloseTo(1.0, 12);
    expect(obsSolar.tPhysicalS).toBeGreaterThan(5e6);
    const solarFormulas = astroOrbitalMechanicsPlugin.formatFormulas!(ss, solar);
    expect(solarFormulas[0]!.substitutedLatex).toContain('t_{\\rm phys}=');
  });
});
