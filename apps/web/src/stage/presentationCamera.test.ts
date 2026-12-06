import { describe, expect, it } from 'vitest';
import type { ParamRecord, Viewport } from '@physforge/sim-sdk';
import { worldToScreen, screenToWorld } from './ViewportController.js';
import { fitDenseWorkbenchDiagram, fitPresentationDiagram, presentationDiagramBounds, fitWorkbenchDiagram, workbenchDiagramBounds, resolveCanvasReadoutLane, nuclearClassroomBounds, fitNuclearClassroom } from './presentationCamera.js';
import { measuredDeviceLane } from './measuredDiagramLane.js';
import { equilibriumGeometry } from '../../../../simulations/mech-dynamic-equilibrium/plugin.js';
import { angleRange, createInitialState, type EquilibriumParams } from '../../../../simulations/mech-dynamic-equilibrium/engine.js';
import { equilibriumPresets } from '../../../../simulations/mech-dynamic-equilibrium/presets.js';

const cases: [string, ParamRecord][] = [
  ['modern-photoelectric-compton', {mode:'photoelectric'}],
  ['modern-photoelectric-compton', {mode:'compton'}],
  ['thermo-cycles-kinetic-md', {mode:'kinetic-md-box'}],
  ['thermo-cycles-kinetic-md', {mode:'cycle-carnot'}],
  ['thermo-cycles-kinetic-md', {mode:'cycle-rect-pv'}],
  ['em-electrostatic-field', {mode:'dipole-point-charges'}],
  ['em-electrostatic-field', {mode:'uniform-three-point'}],
  ['em-electrostatic-field', {mode:'deflection-tube'}],
  ['stse-em-launch-regen-brake', {mode:'railgun',driveMode:'capacitor-pulse'}],
  ['stse-em-launch-regen-brake', {mode:'railgun',driveMode:'constant-current'}],
  ['stse-em-launch-regen-brake', {mode:'regen-brake'}],
  ['modern-rutherford-bohr', {mode:'rutherford'}],
  ['exp-mechanics-error-lab', {scenario:'synthetic-tape'}],
];
describe('scoped classroom diagram framing', () => {
  it.each(cases)('fits %s / %j into landscape, tablet and narrow stage without stretching geometry', (id, params) => {
    const bounds = presentationDiagramBounds(id, params)!;
    for (const [width,height] of [[690,420],[768,665],[390,460],[1440,720]] as const) {
      const vp: Viewport={width,height,dpr:2,scale:1.02,offsetX:-.05*width,offsetY:-.1*height};
      const fit=fitPresentationDiagram(id,params,vp);
      expect(fit).not.toBeNull();
      const v=fit!.camera;
      const a=worldToScreen(bounds.minX,bounds.maxY,v),b=worldToScreen(bounds.maxX,bounds.minY,v);
      expect(a.x).toBeGreaterThanOrEqual(24-1e-6);
      expect(a.y).toBeGreaterThanOrEqual(24-1e-6);
      expect(b.x).toBeLessThanOrEqual(width-24+1e-6);
      expect(b.y).toBeLessThanOrEqual(height-24+1e-6);
      expect(v.scale).toBeLessThanOrEqual(vp.scale);
      expect((b.x-a.x)/(bounds.maxX-bounds.minX)).toBeCloseTo((b.y-a.y)/(bounds.maxY-bounds.minY),8);
      const handle=worldToScreen(.1,.2,v), back=screenToWorld(handle.x,handle.y,v);
      expect(back.x).toBeCloseTo(.1,8);expect(back.y).toBeCloseTo(.2,8);
      expect(vp.scale).toBe(1.02);
    }
  });
  it.each(cases.slice(0,5))('fits %s / %j around the workbench inspector and scope, preserving handle coordinates', (id, params) => {
    const bounds=presentationDiagramBounds(id,params)!;
    for(const [width,height,panelLeft,dockTop] of [[976,720,692,555],[720,976,436,810],[976,720,976,720]] as const){
      const vp:Viewport={width,height,dpr:2,scale:1.02,offsetX:0,offsetY:0};
      const fit=fitDenseWorkbenchDiagram(id,params,vp,panelLeft,dockTop);
      expect(fit).not.toBeNull();
      const camera=fit!.camera;
      const a=worldToScreen(bounds.minX,bounds.maxY,camera),b=worldToScreen(bounds.maxX,bounds.minY,camera);
      expect(a.x).toBeGreaterThanOrEqual(24-1e-6);
      expect(a.y).toBeGreaterThanOrEqual(24-1e-6);
      expect(b.x).toBeLessThanOrEqual(panelLeft-32+1e-6);
      expect(b.y).toBeLessThanOrEqual(dockTop-32+1e-6);
      expect(camera.scale).toBeLessThanOrEqual(vp.scale);
      const mark=worldToScreen(.4,-.3,camera),back=screenToWorld(mark.x,mark.y,camera);
      expect(back.x).toBeCloseTo(.4,8);expect(back.y).toBeCloseTo(-.3,8);
    }
  });
  it('leaves tiny or unrelated workbenches unchanged instead of claiming an unreadable fit',()=>{
    const vp:Viewport={width:342,height:796,dpr:1,scale:1,offsetX:0,offsetY:0};
    expect(fitDenseWorkbenchDiagram('modern-photoelectric-compton',{mode:'photoelectric'},vp,58,796)).toBeNull();
    expect(fitDenseWorkbenchDiagram('thermo-cycles-kinetic-md',{mode:'kinetic-md-box'},vp,342,80)).toBeNull();
    expect(fitDenseWorkbenchDiagram('builder-optics-ray',{},vp,342,796)).toBeNull();
  });
  it('does not alter other models or claim impossible stage fits',()=>{
    const vp:Viewport={width:390,height:460,dpr:1,scale:1,offsetX:0,offsetY:0};
    expect(fitPresentationDiagram('builder-optics-ray',{},vp)).toBeNull();
    expect(fitPresentationDiagram('em-electrostatic-field',{mode:'dipole-point-charges'},{...vp,width:40})).toBeNull();
  });
});

