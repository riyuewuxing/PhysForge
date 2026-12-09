import {describe,it,expect} from 'vitest';
import {fitThermalReferenceDiagram,thermalReferenceBounds,fitThermalReferenceObstacles} from './presentationCamera.js';
import {worldToScreen,screenToWorld} from './ViewportController.js';
import type {Viewport} from '@physforge/sim-sdk';
describe('wide thermal measured composition',()=>{
  it.each([[972,509,24,731,24,403],[774,447,24,750,24,423],[1680,782,28,1280,28,570],[1530,770,28,1502,28,742]])('maximizes isotropic finite scene in measured lane %s x %s',(width,height,left,right,top,bottom)=>{
    const vp:Viewport={width,height,dpr:2,scale:.65,offsetX:10,offsetY:-20};
    const fit=fitThermalReferenceDiagram(vp,{left,right,top,bottom})!;
    expect(fit).not.toBeNull();
    const b=fit.contentBounds;
    expect(b.left).toBeGreaterThanOrEqual(left-1e-6);expect(b.right).toBeLessThanOrEqual(right+1e-6);
    expect(b.top).toBeGreaterThanOrEqual(top-1e-6);expect(b.bottom).toBeLessThanOrEqual(bottom+1e-6);
    expect(Math.max((b.right-b.left)/(right-left),(b.bottom-b.top)/(bottom-top))).toBeCloseTo(1,8);
    expect((b.right-b.left)/4.84).toBeCloseTo((b.bottom-b.top)/3.34,8);
    const p=worldToScreen(-2.34,.5,fit.camera),q=screenToWorld(p.x,p.y,fit.camera);
    expect(q.x).toBeCloseTo(-2.34,8);expect(q.y).toBeCloseTo(.5,8);expect(vp.scale).toBe(.65);
  });
  it('does not reserve the Carnot rail in MD or rectangular cycles',()=>{
    const vp:Viewport={width:972,height:509,dpr:1,scale:1.02,offsetX:0,offsetY:0};
    const safe={left:12,right:742,top:12,bottom:415};
    const carnot=fitThermalReferenceDiagram(vp,safe,'cycle-carnot')!;
    const rect=fitThermalReferenceDiagram(vp,safe,'cycle-rect-pv')!;
    expect(rect.camera.scale).toBeGreaterThan(carnot.camera.scale);
    expect(thermalReferenceBounds('cycle-carnot').minY).toBeLessThan(-1.66);
    expect(thermalReferenceBounds('cycle-rect-pv').minY).toBeLessThan(-1.27);
    expect(thermalReferenceBounds('kinetic-md-box').minY).toBeLessThan(-1.47);
    expect(rect.contentBounds.bottom).toBeLessThanOrEqual(safe.bottom+1e-6);
  });
  it('declines narrow or occluded lanes',()=>{
    const vp:Viewport={width:774,height:447,dpr:1,scale:1,offsetX:0,offsetY:0};
    expect(fitThermalReferenceDiagram({...vp,width:390},{left:24,right:366,top:24,bottom:423})).toBeNull();
    expect(fitThermalReferenceDiagram(vp,{left:24,right:280,top:24,bottom:423})).toBeNull();
    expect(fitThermalReferenceDiagram(vp,{left:24,right:750,top:24,bottom:210})).toBeNull();
  });
});

describe('real R07 obstacles from browser measurements',()=>{
  it.each([
    [972,509,755.015625,14.984375,190.984375,427.046875,124.60],
    [1645,770,1281.328125,22.6875,320.546875,647.140625,188.50]
  ])('fits Carnot safely at %s without shrinking its previous linear scale',(width,height,panelLeft,toolLeft,toolRight,toolTop,baseline)=>{
    const v:Viewport={width,height,dpr:1,scale:1.02,offsetX:0,offsetY:0};
    const obstacles=[{left:panelLeft,right:width,top:8,bottom:height-14},{left:toolLeft,right:toolRight,top:toolTop,bottom:height-14}];
    for(const mode of ['cycle-carnot','cycle-rect-pv']){
      const fit=fitThermalReferenceObstacles(v,mode,obstacles)!;
      expect(fit).not.toBeNull();
      const b=fit.contentBounds;
      expect(b.left).toBeGreaterThan(0);expect(b.right).toBeLessThan(width);
      expect(b.top).toBeGreaterThan(0);expect(b.bottom).toBeLessThan(height);
      for(const r of obstacles)expect(Math.min(b.right,r.right)-Math.max(b.left,r.left)<=1e-6||Math.min(b.bottom,r.bottom)-Math.max(b.top,r.top)<=1e-6).toBe(true);
      expect(.24*Math.min(width,height)*fit.camera.scale).toBeGreaterThanOrEqual(baseline*.999);
      const p=worldToScreen(-1.85,-1.66,fit.camera),q=screenToWorld(p.x,p.y,fit.camera);
      expect(q.x).toBeCloseTo(-1.85,8);expect(q.y).toBeCloseTo(-1.66,8);
    }
  });
  it('can use free space beside a short corner dock',()=>{
    const v:Viewport={width:1500,height:600,dpr:1,scale:1,offsetX:0,offsetY:0};
    const fit=fitThermalReferenceObstacles(v,'cycle-rect-pv',[{left:0,right:160,top:340,bottom:600}])!;
    expect(fit.contentBounds.left).toBeGreaterThan(160);
    expect(fit.contentBounds.bottom-fit.contentBounds.top).toBeGreaterThan(500);
  });
});
