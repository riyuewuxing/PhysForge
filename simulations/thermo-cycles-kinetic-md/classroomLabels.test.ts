import { describe, expect, it } from 'vitest';
import { anchoredDiagramTextLayout, createWorldMapper, resolvePluginParams } from '@physforge/sim-sdk';
import { createInitialState } from './engine.js';
import { thermoCyclesKineticMdPlugin } from './plugin.js';
import { thermoCycleMdPresets } from './presets.js';
import { thermalGeometry } from './sceneGeometry.js';

const signed=(v:number)=>(v>0?'+':'')+(Math.abs(v)>=1000?v.toFixed(0):v.toFixed(1));
const mapper=createWorldMapper({width:390,height:460,dpr:1,scale:.75,offsetX:19.5,offsetY:0});

describe('T02 thermal ledger anchored classroom rendering',()=>{
  it.each([1,2,6])('retains every ledger sign and number in the matching row/column for preset %s',idx=>{
    const p=resolvePluginParams(thermoCyclesKineticMdPlugin.paramSchema,thermoCycleMdPresets[idx]!.params);
    const s=createInitialState(p),g=thermalGeometry(s,p),c=s.cycle;
    expect(c.valid).toBe(true);
    const rows=[['段','Q','W','ΔU'],...c.segments.map((seg,i)=>['ABCD'[i]+'→'+'BCDA'[i],signed(seg.qJ),signed(seg.wJ),signed(seg.duJ)]),['合计',signed(c.sumQJ),signed(c.sumWJ),signed(c.sumDuJ)]];
    const xs=[.51,1.10,1.65,2.21],ys=[1.02,.70,.38,.06,-.26,-.56];
    for(const [r,row] of rows.entries())for(const [j,value] of row.entries()){
      const m=g.marks.find(m=>m.primitive.kind==='text'&&Math.abs(m.primitive.x-xs[j]!)<1e-9&&Math.abs(m.primitive.y-ys[r]!)<1e-9);
      if(m?.primitive.kind!=='text'||!m.textSlot)throw Error('ledger cell missing');
      const a=anchoredDiagramTextLayout(mapper,m.primitive,m.textSlot);
      expect(a.text).toBe(value);expect(a.x).toBeCloseTo(mapper.toX(xs[j]!),9);expect(a.y).toBeCloseTo(mapper.toY(ys[r]!),9);
      expect(a.maxWidth).toBeLessThan(mapper.len(.55));expect(a.align).toBe('center');
    }
    expect(thermoCyclesKineticMdPlugin.exportDiagramIR!(s,p).primitives).toEqual(g.marks.map(m=>m.primitive));
  });
  it.each([0,3,4,5])('keeps MD or invalid-state readouts and all label slots explicit for preset %s',idx=>{
    const p=resolvePluginParams(thermoCyclesKineticMdPlugin.paramSchema,thermoCycleMdPresets[idx]!.params),s=createInitialState(p),g=thermalGeometry(s,p);
    const labels=g.marks.filter(m=>m.primitive.kind==='text');
    for(const m of labels)expect(m.textSlot?.widthWorld).toBeGreaterThan(0);
    if(p.mode==='kinetic-md-box'){
      expect(labels.some(m=>m.primitive.kind==='text'&&m.primitive.text.includes(p.mdSpeedScale.toFixed(2)+'×'))).toBe(true);
    }else{
      expect(s.cycle.valid).toBe(false);expect(labels.some(m=>m.primitive.kind==='text'&&m.primitive.text.includes('无有效热机循环'))).toBe(true);
      expect(g.marks.some(m=>m.primitive.kind==='polyline')).toBe(false);
    }
  });
});