describe('finite workbench diagram lanes',()=>{
  const targets:[string,ParamRecord][]=[
    ['thermo-piston-gas-laws',{mode:'stop-pin-cylinder'}],
    ['exp-electrical-error-lab',{mode:'emf-inner-outer'}],
    ['modern-nuclear-recoil-decay',{mode:'cloud-chamber-recoil'}],
    ['stse-em-devices-suite',{device:'cyclotron'}],
    ['stse-em-launch-regen-brake',{mode:'railgun',driveMode:'capacitor-pulse'}],
    ['em-electrostatic-field',{mode:'dipole-point-charges'}],
    ['exp-mechanics-error-lab',{}],
    ...equilibriumPresets.map(p=>['mech-dynamic-equilibrium',p.params] as [string,ParamRecord]),
  ];
  it.each(targets)('fits authored %s bounds and fixed-pixel handle envelopes', (id,params)=>{
    const bounds=workbenchDiagramBounds(id,params)!;
    expect(bounds).not.toBeNull();
    const handle={x:bounds.maxX-.15,y:bounds.minY+.1,leftPx:-15,rightPx:86,topPx:-16,bottomPx:16};
    for(const [width,height,panelLeft,dockTop] of [[976,720,692,507],[1392,852,1108,650],[720,976,436,770]] as const){
      const natural:Viewport={width,height,dpr:2,scale:1.02,offsetX:0,offsetY:0};
      const fit=fitWorkbenchDiagram(natural,bounds,panelLeft,dockTop,[handle]);
      expect(fit).not.toBeNull();
      const {camera,contentBounds}=fit!;
      expect(contentBounds.left).toBeGreaterThanOrEqual(24-1e-6);
      expect(contentBounds.right).toBeLessThanOrEqual(panelLeft-32+1e-6);
      expect(contentBounds.top).toBeGreaterThanOrEqual(24-1e-6);
      expect(contentBounds.bottom).toBeLessThanOrEqual(dockTop-24+1e-6);
      expect(camera.scale).toBeLessThanOrEqual(natural.scale);
      const mark=worldToScreen(handle.x,handle.y,camera);
      expect(mark.x+handle.rightPx).toBeLessThanOrEqual(panelLeft-32+1e-6);
      const inverse=screenToWorld(mark.x,mark.y,camera);
      expect(inverse.x).toBeCloseTo(handle.x,8);
      expect(inverse.y).toBeCloseTo(handle.y,8);
      expect(natural.scale).toBe(1.02);
    }
  });
  it('contains M02 geometry throughout the angle sweep with a fixed camera envelope',()=>{
    for(const preset of equilibriumPresets){
      for(const dimensions of [{baseAngleDeg:15,radiusM:.5,anchorHeightM:.2,rodLengthM:.6},{baseAngleDeg:75,radiusM:1.5,anchorHeightM:1.2,rodLengthM:1.5}]){
        const p:EquilibriumParams={mode:'dead-knot-rotate',sweepAngleDeg:37,autoSweep:false,...preset.params,...dimensions,mass:10};
        const bounds=workbenchDiagramBounds('mech-dynamic-equilibrium',p)!;
        const [lo,hi]=angleRange(p.mode,p);
        for(let a=lo;a<=hi;a+=1){
          const g=equilibriumGeometry(createInitialState({...p,sweepAngleDeg:a}));
          const check=(x:number,y:number)=>{
            expect(x).toBeGreaterThanOrEqual(bounds.minX-1e-9);expect(x).toBeLessThanOrEqual(bounds.maxX+1e-9);
            expect(y).toBeGreaterThanOrEqual(bounds.minY-1e-9);expect(y).toBeLessThanOrEqual(bounds.maxY+1e-9);
          };
          for(const v of [...g.arrows,...g.triangle]){check(v.from.x,v.from.y);check(v.to.x,v.to.y);}
          for(const d of g.structure){
            if(d.kind==='line'){check(d.x1,d.y1);check(d.x2,d.y2);}
            else if(d.kind==='circle'){check(d.cx-d.r,d.cy-d.r);check(d.cx+d.r,d.cy+d.r);}
            else if(d.kind==='polyline')for(const q of d.points)check(q.x,q.y);
            else if(d.kind==='text')check(d.x,d.y);
          }
        }
        const vp:Viewport={width:720,height:976,dpr:1,scale:.8,offsetX:0,offsetY:0};
        const fit=fitWorkbenchDiagram(vp,bounds,436,924,[{x:2.81,y:0,leftPx:0,rightPx:112,topPx:-18,bottomPx:18}]);
        expect(fit).not.toBeNull();expect(worldToScreen(2.81,0,fit!.camera).x+112).toBeLessThanOrEqual(404+1e-6);
      }
    }
  });
  it('reserves the screen-space orbital legend and declines impossible or unrelated fits',()=>{
    const natural:Viewport={width:976,height:720,dpr:1,scale:1,offsetX:0,offsetY:0};
    const bounds={minX:-3,maxX:1,minY:-2,maxY:2};
    const fit=fitWorkbenchDiagram(natural,bounds,692,507,[],112);
    expect(fit?.contentBounds.top).toBeGreaterThanOrEqual(112-1e-6);
    expect(fitWorkbenchDiagram(natural,bounds,120,507)).toBeNull();
    expect(workbenchDiagramBounds('stse-em-devices-suite',{device:'velocity-selector'})).toBeNull();
    expect(workbenchDiagramBounds('em-electrostatic-field',{mode:'uniform-three-point'})).toBeNull();
    expect(workbenchDiagramBounds('builder-optics-ray',{})).toBeNull();
  });
});

