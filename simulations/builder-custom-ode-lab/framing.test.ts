import {describe,it,expect} from 'vitest';
import {resolvePluginParams,createWorldMapper,type Viewport} from '@physforge/sim-sdk';
import {builderCustomOdeLabPlugin,b5DisplayBounds,b5ChartBounds,b5ChartPoint,b5ChartOrdinateScale,fitB5Viewport,b5BoundsFit} from './plugin.js';
import {createInitialState,type CustomOdeParams} from './engine.js';
describe('B5 real retained trajectory framing',()=>{
 it('includes the true exterior ellipse and late sampled positions',()=>{
  const p=resolvePluginParams<CustomOdeParams>(builderCustomOdeLabPlugin.paramSchema,{template:'kepler-2d',stiffness:6,initialPos:1.4,initialVel:1.7});
  const v:Viewport={width:972,height:509,dpr:1,scale:1,offsetX:0,offsetY:0};
  const safe={left:20,right:740,top:20,bottom:355},s=createInitialState(p),b=b5DisplayBounds(p,s);
  const r2=2*(-p.stiffness/(2*(.5*p.initialVel**2-p.stiffness/p.initialPos)))-p.initialPos;
  expect(r2).toBeGreaterThan(.2);expect(b.minX).toBeLessThan(-r2);expect(b.maxX).toBeGreaterThan(p.initialPos);
  const late={...s,x:40,y:8,trail:[...s.trail,{x:40,y:8},{x:-9,y:-6}]};
  const q=fitB5Viewport(p,late,v,safe)!;expect(b5BoundsFit(p,late,q,safe)).toBe(true);
  const m=createWorldMapper(q);expect(m.toX(40)).toBeLessThan(safe.right);expect(m.toY(8)).toBeGreaterThan(safe.top);
 });
});

describe('B5 dimensionally explicit phase chart',()=>{
 const make=(template:CustomOdeParams['template'])=>resolvePluginParams<CustomOdeParams>(builderCustomOdeLabPlugin.paramSchema,{template,mass:1,stiffness:16,initialPos:1.5,initialVel:0,driveAmp:0,damping:0});
 const v:Viewport={width:972,height:509,dpr:1,scale:1,offsetX:0,offsetY:0},safe={left:20,right:740,top:20,bottom:355};
 it('uses separate physical axis scales without changing the original stored values',()=>{
  const p=make('harmonic-custom'),state=createInitialState(p);
  expect(b5ChartOrdinateScale(p)).toBe(4);
  const raw=b5DisplayBounds(p,state),chart=b5ChartBounds(p,state);
  expect(raw.maxY).toBeCloseTo(4*raw.maxX,10);
  expect(chart.maxX).toBeCloseTo(chart.maxY,10);
  const fit=fitB5Viewport(p,state,v,safe)!;
  expect(b5BoundsFit(p,state,fit,safe)).toBe(true);
  const m=createWorldMapper(fit);
  expect(m.toX(1.5)-m.toX(0)).toBeCloseTo(m.toY(0)-m.toY(b5ChartPoint(p,0,6).y),10);
  expect(m.toX(1.5)-m.toX(-1.5)).toBeGreaterThan(250);
  const late={...state,x:12,y:-40,vx:-40,trail:[...state.trail,{x:12,y:-40}]};
  const q=fitB5Viewport(p,late,v,safe)!;
  expect(b5BoundsFit(p,late,q,safe)).toBe(true);
  expect(b5ChartBounds(p,late).minY).toBe(-10);
  expect(late.trail.at(-1)).toEqual({x:12,y:-40});
  const ir=builderCustomOdeLabPlugin.exportDiagramIR!(late,p);
  expect(ir.primitives).toContainEqual({kind:'trajectory',points:[{x:1.5,y:0},{x:12,y:-10}]});
  expect(ir.primitives).toContainEqual({kind:'circle',cx:12,cy:-10,r:.08,fill:true});
 });
 it('keeps spatial Kepler geometry isotropic and leaves all other templates invertible',()=>{
  for(const mode of ['custom-expr','lagrangian-pendulum','kepler-2d'] as const){
   const p=make(mode),z=b5ChartPoint(p,1.2,2.4);
   expect(z.x).toBe(1.2);
   expect(z.y*b5ChartOrdinateScale(p)).toBeCloseTo(2.4,12);
   if(mode==='kepler-2d'){expect(z.y).toBe(2.4);expect(b5ChartBounds(p)).toEqual(b5DisplayBounds(p));}
  }
 });
});
