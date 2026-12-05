import {describe,expect,it} from 'vitest';
import {resolvePluginParams,type DiagramPrimitive} from '@physforge/sim-sdk';
import {springDiagram,springForceVectors} from './diagram.js';
import {createInitialState,stepSpringSeparation,computeObservables} from './engine.js';
import {mechSpringSeparationPlugin as plugin} from './plugin.js';
import {springSepPresets} from './presets.js';

const p=resolvePluginParams(plugin.paramSchema,springSepPresets.find(q=>q.id==='spring-initial-release')!.params);
const initial=createInitialState(p);
const at=(t:number)=>t===0?initial:stepSpringSeparation(initial,p,t).nextState;
const format=(s=initial)=>plugin.formatFormulas!(s,p).find(q=>q.id==='contact')!.substitutedLatex!;
const withoutCaptions=(ps:readonly DiagramPrimitive[])=>ps.flatMap<DiagramPrimitive>(q=>{
  if(q.kind==='text'||q.kind==='mathLabel')return [];
  if(q.kind==='arrow'){const {label:_,...geometry}=q;return [geometry];}
  return [q];
});
const labels=(ps:readonly DiagramPrimitive[])=>ps.flatMap(q=>q.kind==='mathLabel'?[q]:[]);

describe('M08 stock initially infeasible contact: local math and worksheet preserve unilateral motion',()=>{
  it('represents constraint -2 N as hypothetical, with true zero force and a separately readable acceleration unit',()=>{
    expect(initial.events).toHaveLength(1);
    expect(initial.events[0]!.time).toBe(0);
    expect(initial.events[0]!.metrics).toMatchObject({requiredNormalForce:-2,normalForceAtSep:0});
    const i=format(),later=format(at(1/60));
    expect(i.split('\\\\')).toHaveLength(5);
    expect(i).toContain('F_N=0.000\\,\\mathrm N');
    expect(i).toContain('a_1=7.100,\\;a_2=10.100\\,\\mathrm{m/s^2}');
    expect(i).toContain('若仍接触：}\\,F_{N,\\mathrm{req}}(0)=-2.000');
    expect(later.split('\\\\')).toHaveLength(4);
    expect(later).toContain('d=4.17\\times 10^{-4}\\,\\mathrm m');
    expect(later).not.toContain('req');
  });
  it('preserves strokes, directions, two dashed landmarks and actual dynamic magnitudes in initial/free native output data',()=>{
    for(const t of [0,1/60,17/60,1.2166666666666667,3]){
      const s=at(t),o=computeObservables(s,p);
      const old=springDiagram(s,p),out=plugin.exportDiagramIR!(s,p);
      expect(withoutCaptions(out.primitives)).toEqual(withoutCaptions(old.items.map(x=>x.primitive)));
      expect(out.primitives.some(q=>q.kind==='text'&&q.text==='分离 0.000 s')).toBe(true);
      expect(out.primitives.some(q=>q.kind==='text'&&q.text==='s=0（弹簧原长）')).toBe(true);
      expect(springForceVectors(s,p).filter(r=>r.id.startsWith('contact-'))).toEqual([]);
      expect(s.normalForceN).toBe(0);expect(s.terminal).toBeNull();
      expect(out.viewBox.maxX).toBeGreaterThan(old.bounds.maxX);
      const lane=labels(out.primitives);expect(lane).toHaveLength(8);
      expect(lane.every(q=>q.x>old.bounds.maxX)).toBe(true);
      expect(lane[3]!.text).toContain('实际块间力 Fₙ=0.000 N');
      expect(lane[4]!.text).toContain('所需 Fₙ,req=-2.000 N（不可行）');
      if(t>=17/60)expect(lane[2]!.text).toContain('d='+o.gap!.toFixed(3)+' m');
      const quiet={showForceLabels:false};
      expect(plugin.exportDiagramIR!(s,p,quiet).primitives).toEqual(springDiagram(s,p,quiet).items.map(x=>x.primitive));
    }
    expect(labels(plugin.exportDiagramIR!(at(1/60),p).primitives)[2]!.text).toContain('4.17×10^-4 m');
  });
  it('moves only the natural-length caption away from m₂ gravity at first contact and keeps the clear free-frame anchor',()=>{
    for(const t of [0,1/60,17/60]){
      const s=at(t),proto=springDiagram(s,p).items.map(v=>v.primitive);
      const caption=(pr:readonly DiagramPrimitive[])=>pr.flatMap(q=>q.kind==='text'&&q.text==='s=0（弹簧原长）'?[q]:[])[0]!;
      const before=caption(proto),after=caption(plugin.exportDiagramIR!(s,p).primitives);
      const arrow=proto.flatMap(q=>q.kind==='arrow'&&q.label==='m₂g'?[q]:[])[0]!;
      expect(after.x).toEqual(before.x);
      if(t<17/60){
        expect(after.y).toBeCloseTo(arrow.y2-.128,12);expect(after.y).toBeLessThan(before.y);
      }else expect(after).toEqual(before);
    }
  });
  it('matches the independent free motion, never inventing recollision, attraction, or an end of the classroom model',()=>{
    const w=Math.sqrt(30);
    for(const t of [1/240,1/60,.52,1.217,3,8]){
      const s=at(t),o=computeObservables(s,p);
      const x1=-.4+(7.1/30)*(1-Math.cos(w*t)),x2=-.4+5.05*t*t;
      expect(s.s1).toBeCloseTo(x1,11);expect(s.s2).toBeCloseTo(x2,11);expect(o.gap).toBeGreaterThan(0);
      expect(o.relativeVelocity).toBeGreaterThan(0);expect(o.a2!-o.a1!).toBeGreaterThanOrEqual(3-1e-10);
      expect(o.energy!-s.externalWork).toBeCloseTo(-3.48,10);expect(s.separated).toBe(true);expect(s.terminal).toBeNull();
      expect(s.events).toHaveLength(1);
    }
  });
});
