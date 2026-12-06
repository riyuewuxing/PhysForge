import { describe, expect, it } from 'vitest';
import { resolvePluginParams, type DiagramPrimitive } from '@physforge/sim-sdk';
import { createInitialState, type EquilibriumParams } from './engine.js';
import { equilibriumGeometry, mechDynamicEquilibriumPlugin as plugin } from './plugin.js';
import { equilibriumPresets } from './presets.js';

const active='active-pulley-symmetry';
const stock=(id:string)=>resolvePluginParams(plugin.paramSchema,equilibriumPresets.find(p=>p.id===id)!.params);
type Arrow=Extract<DiagramPrimitive,{kind:'arrow'}>;
type Label=Extract<DiagramPrimitive,{kind:'mathLabel'}>;
const arrows=(draw:readonly DiagramPrimitive[])=>draw.filter((d):d is Arrow=>d.kind==='arrow');
const labels=(draw:readonly DiagramPrimitive[])=>draw.filter((d):d is Label=>d.kind==='mathLabel');
const vector=({label:_,...a}:Arrow)=>a;

describe('M02 active-pulley worksheet labels',()=>{
  it('moves just the two real rope-side tension captions and never alters the geometry',()=>{
    const p=stock(active);
    // Include the initial 45° and the angular extremes of the stock
    // parameterized sweep. Only the stock live state changes, not p.
    for(let angle=10;angle<=85;angle++){
      const s=createInitialState({...p,sweepAngleDeg:angle});
      const g=equilibriumGeometry(s);
      const out=plugin.exportDiagramIR!(s,p).primitives, a=arrows(out), lab=labels(out);
      expect(a).toHaveLength(6);
      expect(lab).toHaveLength(2);
      expect(a.map(vector)).toEqual([...g.arrows,...g.triangle].map(q=>({
        kind:'arrow',x1:q.from.x,y1:q.from.y,x2:q.to.x,y2:q.to.y
      })));
      expect(a.slice(0,2).map(q=>q.label)).toEqual([undefined,undefined]);
      expect(a.slice(2).map(q=>q.label)).toEqual([...g.arrows,...g.triangle].slice(2)
        .map(q=>q.label+'='+q.force.mag.toFixed(2)+'N'));
      expect(lab.map(q=>q.text)).toEqual(['T₁='+s.force1.mag.toFixed(2)+'N','T₂='+s.force2.mag.toFixed(2)+'N']);
      expect(lab.map(q=>q.align)).toEqual(['end','start']);
      expect(s.force1.mag).toEqual(s.force2.mag);
      // In a 900×860 paper at 120px/world unit, bound the inner/top
      // ink by a generous 3px anchor overhang and 16px ascent. For
      // every angle that corner remains strictly on the outboard side.
      for(const [i,q] of lab.entries()){
        const d=a[i]!, dx=d.x2-d.x1,dy=d.y2-d.y1, sign=i===0?-1:1;
        const rx=q.x-sign*(3/120)-d.x1,ry=q.y+16/120-d.y1;
        const clearance=sign*(dy*rx-dx*ry)/Math.hypot(dx,dy);
        expect(clearance*120).toBeGreaterThan(5);
      }
    }
  });

  it('leaves customized active pulley and every other non-opted-in authored row in the existing code path',()=>{
    const p=stock(active);
    const other:EquilibriumParams[]=[{...p,mass:2.5},{...p,sweepAngleDeg:32},{...p,autoSweep:false},
      ...equilibriumPresets.filter(q=>q.id!==active&&q.id!=='dead-knot-triangle').map(q=>stock(q.id))];
    for(const params of other){
      const s=createInitialState(params),g=equilibriumGeometry(s);
      const out=plugin.exportDiagramIR!(s,params).primitives;
      const sphere=params.mode==='hemisphere-suspension';
      const label=labels(out);
      if(sphere)expect(label.map(q=>q.text)).toEqual(['T='+s.force2.mag.toFixed(2)+'N']);
      else expect(label).toHaveLength(0);
      expect(arrows(out).map(q=>q.label)).toEqual([...g.arrows,...g.triangle]
        .map(q=>sphere&&q.id==='f2'?undefined:q.label+'='+q.force.mag.toFixed(2)+'N'));
    }
  });
});
