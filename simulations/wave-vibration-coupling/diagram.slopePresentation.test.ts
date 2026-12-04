import { createWorldMapper, resolvePluginParams, type LabelObstacle, type Viewport } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { fitWaveViewport, renderWaveDiagram } from './diagram.js';
import { createInitialState, type WaveCouplingState } from './engine.js';
import { waveVibrationCouplingPlugin } from './plugin.js';

type Dot={x:number;y:number};
type Glyph=Dot & {text:string;font:number;width:number};
const preset=waveVibrationCouplingPlugin.presets.find(x=>x.id==='transverse-slope-rule')!;
const p=resolvePluginParams(waveVibrationCouplingPlugin.paramSchema,preset.params);
const layers=new Set(preset.visibleLayers);
const exactFrames=[
  {t:0,probeDisplacement:.42426406871192845,probeVelocityY:-2.132583810316016},
  {t:.7791666666666651,probeDisplacement:-.006283070469752141,probeVelocityY:3.015763582148442},
  {t:1.4124999999999963,probeDisplacement:-.018846455446865876,probeVelocityY:-3.0144407685693957}
] as const; // Archived real 47084489600 frames 0, 47, 85. No new physical oracle.
const state=(sample:(typeof exactFrames)[number]):WaveCouplingState=>({...createInitialState(p),...sample});
const base=(width:number,height:number,dpr:number):Viewport=>({width,height,dpr,scale:.72,offsetX:0,offsetY:0,theme:'chalkboard'});
// These drive the renderer in a deterministic Node Canvas substitute, not
// browser evidence. Only UHD chrome values come from the old W01 original.
const compact=fitWaveViewport(p,base(690,514,2),{left:30,right:672,top:90,bottom:499})!;
const uhd=fitWaveViewport(p,base(3840,2160,1),{left:30,right:2971,top:90,bottom:2028})!;
const title={x:290.5,y:49,width:449,height:56};
const bigTitle={x:508,y:73,width:884,height:102};
const scope=(v:Viewport,markScale:number,obstacles:LabelObstacle[])=>({...v,w01SlopePresentation:{markScale,obstacles}});

function render(s:WaveCouplingState,v:Viewport){
  const text:Glyph[]=[],strokes:{color:string;path:Dot[]}[]=[],fills:{color:string;path:Dot[]}[]=[];
  let path:Dot[]=[];
  type Style={font:string;fillStyle:string;strokeStyle:string;lineWidth:number;textBaseline:string;textAlign:string;globalAlpha:number;shadowBlur:number;shadowColor:string;lineCap:string;lineJoin:string};
  const stack:Style[]=[];
  const ctx={
    font:'10px sans-serif',fillStyle:'#000000',strokeStyle:'#000000',lineWidth:1,textBaseline:'alphabetic',
    textAlign:'start',globalAlpha:1,shadowBlur:0,shadowColor:'',lineCap:'butt',lineJoin:'miter',
    save(){
      stack.push({font:this.font,fillStyle:this.fillStyle,strokeStyle:this.strokeStyle,lineWidth:this.lineWidth,
        textBaseline:this.textBaseline,textAlign:this.textAlign,globalAlpha:this.globalAlpha,
        shadowBlur:this.shadowBlur,shadowColor:this.shadowColor,lineCap:this.lineCap,lineJoin:this.lineJoin});
    },
    restore(){Object.assign(this,stack.pop());},
    beginPath(){path=[];},moveTo(x:number,y:number){path.push({x,y});},lineTo(x:number,y:number){path.push({x,y});},
    arc(x:number,y:number){path.push({x,y});},closePath(){},setLineDash(){},
    stroke(){strokes.push({color:this.strokeStyle,path:[...path]});},
    fill(){fills.push({color:this.fillStyle,path:[...path]});},
    strokeRect(x:number,y:number,w:number,h:number){strokes.push({color:this.strokeStyle,path:[{x,y},{x:x+w,y:y+h}]});},
    measureText(value:string){
      const px=Number(this.font.match(/([\d.]+)px/)?.[1]);
      return {width:Array.from(value).reduce((w,c)=>w+(c.codePointAt(0)!>127?1:.56),0)*px};
    },
    fillText(value:string,x:number,y:number,maxWidth?:number){
      const font=Number(this.font.match(/([\d.]+)px/)?.[1]);
      text.push({text:value,x,y,font,width:Math.min(this.measureText(value).width,maxWidth??Infinity)});
    }
  };
  renderWaveDiagram(ctx as unknown as CanvasRenderingContext2D,s,p,v,layers);
  return {text,strokes,fills};
}
const glyph=(texts:Glyph[],s:string)=>texts.find(g=>g.text===s)!;
const green='#4ade80';

