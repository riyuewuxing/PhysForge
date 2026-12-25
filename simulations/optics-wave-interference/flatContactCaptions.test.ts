import { createWorldMapper, resolvePluginParams, type Viewport } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { opticsWaveInterferencePlugin } from './plugin.js';
import { fitFlatContactCaptions, type FlatContactChrome } from './flatContactCaptions.js';
import { flatContactTitle } from './sceneGeometry.js';
import type { WaveOpticsParams } from './engine.js';

type Rect={left:number;top:number;right:number;bottom:number};
type Glyph={x:number;y:number;ink:Rect};
// Canvas-local geometry from the exact held native DPR2 archive 15817233267
// (the original DOM canvas starts at 1,1 CSS). These are fixture inputs,
// not a fabricated post-fix original or a new optics oracle.
const actualChrome:FlatContactChrome={
  title:{left:67,top:23,right:592.09375,bottom:75},
  other:[
    {left:697.5625,top:7,right:1015,bottom:193},
    {left:329.96875,top:517,right:692.03125,bottom:571},
  ],
};
const actual={
  contact:{x:189.9156,y:65.11352,ink:{left:122.52309,top:58.67602,right:257.64806,bottom:72.67602}},
  pattern:{x:428.98728,y:65.11352,ink:{left:386.98696,top:58.67602,right:469.98751,bottom:70.67602}},
  angle:{x:189.9156,y:97.61888,ink:{left:144.29126,top:92.18138,right:235.87989,bottom:103.18138}},
};
const slot={width:690,height:514,apparatusTop:163.87672,patternTop:99.216};
const nearby=[
  {left:330.21161,top:80.59866,right:349.84770,bottom:90.59866},
  {left:503.19299,top:80.59866,right:541.31318,bottom:90.59866},
];
const translate=(g:Glyph,y:number)=>({...g,y:g.y+y,ink:{...g.ink,top:g.ink.top+y,bottom:g.ink.bottom+y}});
const exactHeadlines=[flatContactTitle,'α=0.000°  n=1.00','等厚干涉俯视图'];
type Mark={word:string;x:number;y:number;font:string;color:string};
const defaultViewport:Viewport={
  width:690,height:514,dpr:2,scale:.85,offsetX:0,offsetY:0,theme:'chalkboard',
};
const stablePreset=opticsWaveInterferencePlugin.presets.find(v=>v.id==='wedge-zero-angle')!;
const defaults=resolvePluginParams(opticsWaveInterferencePlugin.paramSchema,stablePreset.params);

function draw(near:FlatContactChrome|undefined,params:WaveOpticsParams=defaults){
  const marks:Mark[]=[],geometry:unknown[][]=[],colors:string[][]=[];
  const g={font:'10px sans-serif',strokeStyle:'',fillStyle:'',lineWidth:1,textAlign:'left',textBaseline:'alphabetic',
    save(){colors.push([this.font,this.strokeStyle,this.fillStyle,this.textAlign,this.textBaseline]);},
    restore(){const row=colors.pop();if(row)[this.font,this.strokeStyle,this.fillStyle,this.textAlign,this.textBaseline]=row as [string,string,string,string,string];},
    beginPath(){geometry.push(['begin']);},
    moveTo(x:number,y:number){geometry.push(['move',x,y]);},
    lineTo(x:number,y:number){geometry.push(['line',x,y]);},
    setLineDash(a:number[]){geometry.push(['dash',...a]);},
    stroke(){geometry.push(['stroke',this.strokeStyle,this.lineWidth]);},
    strokeRect(x:number,y:number,w:number,h:number){geometry.push(['rect',x,y,w,h,this.strokeStyle,this.lineWidth]);},
    drawImage(a:{width:number;height:number},x:number,y:number,w:number,h:number){geometry.push(['raster',a.width,a.height,x,y,w,h]);},
    measureText(word:string){
      const measured=actual[(['contact','angle','pattern'] as const)[exactHeadlines.indexOf(word)]!];
      const size=Array.from(word).reduce((s,ch)=>s+(/[0-9]/.test(ch)?.556:/[. ]/.test(ch)?.278:ch.codePointAt(0)!>0x7f?1:.6),0)*parseFloat(this.font);
      if(measured)return {width:measured.ink.right-measured.ink.left,actualBoundingBoxLeft:measured.x-measured.ink.left,
        actualBoundingBoxRight:measured.ink.right-measured.x,actualBoundingBoxAscent:measured.y-measured.ink.top,
        actualBoundingBoxDescent:measured.ink.bottom-measured.y};
      return {width:size,actualBoundingBoxLeft:size/2,actualBoundingBoxRight:size/2,actualBoundingBoxAscent:5,actualBoundingBoxDescent:5};
    },
    fillText(word:string,x:number,y:number){marks.push({word,x,y,font:this.font,color:this.fillStyle});},
  };
  // Only supplies the unchanged offscreen raster operations in this Node
  // fixture. All glyphs/vertices above come from the real renderCanvas path.
  const prior=Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({width:0,height:0,
    getContext:()=>({createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})})}});
  try{
    const viewport={...defaultViewport,...(near?{o01FlatContactChrome:near}:{})};
    opticsWaveInterferencePlugin.renderCanvas!(g as unknown as CanvasRenderingContext2D,
      opticsWaveInterferencePlugin.engine.createInitialState(params),params,viewport,new Set(['apparatus','fringes','intensityCurve']));
  }finally{
    if(prior)Object.defineProperty(globalThis,'document',prior);
    else Reflect.deleteProperty(globalThis,'document');
  }
  return {marks,geometry};
}
const gap=(x:Rect,y:Rect)=>Math.max(y.left-x.right,x.left-y.right,y.top-x.bottom,x.top-y.bottom);

