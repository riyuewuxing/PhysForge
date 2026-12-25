import { createWorldMapper, resolvePluginParams, type LabelObstacle, type Viewport } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { opticsWaveInterferencePlugin } from './plugin.js';

type NewtonFixtureViewport=Viewport & { o01NewtonClassroom: { fontPx:number; obstacles: readonly LabelObstacle[] } };
type DrawnGlyph={text:string; x:number; y:number; box:LabelObstacle; font:number};
const signedTicks=['-5.0','-2.5','0.0','2.5','5.0'];
const nonOverlap=(a:LabelObstacle,b:LabelObstacle,pad=0)=>
  Math.abs(a.x-b.x)>=(a.width+b.width)/2+pad||Math.abs(a.y-b.y)>=(a.height+b.height)/2+pad;
const compactTitle={x:329.546875,y:49,width:529.09375,height:56};
// These canvas and camera coordinates come from exact archived originals,
// run 47263374230. This stub exercises real renderer/label placement but
// is not a native font test; the new runner originals must check glyph ink.
const compact:NewtonFixtureViewport={width:690,height:514,dpr:2,scale:.85,offsetX:0,offsetY:48.27496,
  theme:'chalkboard',o01NewtonClassroom:{fontPx:12,obstacles:[compactTitle]}};
const uhd:NewtonFixtureViewport={width:2979,height:2059,dpr:1,scale:.85,offsetX:0,offsetY:0,
  theme:'chalkboard',o01NewtonClassroom:{fontPx:18.72,obstacles:[{x:583.546875,y:71.828125,width:1037.09375,height:101.65625}]}};

function drawAt(v:NewtonFixtureViewport,id:string){
  const glyphs:DrawnGlyph[]=[];
  const strokeCalls:{path:{x:number;y:number}[];width:number;color:string}[]=[];
  const styles:string[]=[];
  let drawingPath:{x:number;y:number}[]=[];
  const canvasStub={
    font:'10px sans-serif',lineWidth:1,strokeStyle:'',
    save(){styles.push(this.font);},restore(){this.font=styles.pop()??this.font;},
    beginPath(){drawingPath=[];},
    moveTo(x:number,y:number){drawingPath.push({x,y});},
    lineTo(x:number,y:number){drawingPath.push({x,y});},
    stroke(){strokeCalls.push({path:drawingPath,width:this.lineWidth,color:this.strokeStyle});},
    setLineDash(){},fillRect(){},
    measureText(text:string){
      const font=parseFloat(this.font);
      const width=Array.from(text).reduce((x,ch)=>x+(/[0-9]/.test(ch)?.556:
        /[.-]/.test(ch)?(ch==='.'?.278:.333):ch===' '?.278:ch.codePointAt(0)!>0x7f?1:.6),0)*font;
      return {width};
    },
    fillText(text:string,x:number,y:number){
      const font=parseFloat(this.font);
      glyphs.push({text,x,y,box:{x,y,width:this.measureText(text).width+12,height:Math.ceil(font)+3},font});
    }
  };
  const plugin=opticsWaveInterferencePlugin,preset=plugin.presets.find(p=>p.id===id)!;
  expect(preset).toBeDefined();
  const p=resolvePluginParams(plugin.paramSchema,preset.params);
  // No document exists in this unit fixture; the unchanged annulus raster is
  // covered by the native PNG. The lens, profile plot, ticks and rail use the
  // real renderer and actual label resolver below, not reconstructed boxes.
  plugin.renderCanvas!(canvasStub as unknown as CanvasRenderingContext2D,plugin.engine.createInitialState(p),p,v,new Set(['apparatus','intensityCurve']));
  const tickInk=signedTicks.map(s=>{
    const xs=glyphs.filter(g=>g.text===s);expect(xs).toHaveLength(1);return xs[0]!;
  });
  const tickStrokes=strokeCalls.filter(s=>s.width===1&&s.color==='#cbd5e1'&&s.path.length===2&&
    Math.abs(s.path[0]!.x-s.path[1]!.x)<1e-6);
  const m=createWorldMapper(v),base=m.toY(-.77),tip=m.toY(-.805);
  const actualTicks=tickStrokes.filter(s=>Math.abs(s.path[0]!.y-base)<1e-6&&Math.abs(s.path[1]!.y-tip)<1e-6);
  expect(actualTicks).toHaveLength(5);
  return {glyphs,tickInk,actualTicks,m};
}

