import {describe,it,expect} from 'vitest';
import {resolvePluginParams,createWorldMapper,type Viewport} from '@physforge/sim-sdk';
import {builderCustomOdeLabPlugin,b5DisplayBounds,fitB5Viewport,b5BoundsFit} from './plugin.js';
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
