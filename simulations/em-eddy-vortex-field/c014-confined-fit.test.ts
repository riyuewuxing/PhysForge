import {describe,it,expect} from 'vitest';
import {createInitialState,stepEddyVortex,type EddyVortexParams} from './engine.js';
import {eddyConfinedStaticMagneticOrbit,eddyDiagramBounds,fitEddyViewport,eddyBoundsFit,eddyCompactCaptionPair} from './plugin.js';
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

describe('compact damping caption lanes',()=>{
 it('separates actual overlapping phone standalone glyphs without changing fonts or apparatus geometry',()=>{
  const a={x:120.5,l:66.76158142089844,r:66.54656982421875},b={x:249.5,l:66.76158142089844,r:66.54656982421875};
  const [x,y]=eddyCompactCaptionPair(370,a,b);
  expect(x).toBeLessThan(a.x);expect(y).toBeGreaterThan(b.x);
  expect(y-b.l-(x+a.r)).toBeGreaterThanOrEqual(3.999999);
  expect(x-a.l).toBeGreaterThanOrEqual(4);expect(y+b.r).toBeLessThanOrEqual(366);
 });
 it('retains already clear, offscreen and physically insufficient lanes',()=>{
  expect(eddyCompactCaptionPair(370,{x:100,l:50,r:50},{x:260,l:50,r:50})).toEqual([100,260]);
  expect(eddyCompactCaptionPair(370,{x:-30,l:70,r:70},{x:100,l:70,r:70})).toEqual([-30,100]);
  expect(eddyCompactCaptionPair(200,{x:60,l:90,r:90},{x:140,l:90,r:90})).toEqual([60,140]);
 });
});