describe('W01 exact slope-rule direct classroom annotations',()=>{
  it('keeps the nine signed spatial labels on distinct fixed anchors outside both plots at compact and UHD',()=>{
    for(const [v,mark,chrome] of [[compact,1,title],[uhd,1.56,bigTitle]] as const){
      const m=createWorldMapper(v);
      for(const sample of exactFrames){
        const {text}=render(state(sample),scope(v,mark,[chrome]));
        const ticks=Array.from({length:9},(_,i)=>glyph(text,String(i-4)));
        expect(ticks).toHaveLength(9);
        expect(Math.max(...ticks.map(g=>g.y))-Math.min(...ticks.map(g=>g.y))).toBeLessThan(.5);
        for(let j=0;j<ticks.length;j++){
          const x=ticks[j]!;
          expect(x.x).toBeCloseTo(m.toX(j-4),7);
          expect(x.y-x.font/2).toBeGreaterThan(m.toY(-.6)+3);
          expect(x.y+x.font/2).toBeLessThan(m.toY(-1.06)-4);
          expect(x.font).toBeCloseTo(12*mark,5);
        }
        const top=glyph(text,'0.60'),lower=glyph(text,'-0.60');
        expect(top.y).toBeCloseTo(m.toY(.6),6);
        expect(lower.y).toBeCloseTo(m.toY(-.6),6);
        for(const gly of [top,lower]) {
          expect(gly.x+gly.width/2).toBeLessThan(m.toX(-4)-10);
          expect(gly.x-gly.width/2).toBeGreaterThan(8);
        }
        expect(text.find(g=>g.text.startsWith('空间波形'))!.font).toBeCloseTo(Math.round(13*mark*100)/100,5);
        expect(text.find(g=>g.text.startsWith('固定质点 P'))!.font).toBeCloseTo(12*mark,5);
      }
    }
  });
  it('clears the native handle with the same signed arrow and true anchor, without touching the waveform or drawing at zero',()=>{
    const view=scope(compact,1,[title]),m=createWorldMapper(compact);
    for(const sample of exactFrames){
      const s=state(sample);
      const before=render(s,compact),after=render(s,view),oracles=after.fills.filter(f=>f.color===green);
      expect(oracles).toHaveLength(1);
      const tip=oracles[0]!.path[0]!,probe=m.toScreen(p.probeX,s.probeDisplacement);
      expect(tip.x).toBeCloseTo(probe.x,7);
      expect(Math.sign(tip.y-probe.y)).toBe(-Math.sign(sample.probeVelocityY));
      expect(Math.abs(tip.y-probe.y)).toBeGreaterThanOrEqual(22.99999);
      const shaft=after.strokes.find(x=>x.color===green)!;
      expect(shaft.path[0]!.y).toBeCloseTo(probe.y,7);
      expect(shaft.path[0]!.x).toBeCloseTo(probe.x,7);
      expect(after.strokes.filter(x=>x.color!==green)).toEqual(before.strokes.filter(x=>x.color!==green));
      expect(glyph(before.text,'0').font).toBe(11);
    }
    const zero=render({...state(exactFrames[0]),probeVelocityY:0},view);
    expect(zero.fills.some(f=>f.color===green)).toBe(false);
  });
});
