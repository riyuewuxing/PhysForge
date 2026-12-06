import {describe,it,expect} from 'vitest';
import {electroFiniteTeachingMark} from '../../../../simulations/em-electrostatic-field/presentationMarks.js';
import {fitE01DeflectionDiagram,fitE01EqualStockPhone} from './presentationCamera.js';
import {worldToScreen,screenToWorld} from './ViewportController.js';
describe('E01 finite deflection apparatus fit',()=>{
 it.each([[390,459,14,376,14,445],[342,756,12,330,12,560],[1024,440,24,700,24,390],[1920,920,24,1500,90,850]])('fits actual apparatus and fixed label bands %s x %s',(width,height,left,right,top,bottom)=>{
 const v={width,height,dpr:2,scale:.82,offsetX:-12,offsetY:-30},safe={left,right,top,bottom};
 const fit=fitE01DeflectionDiagram(v,safe);expect(fit).not.toBeNull();
 const c=fit!.camera,a=worldToScreen(-1,1,c),b=worldToScreen(1,-1,c);
 expect(b.x-a.x).toBeCloseTo(b.y-a.y,8);
 if(width===390)expect(b.x-a.x).toBeGreaterThan(150);
 if(width===342)expect(b.x-a.x).toBeGreaterThan(135);
 expect(fit!.contentBounds.left).toBeGreaterThanOrEqual(left-1e-6);
 expect(fit!.contentBounds.right).toBeLessThanOrEqual(right+1e-6);
 expect(fit!.contentBounds.top).toBeGreaterThanOrEqual(top-1e-6);
 expect(fit!.contentBounds.bottom).toBeLessThanOrEqual(bottom+1e-6);
 const w=screenToWorld(a.x,a.y,c);expect(w.x).toBeCloseTo(-1,8);expect(w.y).toBeCloseTo(1,8);
 expect(v.scale).toBe(.82);
 });
 it('does not claim a fit for an obstructed narrow or short lane',()=>{
 const v={width:390,height:459,dpr:1,scale:.82,offsetX:0,offsetY:0};
 expect(fitE01DeflectionDiagram(v,{left:14,right:155,top:14,bottom:445})).toBeNull();
 expect(fitE01DeflectionDiagram(v,{left:14,right:376,top:14,bottom:90})).toBeNull();
 });
});

describe('E01 exact equal-positive stock phone fit',()=>{
 it('keeps the actual initial trial point and both sources in the uncovered lane',()=>{
  const v={width:342,height:756,dpr:2,scale:.85,offsetX:-13.68,offsetY:-75.6};
  const safe={left:12,right:330,top:12,bottom:520};
  expect(worldToScreen(-2.2,1,v).x).toBeLessThan(0);
  const fit=fitE01EqualStockPhone(v,safe)!;expect(fit).not.toBeNull();
  for(const [x,y] of [[-2.2,1],[-1.2,0],[1.2,0]] as const){
    const q=worldToScreen(x,y,fit.camera);
    expect(q.x).toBeGreaterThanOrEqual(safe.left+7);
    expect(q.x).toBeLessThanOrEqual(safe.right-7);
    expect(q.y).toBeGreaterThanOrEqual(safe.top+7);
    expect(q.y).toBeLessThanOrEqual(safe.bottom-7);
    expect(screenToWorld(q.x,q.y,fit.camera).x).toBeCloseTo(x,9);
  }
  expect(worldToScreen(1.2,0,fit.camera).x-worldToScreen(-1.2,0,fit.camera).x).toBeGreaterThan(130);
  expect(v.offsetX).toBe(-13.68);
 });
 it('does not invent usable space or take ownership of wide cameras',()=>{
  const v={width:342,height:756,dpr:2,scale:.85,offsetX:0,offsetY:0},safe={left:12,right:330,top:12,bottom:520};
  expect(fitE01EqualStockPhone({...v,width:1024},safe)).toBeNull();
  expect(fitE01EqualStockPhone(v,{...safe,right:150})).toBeNull();
 });
});

it('finite label marks grow with actual display size, not zoom or device pixel ratio',()=>{
 expect(electroFiniteTeachingMark(390,459)).toBe(1);
 expect(electroFiniteTeachingMark(1024,571)).toBe(1);
 expect(electroFiniteTeachingMark(2900,1800)).toBeGreaterThan(2);
 expect(electroFiniteTeachingMark(7680,4320)).toBe(2.5);
});
