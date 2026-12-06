import {describe,expect,it} from 'vitest';
import {resolvePluginParams} from '@physforge/sim-sdk';
import {mechShmResonancePlugin as plugin} from './plugin.js';
import {shmResonancePresets} from './presets.js';
import {createInitialState,stepShmResonance} from './engine.js';
const p=resolvePluginParams(plugin.paramSchema,shmResonancePresets.find(x=>x.id==='damped-phase-spiral')!.params);
const initial=createInitialState(p);
const at=(t:number)=>t===0?initial:stepShmResonance(initial,p,t).nextState;
const print=(t:number)=>plugin.exportDiagramIR!(at(t),p);
describe('M11 exact damped worksheet in actual radians, no solver dependency change',()=>{
  it('has a true support/pivot line, a 45° actual rod, and arc matching both actual rays',()=>{
    const ir=print(0);
    expect(ir.primitives).toContainEqual({kind:'line',x1:0,y1:0,x2:0,y2:-1.2,dashed:true});
    const rod=ir.primitives.flatMap(z=>z.kind==='line'&&z.x2>0&&z.y2<0?[z]:[])[0]!;
    expect(rod.x2).toBeCloseTo(Math.SQRT1_2,12);expect(rod.y2).toBeCloseTo(-Math.SQRT1_2,12);
    const a=ir.primitives.flatMap(z=>z.kind==='arc'?[z]:[])[0]!;
    expect(a.startAngle).toBeCloseTo(-Math.PI/2,12);expect(a.endAngle-a.startAngle).toBeCloseTo(Math.PI/4,12);
    const plain=ir.primitives.flatMap(z=>z.kind==='mathLabel'?[z.text]:[]);
    expect(plain).toEqual(['实际摆角 θ = 45.000°','L = 1.0 m；ω₀ = 3.130 rad/s']);
  });
  it('keeps the tiny nonzero angle tiny and draws the opposite sweep when moving left',()=>{
    for(const t of [33/60,1.05]){
      const s=at(t),r=plugin.exportDiagramIR!(s,p),v=r.primitives.flatMap(z=>z.kind==='arc'?[z]:[])[0]!;
      expect(v.endAngle-v.startAngle).toBeCloseTo(s.theta,12);
      expect(v.startAngle).toBeCloseTo(-Math.PI/2,12);
      if(t<.6){expect(Math.abs(s.theta)).toBeLessThan(.01);expect(Math.abs(s.theta)).toBeGreaterThan(0);}
      else expect(s.theta).toBeLessThan(0);
    }
  });
  it('does not draw a nonzero arc at genuinely zero angle or opt a different calibration into this worksheet',()=>{
    const s={...initial,theta:0},quiet=plugin.exportDiagramIR!(s,p);
    expect(quiet.primitives.some(z=>z.kind==='arc'||z.kind==='arcAngle')).toBe(false);
    const custom={...p,dampingGamma:.3};
    expect(plugin.exportDiagramIR!(createInitialState(custom),custom).primitives.some(z=>z.kind==='arcAngle')).toBe(true);
  });
});
