import { describe, expect, it } from 'vitest';
import type { ControlHandle, Viewport } from './index.js';
import { pickControlHandle } from './controlHandles.js';
import { worldToScreen } from './visualKit.js';

// Captured R151 disconnected canvas: 1 m/s drawn over 0.18s, inside the 22px touch radius of y0.
const viewport:Viewport={width:1100,height:583,dpr:1,scale:.85,offsetX:0,offsetY:0};
const from={x:-1.2,y:.5},to={x:-1.02,y:.5},g='initial-particle';
const point:ControlHandle={id:'position',label:'position',handleKind:'point',position:from,requiredLayer:'particle',
  nearestAnchorGroup:g,onDrag:()=>({startY:.7})};
const arrow:ControlHandle={id:'velocity',label:'velocity',handleKind:'vector',position:to,origin:from,
  requiredLayer:'particle',nearestAnchorGroup:g,hitSegment:{from,to},onDrag:()=>({v0x:1.8,v0y:1})};
const at=(x:number,y:number)=>worldToScreen(x,y,viewport),layers=new Set(['particle']),radius=()=>22;
describe('opt-in overlapping named anchor groups',()=>{
  it('selects the painted arrow endpoint over the nearby starting ordinate at the measured touch scale',()=>{
    expect(Math.hypot(at(from.x,from.y).x-at(to.x,to.y).x,at(from.x,from.y).y-at(to.x,to.y).y)).toBeLessThan(radius());
    expect(pickControlHandle([point,arrow],viewport,at(to.x,to.y),layers,radius)).toBe(arrow);
    expect(pickControlHandle([point,arrow],viewport,at(from.x,from.y),layers,radius)).toBe(point);
  });
  it('keeps unrelated legacy anchor order and does not resurrect a hidden grouped anchor',()=>{
    const legacy:ControlHandle={...point,id:'legacy',nearestAnchorGroup:undefined};
    expect(pickControlHandle([legacy,arrow],viewport,at(to.x,to.y),layers,radius)).toBe(legacy);
    expect(pickControlHandle([point,arrow],viewport,at(to.x,to.y),new Set<string>(),radius)).toBeUndefined();
  });
  it('does not promote a sibling whose own allowed radius has been exceeded',()=>{
    const there=at(to.x-.01,to.y);
    expect(pickControlHandle([point,arrow],viewport,there,layers,h=>h===arrow?0:22)).toBe(point);
  });
});
