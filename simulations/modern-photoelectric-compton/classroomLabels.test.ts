import { describe, expect, it } from 'vitest';
import { anchoredDiagramTextLayout, createWorldMapper, resolvePluginParams } from '@physforge/sim-sdk';
import { createInitialState } from './engine.js';
import { modernPhotoelectricComptonPlugin } from './plugin.js';
import { photoelectricComptonPresets } from './presets.js';
import { quantumGeometry, IV_PLOT, EK_PLOT, graphX, graphY } from './sceneGeometry.js';

describe('N01 physically anchored classroom labels',()=>{
  const narrow=createWorldMapper({width:390,height:460,dpr:1,scale:.75,offsetX:19.5,offsetY:0});
  const wide=createWorldMapper({width:960,height:510,dpr:1,scale:1.2,offsetX:48,offsetY:0});
  const p=resolvePluginParams(modernPhotoelectricComptonPlugin.paramSchema,photoelectricComptonPresets[0]!.params);
  const s=createInitialState(p);
  const marks=quantumGeometry(s,p).marks;

  it('keeps both axes and ticks tied to the actual physical coordinates in narrow and wide views',()=>{
    const checks=[
      ...[-7,-3,0,3,6].map(n=>({text:String(n),x:graphX(n),y:IV_PLOT.y-.105,align:'center'})),
      ...[2.5,5,7.5].map(n=>({text:String(n),x:IV_PLOT.x-.06,y:graphY(n),align:'right'})),
      ...[0,4,8,12,16].map(n=>({text:String(n),x:EK_PLOT.x+n/EK_PLOT.fMax*EK_PLOT.width,y:EK_PLOT.y-.10,align:'center'})),
      ...[2,4,6].map(n=>({text:String(n),x:EK_PLOT.x-.055,y:EK_PLOT.y+n/EK_PLOT.kMax*EK_PLOT.height,align:'right'}))
    ];
    for(const mapper of [narrow,wide])for(const c of checks){
      const found=marks.find(m=>m.primitive.kind==='text'&&m.primitive.text===c.text&&Math.abs(m.primitive.x-c.x)<1e-9&&Math.abs(m.primitive.y-c.y)<1e-9);
      expect(found).toBeDefined();if(found?.primitive.kind!=='text'||!found.textSlot)throw Error('missing semantic slot');
      const a=anchoredDiagramTextLayout(mapper,found.primitive,found.textSlot);
      expect(a.text).toBe(c.text);expect(a.x).toBeCloseTo(mapper.toX(c.x),9);expect(a.y).toBeCloseTo(mapper.toY(c.y),9);expect(a.align).toBe(c.align);
    }
  });
  it('provides a positive bounded slot for every authored label of all nine presets',()=>{
    for(const preset of photoelectricComptonPresets){
      const p=resolvePluginParams(modernPhotoelectricComptonPlugin.paramSchema,preset.params),s=createInitialState(p),g=quantumGeometry(s,p);
      for(const m of g.marks)if(m.primitive.kind==='text'){
        expect(m.textSlot).toBeDefined();const a=anchoredDiagramTextLayout(narrow,m.primitive,m.textSlot!);
        expect(a.maxWidth).toBeGreaterThan(0);expect(Number.isFinite(a.x+a.y)).toBe(true);
      }
      expect(modernPhotoelectricComptonPlugin.exportDiagramIR!(s,p).primitives).toEqual(g.marks.map(m=>m.primitive));
    }
  });
  it('retains the measured wavelength when the light is closed or ultraviolet',()=>{
    for(const p2 of [{...p,intensityRel:0},{...p,wavelengthNm:200}]){
      const text=quantumGeometry(createInitialState(p2),p2).marks.find(m=>m.primitive.kind==='text'&&m.primitive.x===-1.20&&m.primitive.y===1.28);
      expect(text?.primitive.kind==='text'&&text.primitive.text).toContain(p2.wavelengthNm.toFixed(0)+' nm');
    }
  });
});
