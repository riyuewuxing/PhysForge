import { createWorldMapper, type Viewport } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { opticsWaveInterferencePlugin } from './plugin.js';
import { createInitialState, type WaveOpticsParams } from './engine.js';
import { waveOpticsPresets } from './presets.js';
import { makeOpticsApparatus, opticsReadout } from './sceneGeometry.js';

const canonical: WaveOpticsParams = {
  mode:'thin-film-wedge', wavelengthNm:589, refractiveIndexN2:1,
  wedgeAngleDeg:0, defectMode:'flat', lensRadiusR:2, slitWidthMicron:4,
  gratingPitchMicron:12, slitCountN:6, halfWaveLoss:true,
};
const {params:authored}=waveOpticsPresets.find(p=>p.id==='wedge-zero-angle')!;
const zero={...canonical,...authored};
const labels=(p:WaveOpticsParams)=>makeOpticsApparatus(p).primitives.flatMap(v=>v.kind==='text'?[v.text]:[]);

describe('O01 zero-angle flat contact annotation',()=>{
  it('keeps actual coincident contact and reports no fictitious thickness or stripe spacing',()=>{
    expect(zero).toEqual(canonical);
    const a=makeOpticsApparatus(zero),t=labels(zero);
    expect(a.valid).toBe(true);
    expect(t).toEqual(['理想平行接触 · h(x) ≡ 0','α=0.000°  n=1.00','h(10 mm) = 0.00 μm','左端','右端']);
    expect(a.gapSamples?.length).toBe(101);
    expect(a.gapSamples?.every(q=>q.gapM===0&&q.upperY===q.lowerY)).toBe(true);
    const surfaces=a.primitives.filter(v=>v.kind==='polyline');
    expect(surfaces.length).toBe(4);
    expect(surfaces[0]).toEqual(surfaces[1]);
    const state=createInitialState(zero);
    expect(state.centerIntensity).toBe(0);
    expect(state.metrics.wedgeSpacingMm).toBeUndefined();
    expect(opticsReadout(state,zero)).toBe('无有限周期间距');
  });

  it('does not relabel a genuine nonzero wedge or a zero nominal angle with a local defect',()=>{
    for(const p of [
      {...zero,wedgeAngleDeg:.012},
      {...zero,defectMode:'pit' as const},
      {...zero,defectMode:'bump' as const},
    ]){
      const ts=labels(p);
      expect(ts[0]).toBe('劈尖剖面 · 厚度夸大');
      expect(ts.slice(-2)).toEqual(['薄端','厚端']);
      expect(ts.some(t=>t.includes('理想平行接触'))).toBe(false);
    }
  });

  it('does not tie the geometry wording to the chosen reflection phase',()=>{
    expect(labels({...zero,halfWaveLoss:false})).toEqual(labels(zero));
  });
});


type Mark={x:number;y:number};
type Glyph=Mark & {text:string;width:number};
const expectedXTicks=['0.0','5.0','10.0','15.0','20.0'];
const archived1440:Viewport={width:1106,height:840,dpr:1,scale:.85,offsetX:0,offsetY:0,theme:'chalkboard'};
const compact:Viewport={...archived1440,width:690,height:514,dpr:2};
const roomy:Viewport={...archived1440,width:1500,height:1050};

