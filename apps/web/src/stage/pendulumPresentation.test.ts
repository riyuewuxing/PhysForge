import { describe, expect, it } from 'vitest';
import { pendulumCardWorld, pendulumTeachingBounds } from '../../../../simulations/mech-shm-resonance/diagramGeometry.js';
import { fitPendulumPresentation, fitPendulumDirect, pendulumDirectBounds, measuredPendulumLane } from './pendulumPresentation.js';
import { getPixelsPerMeter } from './ViewportController.js';

describe('M11 classroom camera',()=>{
  it('reserves the actual side card and driven rod sweep',()=>{
    for(const length of [.4,1,3]){
      const bounds=pendulumTeachingBounds(length,'forced-resonance');
      const card=pendulumCardWorld(length);
      expect(bounds.minX).toBeLessThan(card.x);
      expect(bounds.minY).toBeLessThan(card.y-card.height);
      expect(bounds.maxY).toBeGreaterThan(length);
      expect(bounds.maxX).toBeGreaterThan(length);
    }
  });
  it('magnifies small-angle comparison inside a measured 1080p overlay-free lane',()=>{
    const view={width:1920,height:1080,dpr:1,scale:1,offsetX:0,offsetY:0};
    const safe={left:24,right:1430,top:112,bottom:960};
    const fit=fitPendulumPresentation(view,1,'pendulum-compare',safe)!;
    expect(fit.contentBounds.left).toBeGreaterThanOrEqual(safe.left-1e-6);
    expect(fit.contentBounds.right).toBeLessThanOrEqual(safe.right+1e-6);
    expect(fit.contentBounds.bottom).toBeLessThanOrEqual(safe.bottom+1e-6);
    expect(getPixelsPerMeter(fit.camera)).toBeGreaterThan(1.45*getPixelsPerMeter(view));
    expect(fitPendulumPresentation(view,1,'pendulum-compare',{...safe,right:275})).toBeNull();
  });
});

it('uses the free-release energy bound and never truncates the driven rotation envelope',()=>{
 for(const length of [.4,1,3])for(const angle of [0,2,45,90])for(const mode of ['pendulum-compare','damped-free','forced-resonance']){
  const b=pendulumDirectBounds(length,mode,angle);
  const sweep=mode==='forced-resonance'?Math.PI:angle*Math.PI/180;
  for(let i=0;i<=40;i++){
   const t=-sweep+2*sweep*i/40,x=length*Math.sin(t),y=-length*Math.cos(t);
   expect(x-.08).toBeGreaterThanOrEqual(b.minX-1e-9);expect(x+.08).toBeLessThanOrEqual(b.maxX+1e-9);
   expect(y-.08).toBeGreaterThanOrEqual(b.minY-1e-9);expect(y+.08).toBeLessThanOrEqual(b.maxY+1e-9);
  }
  const fit=fitPendulumDirect({width:1024,height:571,dpr:1,scale:.6,offsetX:0,offsetY:0},length,mode,angle,{left:16,right:750,top:75,bottom:510});
  expect(fit).not.toBeNull();
  expect(fit!.contentBounds.right).toBeLessThanOrEqual(750+1e-6);
 }
 expect(pendulumDirectBounds(1,'pendulum-compare',2).maxX).toBeLessThan(pendulumTeachingBounds(1,'pendulum-compare').maxX);
});

it('fits below a tall portrait formula card without ignoring its actual rectangle',()=>{
 const os=[{role:'title' as const,rect:{left:68,right:202,top:24,bottom:76}},
  {role:'panel' as const,rect:{left:217,right:366,top:24,bottom:452}},
  {role:'dock' as const,rect:{left:40,right:349,top:752,bottom:820}}];
 const safe=measuredPendulumLane(390,844,os,true);
 expect(safe.left).toBeCloseTo(13.65);expect(safe.right).toBeCloseTo(376.35);
 expect(safe.top).toBeCloseTo(465.65);expect(safe.bottom).toBeCloseTo(738.35);
 for(const mode of ['pendulum-compare','damped-free','forced-resonance']){
  const fit=fitPendulumDirect({width:390,height:844,dpr:2,scale:1,offsetX:0,offsetY:0},1,mode,45,safe)!;
  expect(fit).not.toBeNull();expect(fit.contentBounds.top).toBeGreaterThanOrEqual(safe.top-1e-6);
  expect(fit.contentBounds.right).toBeLessThanOrEqual(safe.right+1e-6);
 }
 expect(measuredPendulumLane(390,844,os,false).right).toBeLessThan(220);
 expect(measuredPendulumLane(390,844,os.map(o=>o.role==='panel'?{...o,rect:{...o.rect,bottom:650}}:o),true).right).toBeLessThan(220);
});
