import { resolvePluginParams, type Viewport } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { createInitialState, stepAcGeneratorRms, type AcGeneratorParams } from './engine.js';
import { emAcGeneratorRmsPlugin as plugin } from './plugin.js';
import { acGeneratorPresets } from './presets.js';

const stock=resolvePluginParams(plugin.paramSchema,acGeneratorPresets.find(p=>p.id==='full-wave-rectifier-rms')!.params);
const at=(p:AcGeneratorParams,t:number)=>{
 const s=createInitialState(p);return t>0?stepAcGeneratorRms(s,p,t).nextState:s;
};
function ink(p:AcGeneratorParams,t:number,width=1280,height=720){
 const calls:{text:string;font:string}[]=[],nothing=()=>{};
 const c={font:'10px sans-serif',save:nothing,restore:nothing,beginPath:nothing,closePath:nothing,setLineDash:nothing,
  moveTo:nothing,lineTo:nothing,arc:nothing,fill:nothing,stroke:nothing,fillRect:nothing,createLinearGradient:()=>({addColorStop:nothing}),
  measureText:(s:string)=>({width:s.length*7}),fillText(text:string){calls.push({text,font:this.font});}};
 const v:Viewport={width,height,dpr:1,offsetX:0,offsetY:0,scale:1};
 plugin.renderCanvas?.(c as unknown as CanvasRenderingContext2D,at(p,t),p,v,new Set(['coil3d','powerFill']));
 return calls;
}
describe('ideal full-wave rectifier classroom wording',()=>{
 it('separates the true signed source and nonnegative load, and only gives a finite minimum period for nonzero amplitude',()=>{
  const t=1/3,s=at(stock,t),normal=plugin.formatFormulas?.(s,stock);
  expect(s.sourceEmfV).toBeLessThan(-10);
  expect(s.uInstV).toBeCloseTo(-s.sourceEmfV,12);
  expect(s.uRmsV).toBeCloseTo(8.885765876316732,12);
  expect(normal?.[0]?.latex).toContain('u=\\left|e\\right|');
  expect(normal?.[0]?.latex).toContain('T_u=\\tfrac{T}{2}');
  expect(normal?.[0]?.substitutedLatex).toContain('e=-10.88');
  expect(normal?.[2]?.substitutedLatex).toContain('u=10.88');
  expect(ink(stock,t).map(l=>l.text)).toContain('u / V · 0–12.6 · Urms=8.89');
  expect(ink(stock,t).map(l=>l.text)).toContain('t/T · 源 T=0.50 s · Tᵤ=0.25 s');
  for(const zero of [{...stock,freqHz:0},{...stock,magneticB:0}]) {
   const f=plugin.formatFormulas?.(at(zero,0),zero);
   expect(f?.[0]?.latex).toContain('u=\\left|e\\right|');
   expect(f?.[0]?.latex).not.toContain('T_u=');
   expect(ink(zero,0).some(x=>x.text.includes('Tᵤ='))).toBe(false);
  }
 });
 it('does not turn nonzero near-neutral induction into an exact maximum',()=>{
  const near=at(stock,.25-1/240);
  expect(Math.abs(near.fluxWb)).toBeLessThan(.1);
  expect(Math.abs(near.sourceEmfV)).toBeGreaterThan(.6);
  expect(ink(stock,.25-1/240).map(x=>x.text)).toContain('近中性面 · |Φ|≈BS · e≈0');
  expect(ink(stock,.25).map(x=>x.text)).toContain('中性面 · 线圈平面 ⟂ B · e=0');
 });
 it('distinguishes each rectifier’s physically different period while keeping the full-wave font gate',()=>{
  const u=(q:AcGeneratorParams,w:number,h:number)=>ink(q,0,w,h).find(x=>x.text.startsWith('t/T'));
  expect(u(stock,1024,576)?.font).toBe('11px sans-serif');
  expect(u(stock,3840,2160)?.font).toBe('20px sans-serif');
  const half={...stock,waveform:'half-wave' as const};
  expect(u(half,1024,576)).toEqual({text:'t/T · 源 T=0.50 s · Tᵤ=T',font:'11px sans-serif'});
  expect(u(half,3840,2160)).toEqual({text:'t/T · 源 T=0.50 s · Tᵤ=T',font:'20px sans-serif'});
  const hc=plugin.formatFormulas?.(at(half,0),half)?.[0]?.latex;
  expect(hc).toBe('\\begin{gathered}\\Phi=BS\\cos\\theta\\\\e=NBS\\omega\\sin\\theta\\\\u=\\max(0,e),\\quad T_u=T\\end{gathered}');
  expect(hc).not.toContain('\\tfrac{T}{2}');
 });
 it('prints a readable RMS number without substituting the actual two-lobed load and power polylines',()=>{
  const p=plugin.exportDiagramIR?.(at(stock,1/3),stock);
  expect(p?.primitives.filter(x=>x.kind==='polyline').map(x=>x.points.length)).toEqual([81,81,81,81,5]);
  expect(p?.primitives.find(x=>x.kind==='mathLabel')).toEqual({kind:'mathLabel',x:.08,y:.95,text:'Uᵣₘₛ = 8.89 V'});
  expect(p?.primitives.find(x=>x.kind==='text'&&x.text.includes('源 e'))).toMatchObject({text:'源 e = -10.88 V'});
 });
});