// Use the real Canvas render/label resolver at native CSS coordinates. This
// deterministic measurement approximation is only a geometry unit fixture;
// CJK ink, viewport chrome and the real raster belong to the native still.
function drawProfile(v:Viewport,p:WaveOpticsParams){
  const glyphs:Glyph[]=[],verticals:{a:Mark;b:Mark;ink:string;width:number}[]=[],saved:string[]=[];
  let path:Mark[]=[];
  const ctx={
    font:'10px sans-serif',strokeStyle:'',lineWidth:1,
    save(){saved.push(this.font);},restore(){this.font=saved.pop()??this.font;},
    beginPath(){path=[];},moveTo(x:number,y:number){path.push({x,y});},
    lineTo(x:number,y:number){path.push({x,y});},setLineDash(){},
    stroke(){
      if(path.length===2&&path[0]!.x===path[1]!.x){
        verticals.push({a:path[0]!,b:path[1]!,ink:this.strokeStyle,width:this.lineWidth});
      }
    },
    measureText(text:string){
      return {width:Array.from(text).reduce((sum,ch)=>sum+(/[0-9]/.test(ch)?.556:
        /[. ]/.test(ch)?.278:/[A-Za-z]/.test(ch)?.6:1),0)*parseFloat(this.font)};
    },
    fillText(text:string,x:number,y:number){glyphs.push({text,x,y,width:this.measureText(text).width+12});},
  };
  opticsWaveInterferencePlugin.renderCanvas!(ctx as unknown as CanvasRenderingContext2D,
    createInitialState(p),p,v,new Set(['apparatus','intensityCurve']));
  const glyph=(text:string)=>{
    const matches=glyphs.filter(g=>g.text===text);
    expect(matches).toHaveLength(1);
    return matches[0]!;
  };
  const m=createWorldMapper(v),base=m.toY(-.77),tip=m.toY(-.805);
  const strokes=verticals.filter(s=>s.width===1&&s.ink==='#cbd5e1'&&
    Math.abs(s.a.y-base)<1e-6&&Math.abs(s.b.y-tip)<1e-6);
  return {m,base,glyph,strokes};
}

describe('O01 zero-angle flat profile axis label placement',()=>{
  it.each([{name:'archived 1440 raster envelope',v:archived1440},{name:'compact DPR2',v:compact}])(
    'keeps all five x tick labels attached to their true strokes in $name',({v})=>{
      const {m,base,glyph,strokes}=drawProfile(v,zero);
      const ticks=expectedXTicks.map(glyph),scaleZero=glyph('0'),scaleOne=glyph('1');
      expect(strokes).toHaveLength(5);
      const ys=ticks.map(g=>g.y);
      expect(Math.max(...ys)-Math.min(...ys)).toBeLessThanOrEqual(1);
      for(let i=0;i<ticks.length;i++){
        const g=ticks[i]!,stroke=strokes[i]!;
        expect(stroke.a.x).toBeCloseTo(m.toX(-2+i),6);
        expect(stroke.b.y).toBeCloseTo(m.toY(-.805),6);
        expect(g.x).toBeCloseTo(stroke.a.x,6);
        expect(g.y).toBeCloseTo(m.toY(-.88),6);
      }
      expect(scaleZero.y).toBeCloseTo(base,6);
      expect(scaleOne.y).toBeCloseTo(m.toY(-.01),6);
      expect(scaleZero.x).toBeCloseTo(scaleOne.x,6);
      expect(scaleZero.x).toBeLessThan(m.toX(-2.13));
      expect(scaleZero.x-scaleZero.width/2).toBeGreaterThanOrEqual(8);
      expect(ticks[0]!.x-scaleZero.x-(ticks[0]!.width+scaleZero.width)/2).toBeGreaterThanOrEqual(2.99);
    }
  );

  it('retains the existing column in a roomy contact view and keeps nonzero/defect compact ticks aligned',()=>{
    const roomyRes=drawProfile(roomy,zero);
    expect(roomyRes.strokes).toHaveLength(5);
    expect(roomyRes.glyph('0').x).toBeCloseTo(roomyRes.m.toX(-2.13),6);
    expect(roomyRes.glyph('1').x).toBeCloseTo(roomyRes.m.toX(-2.13),6);

    for(const p of [
      {...zero,wedgeAngleDeg:.012},
      {...zero,defectMode:'pit'},
      {...zero,defectMode:'bump'},
    ] as const){
      const {m,glyph,strokes}=drawProfile(compact,p);
      expect(strokes).toHaveLength(5);
      const ticks=expectedXTicks.map(glyph),scaleZero=glyph('0');
      const ys=ticks.map(g=>g.y);
      expect(Math.max(...ys)-Math.min(...ys)).toBeLessThanOrEqual(1);
      expect(scaleZero.x).toBeLessThan(m.toX(-2.13));
      expect(ticks[0]!.x-scaleZero.x-(ticks[0]!.width+scaleZero.width)/2).toBeGreaterThanOrEqual(2.99);
    }
  });
});
