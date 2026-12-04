import { createWorldMapper, resolvePluginParams, type Viewport } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { astroOrbitalMechanicsPlugin, binaryRocheFrameRadius, binaryRocheViewportFits, fitBinaryRocheViewport, openOrbitViewportFits, fitOpenOrbitViewport } from './plugin.js';
import { astroOrbitalPresets } from './presets.js';
import { createInitialState, extractRocheIsolines, stepAstroOrbital } from './engine.js';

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
