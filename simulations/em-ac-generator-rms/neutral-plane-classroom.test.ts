import { resolvePluginParams, type Viewport } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { createInitialState, stepAcGeneratorRms, type AcGeneratorParams } from './engine.js';
import { emAcGeneratorRmsPlugin as plugin } from './plugin.js';
import { acGeneratorPresets } from './presets.js';

const stock=resolvePluginParams(plugin.paramSchema,acGeneratorPresets[0]!.params);
const fixture=(p:AcGeneratorParams,t:number)=>{
 const b=createInitialState(p);
 return t>0?stepAcGeneratorRms(b,p,t).nextState:b;
};
function labels(p:AcGeneratorParams,t:number,width=1280,height=720){
 const out:{text:string;font:string}[]=[],noop=()=>{};
 const ctx={font:'10px sans-serif',save:noop,restore:noop,beginPath:noop,closePath:noop,setLineDash:noop,
  moveTo:noop,lineTo:noop,arc:noop,fill:noop,stroke:noop,fillRect:noop,createLinearGradient:()=>({addColorStop:noop}),
  measureText:(s:string)=>({width:s.length*7}),fillText(s:string){out.push({text:s,font:this.font});}};
 const v:Viewport={width,height,dpr:1,offsetX:0,offsetY:0,scale:1};
 plugin.renderCanvas?.(ctx as unknown as CanvasRenderingContext2D,fixture(p,t),p,v,new Set(['coil3d','powerFill']));
 return out;
}
describe('stock sine neutral-plane teaching readouts',()=>{
 it.each([0,.25])('calls only the exact intended phase neutral at %s seconds',t=>{
  const real=fixture(stock,t);
  expect(real.fluxWb).toBeCloseTo(t===0?.1:-.1,12);
  expect(real.sourceEmfV).toBeCloseTo(0,12);
  expect(labels(stock,t)).toContainEqual({text:'中性面 · 线圈平面 ⟂ B · e=0',font:'13px sans-serif'});
  const first=plugin.formatFormulas?.(real,stock).find(x=>x.id==='ac-rms-eq');
  expect(first?.label).toBe('θ：从 B 到线圈法线的有向角');
  expect(first?.latex).toContain('\\theta=k\\pi:\\;|\\Phi|=BS,\\ e=0');
  expect(first?.substitutedLatex).toContain('e=0.00');
 });
 it('does not round an off-neutral pose into an exact maximum or a falsely-zero induction',()=>{
  const t=1/240,real=fixture(stock,t),row=labels(stock,t);
  expect(Math.abs(real.fluxWb)).toBeLessThan(.1);
  expect(Math.abs(real.sourceEmfV)).toBeGreaterThan(.6);
  expect(row.some(x=>x.text==='近中性面 · |Φ|≈BS · e≈0')).toBe(true);
  expect(row.some(x=>x.text.endsWith('e=0'))).toBe(false);
 });
 it('does not assign a direction to a zero field, and preserves the half-wave comparison',()=>{
  const zero={...stock,magneticB:0},half={...stock,waveform:'half-wave' as const};
  expect(labels(zero,0).some(x=>x.text==='无磁场 · Φ=0，e=0')).toBe(true);
  expect(plugin.formatFormulas?.(fixture(zero,0),zero).find(x=>x.id==='ac-rms-eq')?.latex).not.toContain('\\theta=k');
  expect(labels(half,0,3840,2160).find(x=>x.text.includes('中性面'))?.font).toBe('13px sans-serif');
  expect(plugin.formatFormulas?.(fixture(half,0),half).find(x=>x.id==='ac-rms-eq')?.latex).toBe('\\begin{gathered}\\Phi=BS\\cos\\theta\\\\e=NBS\\omega\\sin\\theta\\end{gathered}');
 });
 it('keeps the compact ink size and lets the actual sine plot time axis use 20px at 4K',()=>{
  const axis=(w:number,h:number)=>labels(stock,0,w,h).find(x=>x.text.startsWith('t/T'));
  expect(axis(1024,576)?.font).toBe('11px sans-serif');
  expect(axis(3840,2160)?.font).toBe('20px sans-serif');
 });

 it('prints a readable voltage RMS label at the original sine slot, with exact half-wave negative controls',()=>{
  const ir=plugin.exportDiagramIR?.(fixture(stock,0),stock);
  expect(ir?.primitives.filter(p=>p.kind==='polyline').map(p=>p.points.length)).toEqual([81,81,5]);
  expect(ir?.primitives.find(p=>p.kind==='mathLabel')).toEqual({kind:'mathLabel',x:.08,y:.95,text:'Uᵣₘₛ = 8.89 V'});
  const half={...stock,waveform:'half-wave' as const};
  const non=plugin.exportDiagramIR?.(fixture(half,0),half);
  expect(non?.primitives.filter(p=>p.kind==='polyline').map(p=>p.points.length)).toEqual([81,81,81,81,5]);
  expect(non?.primitives.find(p=>p.kind==='mathLabel')).toEqual({kind:'mathLabel',x:.08,y:.95,text:'U_{\\rm rms}=6.28\\,\\mathrm V'});
 });

});
