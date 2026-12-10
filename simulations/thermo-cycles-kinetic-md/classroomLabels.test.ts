import { describe, expect, it } from 'vitest';
import { anchoredDiagramTextLayout, createWorldMapper, resolvePluginParams } from '@physforge/sim-sdk';
import { createInitialState } from './engine.js';
import { thermoCyclesKineticMdPlugin } from './plugin.js';
import { thermoCycleMdPresets } from './presets.js';
import { thermalGeometry, MD_SPEED_RAIL, CARNOT_T_RAIL, INVALID_T_AXIS, mdSpeedRailY, carnotRailX, invalidTemperatureX } from './sceneGeometry.js';

const signed=(v:number)=>(v>0?'+':'')+(Math.abs(v)>=1000?v.toFixed(0):v.toFixed(1));
const mapper=createWorldMapper({width:390,height:460,dpr:1,scale:.75,offsetX:19.5,offsetY:0});

describe('T02 thermal ledger anchored classroom rendering',()=>{
  it('keeps MD and both Carnot handle paths on their authored rails with exact inverse mappings',()=>{
    const params=(i:number)=>resolvePluginParams(thermoCyclesKineticMdPlugin.paramSchema,thermoCycleMdPresets[i]!.params);
    const md=params(0),m=thermoCyclesKineticMdPlugin.getControlHandles!(createInitialState(md),md)[0]!;
    expect(m.position).toEqual({x:MD_SPEED_RAIL.x,y:mdSpeedRailY(md.mdSpeedScale)});
    expect(m.onDrag(m.position)).toEqual({mdSpeedScale:1});
    expect(m.onDrag({x:MD_SPEED_RAIL.x,y:MD_SPEED_RAIL.y1})).toEqual({mdSpeedScale:2});
    const valid=params(1),v=thermoCyclesKineticMdPlugin.getControlHandles!(createInitialState(valid),valid)[0]!;
    expect(v.position).toEqual({x:carnotRailX(valid.tHotK),y:CARNOT_T_RAIL.y});
    expect(v.onDrag(v.position)).toEqual({tHotK:600});
    expect(v.onDrag({x:carnotRailX(900),y:CARNOT_T_RAIL.y})).toEqual({tHotK:900});
    const invalid=params(5),state=createInitialState(invalid),h=thermoCyclesKineticMdPlugin.getControlHandles!(state,invalid)[0]!;
    expect(state.cycle.valid).toBe(false);
    expect(h.position).toEqual({x:invalidTemperatureX(invalid.tHotK),y:INVALID_T_AXIS.yHot});
    expect(h.onDrag(h.position)).toEqual({tHotK:400});
    const equality={...invalid,...h.onDrag({x:invalidTemperatureX(450),y:INVALID_T_AXIS.yHot})};
    expect(equality.tHotK).toBe(450);expect(createInitialState(equality).cycle.valid).toBe(false);
    const crossed={...invalid,...h.onDrag({x:invalidTemperatureX(500),y:INVALID_T_AXIS.yHot})};
    expect(crossed.tHotK).toBe(500);expect(createInitialState(crossed).cycle.valid).toBe(true);
    const next={...invalid,...h.onDrag({x:invalidTemperatureX(600),y:INVALID_T_AXIS.yHot})};
    expect(next.tHotK).toBe(600);expect(createInitialState(next).cycle.valid).toBe(true);
  });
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
