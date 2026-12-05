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
  it('keeps moving free-phase print and preserves all strokes in the terminal reading-lane view',()=>{
    const p=get(target),start=createInitialState(p);
    const free=stepSpringSeparation(start,p,.96).nextState;
    const terminal=stepSpringSeparation(start,p,2).nextState;
    expect(free.separated).toBe(true);
    expect(free.terminal).toBeNull();
    expect(terminal.terminal).toBe('recontact');
    const before=springDiagram(free,p);
    expect(plugin.exportDiagramIR!(free,p).viewBox).toEqual(before.bounds);
    expect(plugin.exportDiagramIR!(free,p).primitives).toEqual(before.items.map(q=>q.primitive));
    const physical=(items:readonly DiagramPrimitive[])=>items.flatMap<DiagramPrimitive>(q=>{
      if(q.kind==='text'||q.kind==='mathLabel')return [];
      if(q.kind==='arrow'){const {label:_caption,...geometry}=q;return [geometry];}
      return [q];
    });
    const old=springDiagram(terminal,p),now=plugin.exportDiagramIR!(terminal,p);
    expect(physical(now.primitives)).toEqual(physical(old.items.map(q=>q.primitive)));
    expect(now.viewBox.minX).toBe(old.bounds.minX);expect(now.viewBox.minY).toBe(old.bounds.minY);expect(now.viewBox.maxY).toBe(old.bounds.maxY);
    const labels=now.primitives.flatMap(q=>q.kind==='mathLabel'?[q]:[]);
    expect(labels).toHaveLength(8);expect(labels.every(q=>q.x>old.bounds.maxX)).toBe(true);
    expect(labels[4]?.text).toContain('v₁=+2.238，v₂=-2.438');
    const opt={showForceLabels:false};
    expect(plugin.exportDiagramIR!(terminal,p,opt).primitives).toEqual(springDiagram(terminal,p,opt).items.map(q=>q.primitive));
  });
  it('does not change off-force, custom or other model drawings',()=>{
    const incline=get(target),p={...incline,initialComp:1.3};
    const without={showForceLabels:false};
    const s=createInitialState(incline);
    expect(plugin.exportDiagramIR!(s,incline,without).primitives)
      .toEqual(springDiagram(s,incline,without).items.map(q=>q.primitive));
    for(const v of [p,...springSepPresets.filter(q=>q.id!==target&&q.id!==horizontal&&q.id!=='spring-recontact'&&q.id!=='external-pull-early-sep'&&q.id!=='spring-zero-tangent'&&q.id!=='spring-initial-release').map(q=>get(q.id))]){
      const a=createInitialState(v);
      expect(plugin.exportDiagramIR!(a,v).primitives).toEqual(springDiagram(a,v).items.map(q=>q.primitive));
    }
    // Horizontal output is intentionally from its existing separate hook;
    // its signed stock test still covers it. The newly intentional recontact
    // and early-pull/zero-tangent/initial-release changes have their own
    // stricter tests and byte-level negatives for every other stock.
  });
});
