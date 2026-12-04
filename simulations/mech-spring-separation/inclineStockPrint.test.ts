import {describe,expect,it} from 'vitest';
import {resolvePluginParams,type DiagramPrimitive} from '@physforge/sim-sdk';
import {springDiagram} from './diagram.js';
import {createInitialState,stepSpringSeparation} from './engine.js';
import {mechSpringSeparationPlugin as plugin} from './plugin.js';
import {springSepPresets} from './presets.js';

const target='incline-spring-sep',horizontal='horizontal-natural-length-sep';
const get=(id:string)=>resolvePluginParams(plugin.paramSchema,springSepPresets.find(p=>p.id===id)!.params);
const marks=new Set(['m₁','m₂','F弹','F₁₂','F₂₁']);
function geometry(ink:readonly DiagramPrimitive[]):DiagramPrimitive[]{
  return ink.flatMap((q):DiagramPrimitive[]=>{
    if((q.kind==='text'||q.kind==='mathLabel')&&marks.has(q.text))return [];
    if(q.kind==='arrow'&&q.label&&marks.has(q.label)){
      const {label:_,...arrow}=q;
      return [arrow];
    }
    return [q];
  });
}

describe('M08 exact incline worksheet caption clearance',()=>{
  it('leaves the inclined blocks, force vectors and every other annotation exact',()=>{
    const p=get(target),s=createInitialState(p),old=springDiagram(s,p);
    const original=old.items.map(q=>q.primitive),now=plugin.exportDiagramIR!(s,p);
    expect(now.viewBox).toEqual(old.bounds);
    expect(geometry(now.primitives)).toEqual(geometry(original));
    const q=now.primitives.flatMap(d=>d.kind==='text'||d.kind==='mathLabel'?marks.has(d.text)?[d.text]:[]:[]);
    expect(q).toEqual(['m₁','m₂','F弹','F₂₁','F₁₂']);
    const first=now.primitives.filter(p=>p.kind==='text'&&(p.text==='m₁'||p.text==='m₂'));
    const previous=original.filter(p=>p.kind==='text'&&(p.text==='m₁'||p.text==='m₂'));
    expect(first).not.toEqual(previous);
  });
  it('keeps the existing free and frozen-recontact print untouched',()=>{
    const p=get(target),start=createInitialState(p);
    const free=stepSpringSeparation(start,p,.96).nextState;
    const terminal=stepSpringSeparation(start,p,2).nextState;
    expect(free.separated).toBe(true);
    expect(free.terminal).toBeNull();
    expect(terminal.separated).toBe(true);
    expect(terminal.terminal).toBe('recontact');
    for(const s of [free,terminal]){
      const actual=plugin.exportDiagramIR!(s,p),previous=springDiagram(s,p);
      expect(actual.viewBox).toEqual(previous.bounds);
      expect(actual.primitives).toEqual(previous.items.map(q=>q.primitive));
    }
  });
  it('does not change off-force, custom or other model drawings',()=>{
    const incline=get(target),p={...incline,initialComp:1.3};
    const without={showForceLabels:false};
    const s=createInitialState(incline);
    expect(plugin.exportDiagramIR!(s,incline,without).primitives)
      .toEqual(springDiagram(s,incline,without).items.map(q=>q.primitive));
    for(const v of [p,...springSepPresets.filter(q=>q.id!==target&&q.id!==horizontal).map(q=>get(q.id))]){
      const a=createInitialState(v);
      expect(plugin.exportDiagramIR!(a,v).primitives).toEqual(springDiagram(a,v).items.map(q=>q.primitive));
    }
    // Horizontal output is intentionally from its existing separate hook;
    // the dedicated signed stock test and the native byte negative cover it.
  });
});
