import {describe,expect,it} from 'vitest';
import {resolvePluginParams,type DiagramPrimitive} from '@physforge/sim-sdk';
import {springCoordinates,springDiagram} from './diagram.js';
import {createInitialState,stepSpringSeparation,computeObservables} from './engine.js';
import {mechSpringSeparationPlugin as plugin} from './plugin.js';
import {springSepPresets} from './presets.js';

const p=resolvePluginParams(plugin.paramSchema,springSepPresets.find(q=>q.id==='spring-zero-tangent')!.params);
const start=createInitialState(p);
const turn=Math.PI/Math.sqrt(10);
const at=(t:number)=>stepSpringSeparation(start,p,t);
const labels=new Set(['m₁','m₂','F弹','F₁₂','F₂₁']);
const withoutCaptions=(rows:readonly DiagramPrimitive[],all=false)=>rows.flatMap<DiagramPrimitive>(q=>{
 if((q.kind==='text'||q.kind==='mathLabel')&&(all||labels.has(q.text)))return [];
 if(q.kind==='arrow'&&q.label&&(all||labels.has(q.label))){const {label:_,...geometry}=q;return [geometry];}
 return [q];
});
describe('M08 exact tangent: mathematical zero still coupled, visible near-turn data are not exact zero',()=>{
  it('holds contact at mathematical t* and on both sides, with no finite positive gap or fictitious halt',()=>{
    const delta=1/60, before=at(turn-delta), edge=at(turn), after=at(turn+delta);
    for(const result of [before,edge,after]){
      const s=result.nextState,o=computeObservables(s,p);
      expect(result.events).toEqual([]);
      expect(result.halt).not.toBe(true);
      expect(s.release).toBeNull();expect(s.separated).toBe(false);expect(s.terminal).toBeNull();
      expect(s.s1).toBe(s.s2);expect(o.gap).toBe(0);expect(o.relativeVelocity).toBe(0);
      expect(Math.abs(o.energy!)).toBeLessThan(1e-8);
    }
    expect(before.nextState.v1).toBeGreaterThan(0);
    expect(after.nextState.v1).toBeLessThan(0);
    expect(Math.abs(edge.nextState.normalForceN)).toBeLessThan(1e-11);
    expect(Math.abs(edge.nextState.v1)).toBeLessThan(1e-12);
    expect(computeObservables(edge.nextState,p).a1).toBeCloseTo(-4.9,11);
    expect(before.nextState.normalForceN).toBeGreaterThan(0);
    expect(after.nextState.normalForceN).toBeGreaterThan(0);
  });
  it('folds exact stock substitutions without substituting the theoretical zero for the true sampled positive force',()=>{
    for(const t of [0,59/60,1,74/60]){
      const s=at(t).nextState,o=computeObservables(s,p);
      const q=plugin.formatFormulas!(s,p).find(v=>v.id==='contact')!;const live=q.substitutedLatex!;
      expect(live.split('\\\\')).toHaveLength(4);
      expect(live).toContain('F_N='+s.normalForceN.toFixed(3));
      expect(live).toContain('a_2='+o.a2!.toFixed(3)+'\\,\\mathrm{m/s^2}');
      expect(live).toContain('共同运动');
      expect(live).not.toContain('分离');
      expect(live).toContain('d=0.000');
    }
    expect(at(1).nextState.normalForceN).toBeCloseTo(.0020964857826,12);
  });
  it('moves only labels on the initial worksheet and keeps angled bodies and arrows byte-exact at world scale',()=>{
    const old=springDiagram(start,p),actual=plugin.exportDiagramIR!(start,p);
    expect(actual.viewBox).toEqual(old.bounds);
    expect(withoutCaptions(actual.primitives)).toEqual(withoutCaptions(old.items.map(q=>q.primitive)));
    expect(actual.primitives.flatMap(q=>q.kind==='mathLabel'?[q.text]:[])).toEqual(['F弹','F₂₁','F₁₂']);
    const arrow=old.items.flatMap(q=>q.primitive.kind==='arrow'&&q.primitive.label==='F₁₂'?[q.primitive]:[])[0]!;
    const contact=actual.primitives.flatMap(q=>q.kind==='mathLabel'&&q.text==='F₁₂'?[q]:[])[0]!;
    const delta=springCoordinates(p).point(.12,.16);
    expect(contact.x-arrow.x2).toBeCloseTo(delta.x,12);
    expect(contact.y-arrow.y2).toBeCloseTo(delta.y,12);
  });
  it('puts true nonzero near-turn force, true sign and distinct theoretical equality in a geometry-free lane',()=>{
    const s=at(1).nextState,original=springDiagram(s,p),actual=plugin.exportDiagramIR!(s,p);
    expect(withoutCaptions(actual.primitives,true)).toEqual(withoutCaptions(original.items.map(q=>q.primitive),true));
    expect(actual.viewBox).toEqual({...original.bounds,maxX:original.bounds.maxX+3.42});
    const lane=actual.primitives.flatMap(q=>q.kind==='mathLabel'?[q]:[]);
    expect(lane).toHaveLength(8);expect(lane.every(q=>q.x>original.bounds.maxX)).toBe(true);
    expect(lane[3]?.text).toContain('Fₙ=0.002096 N（此帧非零）');
    expect(lane[4]?.text).toContain('v₁=v₂=-0.032 m/s');
    expect(lane[5]?.text).toContain('t*=0.993459 s：v=0、Fₙ=0，不脱离');
    expect(lane[7]?.text).toContain('箭尖只示方向');
    const quiet={showForceLabels:false};
    expect(plugin.exportDiagramIR!(s,p,quiet).primitives).toEqual(springDiagram(s,p,quiet).items.map(q=>q.primitive));
  });
  it('leaves the regular moving worksheet and changed calibration on the original paths',()=>{
    const s=at(1.22).nextState;
    expect(plugin.exportDiagramIR!(s,p).primitives).toEqual(springDiagram(s,p).items.map(q=>q.primitive));
    const custom={...p,initialComp:.97},a=createInitialState(custom);
    expect(plugin.exportDiagramIR!(a,custom).primitives).toEqual(springDiagram(a,custom).items.map(q=>q.primitive));
    expect(plugin.formatFormulas!(a,custom).find(q=>q.id==='contact')?.substitutedLatex).toMatch(/F_N=.*\\quad a_1=/);
  });
});
