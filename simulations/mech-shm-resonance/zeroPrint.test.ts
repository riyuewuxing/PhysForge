import { radToDeg } from '@physforge/physics-core';
import { describe, expect, it } from 'vitest';
import { resolvePluginParams, type DiagramIR } from '@physforge/sim-sdk';
import { computeNaturalOmega, createInitialState, stepShmResonance, type ShmResonanceParams as P, type ShmResonanceState as S } from './engine.js';
import { mechShmResonancePlugin as model } from './plugin.js';

const stock=model.presets.find(x=>x.id==='zero-angle-equilibrium')!;
const params=resolvePluginParams(model.paramSchema,stock.params);
const worksheet=model.exportDiagramIR!;

// Exact structural preimage of the previous M11 worksheet.
// Negative controls intentionally lock the existing behavior, not teach it.
function before(s:S,p:P):DiagramIR{
  const L=p.lengthL,bx=L*Math.sin(s.theta),by=-L*Math.cos(s.theta);
  const q:DiagramIR['primitives'][number][]=[
    {kind:'line',x1:-.6,y1:0,x2:.6,y2:0,strokeWidth:2},
    {kind:'line',x1:0,y1:0,x2:0,y2:-L-.2,dashed:true},
    {kind:'line',x1:0,y1:0,x2:bx,y2:by},
    {kind:'circle',cx:bx,cy:by,r:.1},
    {kind:'arcAngle',cx:0,cy:0,r:Math.min(.35,.35*L),startAngle:-90,
      endAngle:-90+radToDeg(Math.atan2(Math.sin(s.theta),Math.cos(s.theta))),label:'\\theta'},
    {kind:'mathLabel',x:Math.max(1.5,L+.2),y:-.3,text:'L='+L.toFixed(1)+'\\text{m},\\; \\omega_0='+computeNaturalOmega(p).toFixed(2),align:'end'}
  ];
  if(p.mode==='pendulum-compare'){
    const gx=L*Math.sin(s.thetaLinear),gy=-L*Math.cos(s.thetaLinear);
    q.push({kind:'line',x1:0,y1:0,x2:gx,y2:gy,dashed:true},{kind:'circle',cx:gx,cy:gy,r:.08,dashed:true});
  }
  const bound=Math.max(1.8,L+.45);
  return {width:640,height:440,viewBox:{minX:-bound,minY:-Math.max(2.2,L+.45),maxX:bound,maxY:Math.max(.4,by+.25,p.mode==='forced-resonance'?L+.2:.4)},title:'单摆与受迫振动配图',primitives:q};
}

describe('M11 declared stock zero worksheet, no invented period',()=>{
  it('changes two real captions and removes only the empty arc, including after advancing time',()=>{
    const init=createInitialState(params);
    for(const s of [init,stepShmResonance(init,params,1/60).nextState]){
      const legacy=before(s,params),after=worksheet(s,params);
      expect(s.theta).toBe(0);expect(s.omega).toBe(0);expect(s.thetaLinear).toBe(0);
      expect(s.measuredPeriod).toBeNull();expect(s.events).toHaveLength(0);
      expect(after).toEqual({...legacy,primitives:[
        ...legacy.primitives.slice(0,4),
        {kind:'text',x:-.32,y:-.34,text:'θ = 0° · 静止平衡',align:'end'},
        {kind:'text',x:1.5,y:-.3,text:'L = 1.0 m · ω₀ = 3.13 rad/s',align:'end'},
        ...legacy.primitives.slice(6)
      ]});
    }
  });
  it('keeps other stock and custom calibrations on their exact prior path',()=>{
    const known=model.presets.find(x=>x.id==='small-angle-pendulum-reference')!;
    const negatives=model.presets.filter(x=>x.id!==stock.id&&x.id!==known.id&&x.id!=='damped-phase-spiral'&&x.id!=='forced-resonance-peak'&&x.id!=='undamped-resonance').map(x=>resolvePluginParams(model.paramSchema,x.params));
    negatives.push({...resolvePluginParams(model.paramSchema,known.params),driveOmega:3.14});
    const damped=model.presets.find(x=>x.id==='damped-phase-spiral')!;
    // Exact stock damped has its own real-angle proof; a changed gamma still
    // follows this older prototype with the unchanged generic export.
    negatives.push({...resolvePluginParams(model.paramSchema,damped.params),dampingGamma:.30});
    // Forced stock has its own real-angle test; a custom frequency still
    // stays byte-exact with this older prototype.
    const forced=model.presets.find(x=>x.id==='forced-resonance-peak')!;
    negatives.push({...resolvePluginParams(model.paramSchema,forced.params),driveOmega:3.15});
    // The exact singular stock has its own true signed/zero-angle test;
    // the nearby detuned custom print still follows the original bytes.
    const undamped=model.presets.find(x=>x.id==='undamped-resonance')!;
    negatives.push({...resolvePluginParams(model.paramSchema,undamped.params),driveOmega:3.005});
    expect(negatives).toHaveLength(5);
    for(const p of [...negatives,{...params,lengthL:1.1},{...params,initialAngleDeg:1},{...params,gravityG:9.9}]){
      const s=createInitialState(p);
      expect(JSON.stringify(worksheet(s,p))).toBe(JSON.stringify(before(s,p)));
    }
    const perturbed={...createInitialState(params),omega:.01};
    expect(JSON.stringify(worksheet(perturbed,params))).toBe(JSON.stringify(before(perturbed,params)));
  });
});

describe('M11 exact stock small-angle worksheet',()=>{
  it('preserves all rig vectors and both signed angles without a false enlarged arc',()=>{
    const p=resolvePluginParams(model.paramSchema,model.presets.find(x=>x.id==='small-angle-pendulum-reference')!.params);
    let s=createInitialState(p);
    for(let i=0;i<=60;i++){
      if(i===0||i===60){
        const a=worksheet(s,p),prior=before(s,p);
        expect(a.viewBox).toEqual(prior.viewBox);
        expect(a.primitives.filter(q=>q.kind==='line'||q.kind==='circle')).toEqual(prior.primitives.filter(q=>q.kind==='line'||q.kind==='circle'));
        expect(a.primitives.some(q=>q.kind==='arcAngle'||q.kind==='mathLabel')).toBe(false);
        expect(a.primitives).toContainEqual(expect.objectContaining({kind:'text',text:'实线：θ = '+radToDeg(s.theta).toFixed(3)+'°'}));
        expect(a.primitives).toContainEqual(expect.objectContaining({kind:'text',text:'虚线参考：θlin = '+radToDeg(s.thetaLinear).toFixed(3)+'°'}));
        if(i===60)expect(s.theta).toBeLessThan(0);
      }
      s=stepShmResonance(s,p,1/60).nextState;
    }
  });
});
