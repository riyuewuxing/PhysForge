import {describe,it,expect} from 'vitest';
import {fitThermalReferenceDiagram} from './presentationCamera.js';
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
  it('declines narrow or occluded lanes',()=>{
    const vp:Viewport={width:774,height:447,dpr:1,scale:1,offsetX:0,offsetY:0};
    expect(fitThermalReferenceDiagram({...vp,width:390},{left:24,right:366,top:24,bottom:423})).toBeNull();
    expect(fitThermalReferenceDiagram(vp,{left:24,right:280,top:24,bottom:423})).toBeNull();
    expect(fitThermalReferenceDiagram(vp,{left:24,right:750,top:24,bottom:210})).toBeNull();
  });
});
