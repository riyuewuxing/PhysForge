import { describe, expect, it } from 'vitest';
import { anchoredDiagramTextLayout, createWorldMapper, resolvePluginParams } from '@physforge/sim-sdk';
import { createInitialState } from './engine.js';
import { modernPhotoelectricComptonPlugin } from './plugin.js';
import { photoelectricComptonPresets } from './presets.js';
import { quantumGeometry, IV_PLOT, EK_PLOT, graphX, graphY, n01TeachingMarkScale, n01TeachingLabelFontPx, quantumIVLabelY } from './sceneGeometry.js';

describe('N01 responsive teaching-ink scale',()=>{
  it('uses canvas CSS pixels for UHD marks while preserving compact and phone font sizes',()=>{
    expect(n01TeachingMarkScale(1280,720)).toBe(1);
    expect(n01TeachingMarkScale(1024,571)).toBe(1);
    expect(n01TeachingMarkScale(390,844)).toBe(1);
    expect(n01TeachingMarkScale(3840,2160)).toBeCloseTo(1.92,10);
    expect(n01TeachingMarkScale(2905,1801)).toBeCloseTo(1.6525,3);
    expect(n01TeachingLabelFontPx(1280,720,120)).toBe(12);
    expect(n01TeachingLabelFontPx(1024,571,110)).toBe(12);
    expect(n01TeachingLabelFontPx(390,844,70)).toBe(10);
    expect(n01TeachingLabelFontPx(3840,2160,420)).toBe(23);
    expect(n01TeachingLabelFontPx(2905,1801,420)).toBe(20);
    expect(n01TeachingMarkScale(3840,2160)).toBeGreaterThan(n01TeachingMarkScale(1920,1080));
    expect(n01TeachingMarkScale(Number.NaN,2160)).toBe(1);
  });
});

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
      const physical=(q:import('@physforge/sim-sdk').DiagramPrimitive)=>{if(q.kind==='text')return null;if(q.kind==='arrow'){const {label,...v}=q;return v;}if(q.kind==='line'){const {strokeWidth,...v}=q;return v;}if(q.kind==='trajectory'){const {strokeWidth,...v}=q;return {...v,kind:'polyline'};}if(q.kind==='rect'){const {hatch,...v}=q;return v;}return q;};
      const ir=modernPhotoelectricComptonPlugin.exportDiagramIR!(s,p);
      expect(ir.primitives.map(physical).filter(Boolean)).toEqual(g.marks.map(m=>physical(m.primitive)).filter(Boolean));
      expect(ir.primitives.filter(q=>q.kind==='text').every(q=>(q.svgFontSize??0)>=16)).toBe(true);
      expect(ir.width).toBe(1200);expect(ir.height).toBe(1000);
      if(p.mode==='compton'){
        expect(ir.primitives.filter(q=>q.kind==='arrow').every(q=>q.label===undefined)).toBe(true);
        expect(ir.primitives.some(q=>q.kind==='rect'&&q.hatch)).toBe(s.compton.recoilAngleDefined);
      }
    }
  });
  it('separates antiparallel momentum labels and states the energy-axis unit in the title',()=>{
    const p2=resolvePluginParams(modernPhotoelectricComptonPlugin.paramSchema,photoelectricComptonPresets[7]!.params);
    expect(p2.scatterAngleDeg).toBe(180);
    const marks=quantumGeometry(createInitialState(p2),p2).marks;
    const a=marks.find(m=>m.primitive.kind==='text'&&m.primitive.text==='pγ')?.primitive;
    const b=marks.find(m=>m.primitive.kind==='text'&&m.primitive.text==='p′γ')?.primitive;
    if(a?.kind!=='text'||b?.kind!=='text')throw Error('missing momentum label');
    expect(narrow.toY(b.y)-narrow.toY(a.y)).toBeGreaterThan(12);
    const title=quantumGeometry(s,p).marks.find(m=>m.primitive.kind==='text'&&m.primitive.text.includes('最大初动能–频率'));
    expect(title?.textSlot?.compactText).toContain('eV');
    expect(title?.primitive.kind==='text'&&title.primitive.text).toContain('纵轴 eV');
  });
  it('explains what each photoelectric chart measures and which parameter moves it',()=>{
    const formulas=modernPhotoelectricComptonPlugin.formatFormulas!(s,p);
    expect(formulas[0]?.label).toContain('I–U 图');
    expect(formulas[0]?.label).toContain('光强改电流');
    expect(formulas[0]?.label).toContain('频率定遏止点');
    expect(formulas[1]?.label).toContain('E_km–ν 图');
    expect(formulas[1]?.label).toContain('h/e');
    expect(formulas[1]?.label).toContain('光强无关');
    const ivTitle=quantumGeometry(s,p).marks.find(m=>m.primitive.kind==='text'&&m.primitive.text.includes('I–U 经验伏安曲线'));
    expect(ivTitle?.textSlot?.compactText).toContain('光强改 I');
    expect(ivTitle?.textSlot?.compactText).toContain('ν 定 U_c');
  });
  it('retains the measured wavelength when the light is closed or ultraviolet',()=>{
    for(const p2 of [{...p,intensityRel:0},{...p,wavelengthNm:200}]){
      const text=quantumGeometry(createInitialState(p2),p2).marks.find(m=>m.primitive.kind==='text'&&m.primitive.x===-1.20&&m.primitive.y===1.28);
      expect(text?.primitive.kind==='text'&&text.primitive.text).toContain(p2.wavelengthNm.toFixed(0)+' nm');
    }
  });
});

describe('N01 compact sampled point clearance',()=>{
 it('preserves the graph anchors and reserves separate text rows at compact scales',()=>{
  for(const ppm of [45,50,63,85]){
   const a=quantumIVLabelY(IV_PLOT.y-.105,ppm),b=quantumIVLabelY(-.012,ppm),c=quantumIVLabelY(-.38,ppm);
   expect((IV_PLOT.y-a)*ppm).toBeGreaterThanOrEqual(11.49);
   expect((a-b)*ppm).toBeGreaterThanOrEqual(11.99);
   expect((b-c)*ppm).toBeGreaterThanOrEqual(11.99);
   expect(quantumIVLabelY(1.70,ppm)).toBe(1.70);
  }
  for(const ppm of [95,100,110,125,150,240]){
   const a=quantumIVLabelY(IV_PLOT.y-.105,ppm),b=quantumIVLabelY(-.012,ppm),c=quantumIVLabelY(-.38,ppm);
   expect((IV_PLOT.y-a)*ppm).toBeGreaterThanOrEqual(14.99);
   expect((a-b)*ppm).toBeGreaterThanOrEqual(13.99);
   expect((b-c)*ppm).toBeGreaterThanOrEqual(13.99);
  }
  expect(quantumIVLabelY(IV_PLOT.y-.105,240)).toBe(IV_PLOT.y-.105);
 });
});
