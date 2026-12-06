import {describe,it,expect} from 'vitest';
import {createInitialState,stepEddyVortex,type EddyVortexParams} from './engine.js';
import {eddyConfinedStaticMagneticOrbit,eddyDiagramBounds,fitEddyViewport,eddyBoundsFit} from './plugin.js';
const p:EddyVortexParams={mode:'betatron-vortex',cylinderRadiusR:1.8,bDotRate:0,bField0:2,particleChargeRatio:1,particleInitRadius:.3,pendulumLengthL:1,solidDampingGamma:2.2,slottedDampingGamma:.08,initialAngleDeg:35};
describe('confined static B camera only',()=>{
 it('fits the whole Larmor orbit and actual cylinder, without changing the SVG world bounds',()=>{
  const v={width:1024,height:571,dpr:1,scale:1,offsetX:0,offsetY:0},safe={left:20,right:815,top:78,bottom:485},s=createInitialState(p);
  expect(eddyConfinedStaticMagneticOrbit(s,p)).toBe(true);
  expect(eddyDiagramBounds(s,p,v)).toEqual({minX:-1.8,maxX:1.8,minY:-1.8,maxY:1.8});
  expect(eddyDiagramBounds(s,p)).toEqual({minX:-1.98*1.8,maxX:1.98*1.8,minY:-2.65*1.8,maxY:1.98*1.8});
  const q=fitEddyViewport(s,p,v,safe)!;
  const diameter=2*p.cylinderRadiusR*.24*Math.min(v.width,v.height)*q.scale;
  expect(diameter/(safe.bottom-safe.top)).toBeGreaterThan(.70);
  expect(eddyBoundsFit(s,p,q,safe)).toBe(true);
  let t=s;for(let i=0;i<160;i++){t=stepEddyVortex(t,p,.025).nextState;expect(eddyConfinedStaticMagneticOrbit(t,p)).toBe(true);expect(eddyBoundsFit(t,p,q,safe)).toBe(true);}
 });
 it('does not tighten neutral, ramped, zero-B or crossing-capable trajectories',()=>{
  const v={width:390,height:844};
  for(const params of [{...p,particleChargeRatio:0},{...p,bDotRate:1},{...p,bField0:0},{...p,particleInitRadius:1.7,particleChargeRatio:-1}]){
   const s=createInitialState(params);expect(eddyConfinedStaticMagneticOrbit(s,params)).toBe(false);
   expect(eddyDiagramBounds(s,params,v)).toEqual(eddyDiagramBounds(s,params));
  }
 });
});
