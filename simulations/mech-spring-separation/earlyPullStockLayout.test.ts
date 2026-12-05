import {describe,expect,it} from 'vitest';
import {resolvePluginParams,type DiagramPrimitive} from '@physforge/sim-sdk';
import {springDiagram} from './diagram.js';
import {createInitialState,stepSpringSeparation,computeObservables} from './engine.js';
import {mechSpringSeparationPlugin as plugin} from './plugin.js';
import {springSepPresets} from './presets.js';

const selected=springSepPresets.find(row=>row.id==='external-pull-early-sep')!;
const p=resolvePluginParams(plugin.paramSchema,selected.params);
const initial=createInitialState(p);
const real=(t:number)=>stepSpringSeparation(initial,p,t).nextState;
const movable=new Set(['m₁','m₂','F弹','F外','F₁₂','F₂₁']);
const withoutQualifiedCaptions=(ink:readonly DiagramPrimitive[])=>ink.flatMap<DiagramPrimitive>(q=>{
  if((q.kind==='text'||q.kind==='mathLabel')&&(movable.has(q.text)||q.text.startsWith('间隙 ')))return [];
  if(q.kind==='arrow'&&q.label&&movable.has(q.label)){const {label:_,...geometry}=q;return [geometry];}
  return [q];
});
describe('M08 exact external-pull early departure local formula and actual print geometry',()=>{
  it('only folds layout and keeps the signed forces, accelerations and small positive gap',()=>{
    const rows=[initial,real(.35),real(22/60),real(.75)].map(s=>plugin.formatFormulas!(s,p).find(v=>v.id==='contact')!.substitutedLatex!);
    for(const v of rows){
      expect(v.split('\\\\')).toHaveLength(4);
      expect(v).toContain('\\mathrm{m/s^2}');
    }
    expect(rows[0]).toContain('F_N=16.000');
    expect(rows[1]).toContain('F_N=0.531');
    expect(rows[2]).toContain('F_N=0.000');
    expect(rows[2]).toContain('a_1=4.792,\\;a_2=6.000');
    expect(rows[2]).toContain('d=2.01\\times 10^{-5}');
    expect(rows[3]).toContain('a_1=-21.589,\\;a_2=6.000');
  });
  it('moves only stock initial glyphs while maintaining genuine co-directed shafts and all true positions',()=>{
    const ref=springDiagram(initial,p),diagram=plugin.exportDiagramIR!(initial,p);
    expect(diagram.viewBox).toEqual(ref.bounds);
    expect(withoutQualifiedCaptions(diagram.primitives)).toEqual(withoutQualifiedCaptions(ref.items.map(q=>q.primitive)));
    expect(diagram.primitives.flatMap(q=>q.kind==='mathLabel'?[q.text]:[])).toEqual(['F弹','F外','F₂₁','F₁₂']);
    for(const id of ['m₁','m₂']){
      const a=ref.items.map(x=>x.primitive).find(x=>x.kind==='text'&&x.text===id);
      const b=diagram.primitives.find(x=>x.kind==='text'&&x.text===id);
      if(a?.kind!=='text'||b?.kind!=='text')throw Error(id);
      expect(b).toEqual({...a,x:a.x-.09,y:a.y+.042});
    }
    const noForce={showForceLabels:false};
    expect(plugin.exportDiagramIR!(initial,p,noForce).primitives).toEqual(springDiagram(initial,p,noForce).items.map(q=>q.primitive));
  });
  it('keeps true microscopic spacing in the first separated compressed section, even without forces',()=>{
    const currently=real(22/60);
    expect(currently.separated).toBe(true);expect(currently.s1).toBeLessThan(0);expect(currently.normalForceN).toBe(0);
    expect(computeObservables(currently,p).gap).toBeCloseTo(2.006007908101411e-5,15);
    for(const options of [{showForceLabels:true},{showForceLabels:false}]){
      const prototype=springDiagram(currently,p,options),diagram=plugin.exportDiagramIR!(currently,p,options);
      expect(diagram.viewBox).toEqual(prototype.bounds);
      const baseline=prototype.items.map(q=>q.primitive);
      const ref0=baseline.find(q=>q.kind==='text'&&q.text==='s=0（弹簧原长）');
      const ref1=diagram.primitives.find(q=>q.kind==='text'&&q.text==='s=0（弹簧原长）');
      if(ref0?.kind!=='text'||ref1?.kind!=='text')throw Error('missing natural length label');
      expect(ref1).toEqual({...ref0,x:ref0.x-.09,y:ref0.y-.06});
      const normalize=diagram.primitives.map(q=>q===ref1?ref0:q);
      expect(withoutQualifiedCaptions(normalize)).toEqual(withoutQualifiedCaptions(baseline));
      expect(diagram.primitives).toContainEqual(expect.objectContaining({kind:'text',text:'间隙 2.01×10⁻⁵ m'}));
      expect(diagram.primitives.some(q=>q.kind==='text'&&q.text==='间隙 0.000 m')).toBe(false);
    }
  });
  it('leaves late free, moving coupled, and custom pull worksheets and nonstock equations untouched',()=>{
    for(const state of [real(.35),real(.4166666666666667),real(1.65),real(2)]){
      const print=plugin.exportDiagramIR!(state,p),original=springDiagram(state,p);
      expect(print.primitives).toEqual(original.items.map(q=>q.primitive));
    }
    const p14={...p,externalForce:14},s=createInitialState(p14);
    expect(plugin.exportDiagramIR!(s,p14).primitives).toEqual(springDiagram(s,p14).items.map(x=>x.primitive));
    expect(plugin.formatFormulas!(s,p14).find(q=>q.id==='contact')?.substitutedLatex).toMatch(/F_N=.*\\quad a_1=/);
  });
});