describe('O01 compact direct flat contact heading lane',()=>{
  it('separates both real caption glyphs from the measured host title and angle/field',()=>{
    const p=fitFlatContactCaptions(actual,actualChrome,slot,nearby)!;
    expect(p).not.toBeNull();
    expect(p.contact.x).toBe(actual.contact.x);expect(p.pattern.x).toBe(actual.pattern.x);expect(p.angle.x).toBe(actual.angle.x);
    expect(p.contact.y).toBeCloseTo(85.4375,5);
    expect(p.pattern.y).toBeCloseTo(p.contact.y,8);
    expect(p.angle.y).toBeCloseTo(102.4375,5);
    expect(gap(p.contact.ink,actualChrome.title)).toBeCloseTo(4,5);
    expect(gap(p.pattern.ink,actualChrome.title)).toBeCloseTo(4,5);
    expect(gap(p.contact.ink,p.angle.ink)).toBeCloseTo(4,5);
    expect(slot.patternTop-p.pattern.ink.bottom).toBeGreaterThan(8);
    expect(slot.apparatusTop-p.angle.ink.bottom).toBeGreaterThan(50);
    expect(nearby.every(g=>gap(g,p.pattern.ink)>30)).toBe(true);
  });

  it('declines to modify already clear or truly unfittable rows',()=>{
    expect(fitFlatContactCaptions(actual,{...actualChrome,title:{...actualChrome.title,bottom:51}},slot,nearby)).toBeNull();
    expect(fitFlatContactCaptions(actual,actualChrome,{...slot,patternTop:91},nearby)).toBeNull();
    expect(fitFlatContactCaptions(actual,actualChrome,{...slot,apparatusTop:103},nearby)).toBeNull();
    expect(fitFlatContactCaptions(actual,actualChrome,slot,[{left:410,top:77,right:440,bottom:92}])).toBeNull();
  });

  it('leaves angle ink exactly on its previous row when it already has space',()=>{
    const angle=translate(actual.angle,12);
    const p=fitFlatContactCaptions({...actual,angle},actualChrome,slot,nearby)!;
    expect(p.angle).toEqual(angle);
  });

  it('changes only semantically named glyphs in the real render path, preserving rail text, physical paint and five ticks',()=>{
    const base=draw(undefined),fixed=draw(actualChrome);
    expect(fixed.geometry).toEqual(base.geometry);
    expect(fixed.marks.length).toEqual(base.marks.length);
    const changes=fixed.marks.flatMap((v,i)=>v.y!==base.marks[i]!.y?[v.word]:[]);
    expect(changes).toEqual([...exactHeadlines]);
    for(const [i,v] of fixed.marks.entries())expect({...v,y:base.marks[i]!.y}).toEqual(base.marks[i]);
    const m=createWorldMapper(defaultViewport);
    for(const text of ['0.0','5.0','10.0','15.0','20.0'])expect(fixed.marks.find(v=>v.word===text)!.y).toBeCloseTo(m.toY(-.88),6);
    const axisY=fixed.marks.find(v=>v.word==='x / mm')!.y;
    const baseAxisY=base.marks.find(v=>v.word==='x / mm')!.y;
    expect(baseAxisY).toBeLessThan(m.toY(-1.28)-7);
    expect(baseAxisY).toBeGreaterThan(m.toY(-.88)+8);
    expect(axisY).toBeLessThan(m.toY(-1.28)-7);
    expect(axisY).toBeGreaterThan(m.toY(-.88)+8);
    expect(draw({...actualChrome,title:{...actualChrome.title,bottom:100}})).toEqual(base);
  });

  it('keeps all paint byte-equivalent for a real slope or zero nominal slope with a defect even if chrome is supplied',()=>{
    for(const p of [
      {...defaults,wedgeAngleDeg:.012},
      {...defaults,defectMode:'pit' as const},
      {...defaults,defectMode:'bump' as const}
    ])expect(draw(actualChrome,p)).toEqual(draw(undefined,p));
  });

  it.each([0.002, 0.004, 0.012, 0.030])(
    'keeps all five wedge ticks on one row and keeps x/mm clear of the wavelength rail at offline sidebar canvas size (α=%s°)',
    (angleDeg)=>{
      for(const theme of ['chalkboard','projector'] as const){
        const vp:Viewport={width:930,height:540,dpr:1,scale:.85,offsetX:0,offsetY:0,theme};
        const p:WaveOpticsParams={...defaults,mode:'thin-film-wedge',wedgeAngleDeg:angleDeg,defectMode:'flat'};
        const marks:Mark[]=[];
        const segs:{x1:number;y1:number;x2:number;y2:number}[]=[];
        let path:{x:number;y:number}[]=[];
        const g={font:'10px sans-serif',strokeStyle:'',fillStyle:'',lineWidth:1,textAlign:'left',textBaseline:'alphabetic',globalAlpha:1,
          save(){},restore(){},
          beginPath(){path=[];},moveTo(x:number,y:number){path.push({x,y});},lineTo(x:number,y:number){path.push({x,y});},
          setLineDash(){},
          stroke(){for(let i=1;i<path.length;i++)segs.push({x1:path[i-1]!.x,y1:path[i-1]!.y,x2:path[i]!.x,y2:path[i]!.y});},
          strokeRect(){},drawImage(){},
          measureText(word:string){
            const size=Array.from(word).reduce((s,ch)=>s+(/[0-9]/.test(ch)?.556:/[. ]/.test(ch)?.278:ch.codePointAt(0)!>0x7f?1:.6),0)*parseFloat(this.font);
            return {width:size,actualBoundingBoxLeft:size/2,actualBoundingBoxRight:size/2,actualBoundingBoxAscent:5,actualBoundingBoxDescent:5};
          },
          fillText(word:string,x:number,y:number){marks.push({word,x,y,font:this.font,color:this.fillStyle});},
        };
        const prior=Object.getOwnPropertyDescriptor(globalThis,'document');
        Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({width:0,height:0,
          getContext:()=>({createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})})}});
        try{
          opticsWaveInterferencePlugin.renderCanvas!(g as unknown as CanvasRenderingContext2D,
            opticsWaveInterferencePlugin.engine.createInitialState(p),p,vp,new Set(['apparatus','fringes','intensityCurve']));
        }finally{
          if(prior)Object.defineProperty(globalThis,'document',prior);
          else Reflect.deleteProperty(globalThis,'document');
        }
        const m=createWorldMapper(vp);
        const tickWords=['0.0','5.0','10.0','15.0','20.0'];
        const tickMarks=tickWords.map(w=>marks.find(v=>v.word===w)!);
        expect(tickMarks.every(Boolean)).toBe(true);
        expect(Math.max(...tickMarks.map(t=>t.y))-Math.min(...tickMarks.map(t=>t.y))).toBeLessThanOrEqual(1);
        const boxOf=(mk:Mark)=>{const w=g.measureText(mk.word).width;const h=Math.ceil(parseFloat(mk.font))+3;return {left:mk.x-w/2,right:mk.x+w/2,top:mk.y-h/2,bottom:mk.y+h/2};};
        const zeroScale=boxOf(marks.find(v=>v.word==='0')!);
        const zeroTick=boxOf(tickMarks[0]!);
        expect(zeroScale.right<zeroTick.left||zeroScale.bottom<zeroTick.top).toBe(true);
        const axisMark=marks.find(v=>v.word==='x / mm')!;
        const waveMark=marks.find(v=>v.word.startsWith('波长 λ='))!;
        const railY=m.toY(-1.28),railX0=m.toX(-1.6),railX1=m.toX(1.6);
        const hitsRail=(b:Rect)=>b.right>=railX0&&b.left<=railX1&&b.top<=railY+1&&b.bottom>=railY-1;
        expect(hitsRail(boxOf(axisMark))).toBe(false);
        expect(hitsRail(boxOf(waveMark))).toBe(false);
        expect(boxOf(axisMark).top).toBeGreaterThanOrEqual(Math.max(...tickMarks.map(t=>boxOf(t).bottom))-1);
      }
    }
  );
});