describe('measured presentation readout lane',()=>{
  const canvas={left:20,top:100,width:1440,height:900};
  it('does not subtract title/formula chrome docked out of the canvas',()=>{
    const lane=resolveCanvasReadoutLane(canvas,{left:40,right:500,top:12,bottom:90},{left:1468,right:1770,top:0,bottom:240});
    expect(lane).toEqual({left:16,right:1424,top:12});
  });
  it('reserves real title height and the overlay formula edge',()=>{
    const lane=resolveCanvasReadoutLane(canvas,{left:40,right:182,top:106,bottom:170},{left:1040,right:1430,top:110,bottom:400});
    expect(lane).toEqual({left:16,right:1004,top:80});
  });
});

describe('M10 closed Kepler presentation bounds & cutoff', () => {
  it.each([0.7, 1.0, 1.2, 1.3, 1.309])('fits finite closed Kepler guide for v0Ratio=%s', (v0Ratio) => {
    const params: ParamRecord = { mode: 'kepler-ellipse', v0Ratio, r2OverR1: 2.4 };
    const bounds = presentationDiagramBounds('astro-orbital-mechanics', params);
    expect(bounds).not.toBeNull();
    for (const [width, height] of [[1280, 720], [1920, 1080], [3840, 2160], [720, 1280]] as const) {
      const vp: Viewport = { width, height, dpr: 2, scale: (0.42 / 0.24) / 2.6, offsetX: 0.05 * width, offsetY: 0 };
      const fit = fitPresentationDiagram('astro-orbital-mechanics', params, vp);
      expect(fit).not.toBeNull();
      const a = worldToScreen(bounds!.minX, bounds!.maxY, fit!.camera);
      const b = worldToScreen(bounds!.maxX, bounds!.minY, fit!.camera);
      expect(a.x).toBeGreaterThanOrEqual(24 - 1e-6);
      expect(a.y).toBeGreaterThanOrEqual(24 - 1e-6);
      expect(b.x).toBeLessThanOrEqual(width - 24 + 1e-6);
      expect(b.y).toBeLessThanOrEqual(height - 24 + 1e-6);
    }
  });

  it.each<ParamRecord>([
    { mode: 'kepler-ellipse', v0Ratio: 1.31 },
    { mode: 'kepler-ellipse', v0Ratio: 1.41 },
    { mode: 'kepler-ellipse', v0Ratio: Math.SQRT2 },
    { mode: 'kepler-ellipse', v0Ratio: 1.45 },
    { mode: 'hohmann-transfer', r2OverR1: 2.4 },
    { mode: 'binary-lagrange', massRatioQ: 0.03 }
  ])('returns null for clipped/open or non-Kepler modes %j', (params) => {
    const vp: Viewport = { width: 1280, height: 720, dpr: 2, scale: 0.67, offsetX: 64, offsetY: 0 };
    expect(presentationDiagramBounds('astro-orbital-mechanics', params)).toBeNull();
    expect(fitPresentationDiagram('astro-orbital-mechanics', params, vp)).toBeNull();
  });
});