describe('O01 Newton signed profile ruler labels',()=>{
  it.each(['newtons-rings-standard','newton-bright-center'])('ties every signed tick to the same compact plotted row for %s',id=>{
    const {glyphs,tickInk,actualTicks,m}=drawAt(compact,id);
    const scaleZero=glyphs.find(g=>g.text==='0')!,scaleOne=glyphs.find(g=>g.text==='1')!;
    expect(scaleZero.y).toBeCloseTo(m.toY(-.77),6);
    expect(scaleOne.y).toBeCloseTo(m.toY(-.01),6);
    const ys=tickInk.map(g=>g.y);
    expect(Math.max(...ys)-Math.min(...ys)).toBeLessThanOrEqual(1);
    for(let i=0;i<tickInk.length;i++){
      const g=tickInk[i]!,tick=actualTicks[i]!;
      expect(g.x).toBeCloseTo(tick.path[1]!.x,6);
      expect(g.y).toBeCloseTo(m.toY(-.88),6);
      expect(g.box.y-g.box.height/2).toBeGreaterThan(tick.path[1]!.y);
      expect(nonOverlap(g.box,scaleZero.box,2)).toBe(true);
      expect(nonOverlap(g.box,compactTitle,2)).toBe(true);
    }
    expect(scaleZero.x).toBeLessThan(m.toX(-2.13));
    expect(scaleZero.box.x-scaleZero.box.width/2).toBeGreaterThan(14);
    expect(scaleOne.x).toBeCloseTo(scaleZero.x,6);
    const axis=glyphs.find(g=>g.text==='径向截面 / mm')!,wave=glyphs.find(g=>g.text.startsWith('波长 λ='))!;
    const rail=m.toY(-1.28);
    expect(axis.box.y+axis.box.height/2).toBeLessThan(rail-15);
    expect(wave.box.y-wave.box.height/2).toBeGreaterThan(rail+15);
  });
  it('leaves the existing wide Y-scale and all five signed labels at their authored anchors',()=>{
    const {glyphs,tickInk,m}=drawAt(uhd,'newtons-rings-standard');
    expect(glyphs.find(g=>g.text==='0')!.x).toBeCloseTo(m.toX(-2.13),6);
    expect(glyphs.find(g=>g.text==='1')!.x).toBeCloseTo(m.toX(-2.13),6);
    expect(tickInk.map(g=>g.font)).toEqual(Array(5).fill(18.72));
    expect(tickInk.every(g=>Math.abs(g.y-m.toY(-.88))<1e-6)).toBe(true);
  });

  it.each(['newtons-rings-standard','newton-bright-center','newton-dense-outer-rings'])(
    'keeps profile-meaning strictly below the lens and clear of the curve and rail in 1280x720 projector mode for %s',
    (id)=>{
      const projVp:Viewport={width:1280,height:720,dpr:1,scale:.85,offsetX:0,offsetY:0,theme:'projector'};
      const glyphs:DrawnGlyph[]=[];
      const segs:{x1:number;y1:number;x2:number;y2:number;color:string;width:number}[]=[];
      const styles:string[]=[];
      let drawingPath:{x:number;y:number}[]=[];
      const ctx={
        font:'10px sans-serif',lineWidth:1,strokeStyle:'',fillStyle:'',globalAlpha:1,
        save(){styles.push(this.font);},restore(){this.font=styles.pop()??this.font;},
        beginPath(){drawingPath=[];},
        moveTo(x:number,y:number){drawingPath.push({x,y});},
        lineTo(x:number,y:number){drawingPath.push({x,y});},
        stroke(){
          for(let i=1;i<drawingPath.length;i++){
            segs.push({x1:drawingPath[i-1]!.x,y1:drawingPath[i-1]!.y,x2:drawingPath[i]!.x,y2:drawingPath[i]!.y,color:this.strokeStyle,width:this.lineWidth});
          }
        },
        setLineDash(){},fillRect(){},
        measureText(text:string){
          const font=parseFloat(this.font);
          const width=Array.from(text).reduce((x,ch)=>x+(/[0-9]/.test(ch)?.556:
            /[.-]/.test(ch)?(ch==='.'?.278:.333):ch===' '?.278:ch.codePointAt(0)!>0x7f?1:.6),0)*font;
          return {width};
        },
        fillText(text:string,x:number,y:number){
          const font=parseFloat(this.font);
          glyphs.push({text,x,y,box:{x,y,width:this.measureText(text).width+12,height:Math.ceil(font)+3},font});
        }
      };
      const plugin=opticsWaveInterferencePlugin,preset=plugin.presets.find(q=>q.id===id)!;
      const p=resolvePluginParams(plugin.paramSchema,preset.params);
      plugin.renderCanvas!(ctx as unknown as CanvasRenderingContext2D,plugin.engine.createInitialState(p),p,projVp,new Set(['apparatus','intensityCurve']));
      const m=createWorldMapper(projVp);
      const meaning=glyphs.find(g=>g.text.startsWith('I/I₀ · '));
      expect(meaning).toBeDefined();
      const lensBottomPx=m.toY(.66);
      const curveTopPx=m.toY(-.01);
      expect(meaning!.box.y-meaning!.box.height/2).toBeGreaterThan(lensBottomPx);
      expect(meaning!.box.y+meaning!.box.height/2).toBeLessThanOrEqual(curveTopPx-2);
      const ticks=signedTicks.map(t=>glyphs.find(g=>g.text===t)!);
      expect(Math.max(...ticks.map(t=>t.y))-Math.min(...ticks.map(t=>t.y))).toBeLessThanOrEqual(1);
      const railY=m.toY(-1.28),railX0=m.toX(-1.6),railX1=m.toX(1.6);
      const axis=glyphs.find(g=>g.text==='径向截面 / mm')!;
      const hitsRail=(b:LabelObstacle)=>b.x+b.width/2>=railX0&&b.x-b.width/2<=railX1&&b.y-b.height/2<=railY+1&&b.y+b.height/2>=railY-1;
      expect(hitsRail(axis.box)).toBe(false);
      expect(hitsRail(glyphs.find(g=>g.text.startsWith('波长 λ='))!.box)).toBe(false);
    }
  );
});
