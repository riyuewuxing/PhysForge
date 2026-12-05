import { describe, expect, it } from 'vitest';
import { resolvePluginParams, type DiagramPrimitive } from '@physforge/sim-sdk';
import { anglePlotItems, type AnalysisRole } from './analysis.js';
import { createInitialState, type EquilibriumParams } from './engine.js';
import { mechDynamicEquilibriumPlugin as plugin } from './plugin.js';
import { equilibriumPresets } from './presets.js';

const hinge='hinged-rod-compression-tension';
const stock=(id:string)=>resolvePluginParams(plugin.paramSchema,equilibriumPresets.find(p=>p.id===id)!.params);
const worksheet=(p:EquilibriumParams)=>plugin.exportDiagramIR!(createInitialState(p),p).primitives;
const traces=(draw:readonly DiagramPrimitive[])=>draw.filter((d): d is Extract<DiagramPrimitive,{kind:'trajectory'}>=>d.kind==='trajectory');
const edges=(role:AnalysisRole,p:EquilibriumParams)=>{
  return anglePlotItems(createInitialState(p),p).filter(item=>item.role===role).flatMap(({primitive:d})=>
    d.kind!=='line'?[]:[[{x:d.x1-3.55,y:d.y1-3.25},{x:d.x2-3.55,y:d.y2-3.25}]]);
};

describe('M02 stock hinged-rod monochrome function plot',()=>{
  it('makes two distinguishable paths with identical 1-degree sample edges and no false bridge at the ends',()=>{
    const p=stock(hinge), out=worksheet(p), [c,t]=traces(out);
    expect(traces(out)).toHaveLength(2);
    expect([c!.dashed,t!.dashed]).toEqual([false,true]);
    for(const [line,role] of [[c!,'force1'],[t!,'force2']] as const){
      expect(line.points).toHaveLength(179);
      expect(line.points.slice(1).map((q,i)=>[line.points[i],q])).toEqual(edges(role,p));
      expect(line.points[0]!.x).toBeGreaterThan(1.60-3.55);
      expect(line.points.at(-1)!.x).toBeLessThan(3.65-3.55);
    }
  });
  it('places solid and dashed legend samples beside the existing two captions, not on the plot',()=>{
    const out=worksheet(stock(hinge)), last=out.slice(-2);
    const styles=last.map(line=>line.kind==='line'?line.dashed:null);
    expect(styles).toEqual([false,true]);
    expect(last[0]).toMatchObject({kind:'line',x1:2.04-3.55,x2:2.31-3.55,y1:1.055-3.25,y2:1.055-3.25,strokeWidth:1.2});
    expect(last[1]).toMatchObject({kind:'line',x1:2.96-3.55,x2:3.23-3.55,y1:1.055-3.25,y2:1.055-3.25,strokeWidth:1.35});
    expect(out).toContainEqual({kind:'text',x:1.60-3.55,y:1.03-3.25,text:'|C| / N',align:'start'});
    expect(out).toContainEqual({kind:'text',x:3.65-3.55,y:1.03-3.25,text:'T / N',align:'end'});
  });
  it('does not opt any other named preset or changed hinged angle into its print styling',()=>{
    for(const di of equilibriumPresets.filter(p=>p.id!==hinge)){
      const q=traces(worksheet(stock(di.id)));
      if(di.id==='hemisphere-suspended-rope'){
        expect(q.map(path=>path.dashed),di.id).toEqual([false,true]);
        expect(q.every(path=>path.points.length<179)).toBe(true);
      }else expect(q,di.id).toHaveLength(0);
    }
    const p=stock(hinge);
    for(const changed of [{...p,baseAngleDeg:45},{...p,sweepAngleDeg:106},{...p,autoSweep:false}]){
      expect(traces(worksheet(changed))).toHaveLength(0);
    }
  });
});
