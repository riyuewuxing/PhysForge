import { describe,it,expect } from 'vitest';
import { PENDULUM_CARD } from './diagramGeometry.js';
import { LEGIBLE_CARD_WIDTH, fitPendulumBobStudio, type BobRect, type BobStudioInput } from './bobStudioFit.js';

const L=1.2,Q=Math.PI/3,e=1e-6;
const rect=(left:number,top:number,right:number,bottom:number):BobRect=>({left,top,right,bottom});
const make=(width:number,height:number,right:number,scopeY:number,scopeX:number):BobStudioInput=>({
  // Viewport coordinates are local to the visible Studio canvas. The usual
  // 1px stage border is not additional usable screen space.
  host:{visible:rect(0,0,width-1,height-1),obstacles:[
    {id:'right-control-panel',...rect(right,21,right+272,height-13)},
    {id:'floating-scope-dock',...rect(scopeX,scopeY,scopeX+410,height-13)},
    {id:'stage-tool-dock',...rect(12,height-72,200.421875,height-14)}
  ]},
  base:{x:.44*width,y:.21*height,ppm:.22*Math.min(width,height)},
  length:L,release:Q,ink:{left:80.912094,right:80.912094,above:28,lockRight:240.1}
});
const recorded=make(1232,672,947,513,410);
const compactHost=make(976,528,691,369,282);
const tallHost=make(976,720,691,561,282);
const disjoint=(a:BobRect,b:BobRect)=>Math.max(b.left-a.right,a.left-b.right,b.top-a.bottom,a.top-b.bottom);
function sampleRig(input:BobStudioInput){
  const plan=fitPendulumBobStudio(input);
  expect(plan.status).toBe('FIT');expect(plan.rig).not.toBeNull();expect(plan.card).not.toBeNull();
  const {x,y,ppm,rig}=plan,R=L*ppm,card=plan.card!,a=input.ink;
  const bound=rig!, check=(b:BobRect)=>{
    expect(b.left).toBeGreaterThanOrEqual(bound.left-e);expect(b.right).toBeLessThanOrEqual(bound.right+e);
    expect(b.top).toBeGreaterThanOrEqual(bound.top-e);expect(b.bottom).toBeLessThanOrEqual(bound.bottom+e);
    expect(disjoint(b,card.rect)).toBeGreaterThanOrEqual(12-e);
    expect(disjoint(b,rect(12,10,a.lockRight,32))).toBeGreaterThanOrEqual(8-e);
    for(const o of input.host.obstacles)expect(disjoint(b,o)).toBeGreaterThanOrEqual(12-e);
  };
  for(let t=-6;t<=6;t++){
    const theta=Q*t/6,px=x-R*Math.sin(theta),py=y-R*Math.cos(theta);
    // The renderer and handle mapper share one pre-reference camera basis.
    // The engine's signed frame shift leaves the true bob at exactly x,y.
    expect(px+R*Math.sin(theta)).toBeCloseTo(x,10);
    expect(py+R*Math.cos(theta)).toBeCloseTo(y,10);
    expect(Math.hypot(px-x,py-y)).toBeCloseTo(R,10);
    check(rect(px-a.left,py-a.above,px+a.right,py-13));
    check(rect(px-.324*ppm-2,py-6,px+.324*ppm+2,py+R+.18*ppm+2));
    for(let j=-6;j<=6;j++){
      const linear=Q*j/6,gx=px+R*Math.sin(linear),gy=py+R*Math.cos(linear),r=Math.max(4,.08*ppm)+2;
      check(rect(gx-r,gy-r,gx+r,gy+r));
    }
  }
  return plan;
}
describe('M11 static Bob-follow Studio viewport planner',()=>{
  it('recovers actual 1280 top clipping without changing anchor x, world ppm or the proven left card',()=>{
    // The pre-fix real 1280 anchor put the minimum pivot at -36.288
    // CSS px within Canvas (run 47279017353 actual frame confirms clip).
    expect(recorded.base.y-L*recorded.base.ppm).toBeCloseTo(-36.288,9);
    const plan=sampleRig(recorded),c=plan.card!;
    expect(plan.ppm).toBeCloseTo(recorded.base.ppm,9);expect(plan.x).toBeCloseTo(recorded.base.x,9);
    expect(plan.y-L*plan.ppm-recorded.ink.above).toBeCloseTo(12,9);
    expect(plan.y-recorded.base.y).toBeCloseTo(76.288,9);
    expect(c.lane).toBe('left');expect(c.rect).toEqual(expect.objectContaining({left:12,top:72}));
    expect(c.rect.right).toBeCloseTo(198.2784,6);expect(c.clearance).toBeCloseTo(20.69473033,6);
  });
  it('retains an at-least-9.3px reference card below the rig in the measured compact landscape host',()=>{
    // Measured 1024x576 Studio exit host. The native 60° compact follow
    // run is deliberately pending; this is the bounded planning witness.
    const p=sampleRig(compactHost);
    expect(p.ppm).toBeCloseTo(compactHost.base.ppm,9);
    expect(p.x).toBeLessThan(compactHost.base.x);
    expect(p.y-L*p.ppm-compactHost.ink.above).toBeCloseTo(12,9);
    expect(p.card!.lane).toBe('below');
    expect(p.card!.rect.top-p.rig!.bottom).toBeCloseTo(12,9);
    expect((p.card!.rect.right-p.card!.rect.left)/PENDULUM_CARD.width*12).toBeGreaterThanOrEqual(9.3-e);
  });
  it('tall compact fits only with small uniform zoom and the lock-badge ink bound; no phase-dependent reframe',()=>{
    // Nominal taller host using the compact side widths. Not a claimed native capture.
    const p=sampleRig(tallHost);
    expect(p.ppm/tallHost.base.ppm).toBeGreaterThan(.95);
    expect(p.ppm/tallHost.base.ppm).toBeLessThan(1);
    expect(p.y-(p.ppm*L+tallHost.ink.above)).toBeGreaterThan(25);
    expect(p.card!.lane).toBe('below');
    expect(fitPendulumBobStudio(tallHost)).toEqual(p);
  });
  it('reports a genuinely tighter host as nonfit without claiming a zoomed-away or hidden readout passed',()=>{
    const tight=make(640,400,350,237,233),p=fitPendulumBobStudio(tight);
    expect(p.status).toBe('HOLD_NO_RIG_AND_CARD_LANE');expect(p.rig).toBeNull();
    expect(p.ppm).toBe(tight.base.ppm);expect(p.x).toBe(tight.base.x);expect(p.y).toBe(tight.base.y);
    expect(p.card!.lane).toBe('hold');
    expect(p.card!.rect.right-p.card!.rect.left).toBeCloseTo(LEGIBLE_CARD_WIDTH,7);
  });
});