describe('N03 measured finite classroom framing',()=>{
  it.each(['cloud-chamber-recoil','half-life-mc','chain-fission'])('fills measured free lane for %s while preserving similarity and text margins',mode=>{
    for(const [width,height,right,bottom] of [[972,509,730,475],[1920,1080,1550,950],[390,460,374,436],[3840,2160,3300,1970]] as const){
      const vp:Viewport={width,height,dpr:1,scale:.65,offsetX:0,offsetY:0};
      const safe={left:20,right,top:20,bottom};
      const content=[{x:1.65,y:.4,leftPx:-15,rightPx:65,topPx:-12,bottomPx:12}];
      const f=fitNuclearClassroom(vp,mode,safe,content)!;
      expect(f).not.toBeNull();
      const b=nuclearClassroomBounds(mode,vp),a=worldToScreen(b.minX,b.maxY,f.camera),z=worldToScreen(b.maxX,b.minY,f.camera);
      expect(a.x).toBeGreaterThanOrEqual(safe.left-1e-6);expect(a.y).toBeGreaterThanOrEqual(safe.top-1e-6);
      expect(z.x).toBeLessThanOrEqual(safe.right+1e-6);expect(z.y).toBeLessThanOrEqual(safe.bottom+1e-6);
      expect((z.x-a.x)/(b.maxX-b.minX)).toBeCloseTo((z.y-a.y)/(b.maxY-b.minY),8);
      expect(f.camera.scale).toBeGreaterThan(vp.scale);
      const h=worldToScreen(1.65,.4,f.camera),back=screenToWorld(h.x,h.y,f.camera);
      expect(back.x).toBeCloseTo(1.65,9);expect(back.y).toBeCloseTo(.4,9);
      expect(f.contentBounds.right).toBeLessThanOrEqual(safe.right+1e-6);
    }
    expect(fitNuclearClassroom({width:390,height:460,dpr:1,scale:1,offsetX:0,offsetY:0},mode,{left:20,right:100,top:20,bottom:440})).toBeNull();
  });
});

describe('N03 generated Story actual portrait lane',()=>{
  it.each(['cloud-chamber-recoil','half-life-mc','chain-fission'])('fits %s below the real formula card on shorter Story canvas',mode=>{
    const vp:Viewport={width:390,height:670,dpr:2,scale:.6,offsetX:0,offsetY:0};
    const obstacles=[{role:'title' as const,rect:{left:68,right:202,top:24,bottom:130}},
      {role:'panel' as const,rect:{left:218,right:366,top:24,bottom:304}},
      {role:'dock' as const,rect:{left:0,right:390,top:670,bottom:844}}];
    const lane=measuredDeviceLane(vp.width,vp.height,obstacles,true);
    expect(lane.top).toBeCloseTo(317.65);expect(lane.right).toBeCloseTo(376.35);
    const f=fitNuclearClassroom(vp,mode,lane,[{x:1.65,y:.4,leftPx:-16,rightPx:80,topPx:-16,bottomPx:16}])!;
    expect(f).not.toBeNull();
    expect(f.contentBounds.top).toBeGreaterThanOrEqual(lane.top-1e-6);
    expect(f.contentBounds.right).toBeLessThanOrEqual(lane.right+1e-6);
    expect(f.contentBounds.bottom).toBeLessThanOrEqual(lane.bottom+1e-6);
    const b=nuclearClassroomBounds(mode,vp),a=worldToScreen(b.minX,b.maxY,f.camera),z=worldToScreen(b.maxX,b.minY,f.camera);
    expect((z.x-a.x)/(b.maxX-b.minX)).toBeCloseTo((z.y-a.y)/(b.maxY-b.minY),8);
  });
});
