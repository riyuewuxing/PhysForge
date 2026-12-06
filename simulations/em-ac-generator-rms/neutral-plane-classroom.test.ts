import { resolvePluginParams, type Viewport } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { createInitialState, stepAcGeneratorRms, type AcGeneratorParams } from './engine.js';
import { emAcGeneratorRmsPlugin as plugin, generatorDiagramBounds } from './plugin.js';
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
  measureText:(s:string)=>({width:s.length*7,actualBoundingBoxAscent:10,actualBoundingBoxDescent:3}),fillText(s:string){out.push({text:s,font:this.font});}};
 const v:Viewport={width,height,dpr:1,offsetX:0,offsetY:0,scale:1};
 plugin.renderCanvas?.(ctx as unknown as CanvasRenderingContext2D,fixture(p,t),p,v,new Set(['coil3d','powerFill']));
 return out;
}
function screenMarks(p:AcGeneratorParams,width:number,height:number){
 const out:{text:string;font:string;x:number;y:number}[]=[],noop=()=>{};
 const ctx={font:'10px sans-serif',save:noop,restore:noop,beginPath:noop,closePath:noop,setLineDash:noop,
  moveTo:noop,lineTo:noop,arc:noop,fill:noop,stroke:noop,fillRect:noop,createLinearGradient:()=>({addColorStop:noop}),
  measureText:(s:string)=>({width:s.length*7,actualBoundingBoxAscent:10,actualBoundingBoxDescent:3}),fillText(s:string,x:number,y:number){out.push({text:s,font:this.font,x,y});}};
 const v:Viewport={width,height,dpr:1,offsetX:0,offsetY:0,scale:1};
 plugin.renderCanvas?.(ctx as unknown as CanvasRenderingContext2D,fixture(p,0),p,v,new Set(['coil3d','powerFill']));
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
  expect(first?.latex).toContain('\\theta=k\\pi:\\Phi=\\pm BS');
  expect(first?.latex).toContain('e=0');
  expect(first?.substitutedLatex).toContain('e=0.00');
 });
 it('does not round an off-neutral pose into an exact maximum or a falsely-zero induction',()=>{
  const t=1/240,real=fixture(stock,t),row=labels(stock,t);
  expect(Math.abs(real.fluxWb)).toBeLessThan(.1);
  expect(Math.abs(real.sourceEmfV)).toBeGreaterThan(.6);
  expect(row.some(x=>x.text==='近中性面 · |Φ|≈BS · e≈0')).toBe(true);
  expect(row.some(x=>x.text.endsWith('e=0'))).toBe(false);
 });
 it('does not assign a direction to a zero field or a physical coil to the independent sawtooth',()=>{
  const zero={...stock,magneticB:0},isolated={...stock,waveform:'sawtooth' as const};
  expect(labels(zero,0).some(x=>x.text==='无磁场 · Φ=0，e=0')).toBe(true);
  expect(plugin.formatFormulas?.(fixture(zero,0),zero).find(x=>x.id==='ac-rms-eq')?.latex).not.toContain('\\theta=k');
  const marks=labels(isolated,0,3840,2160);
  expect(marks.find(x=>x.text.startsWith('u / V'))?.font).toBe('22px sans-serif');
  expect(labels({...isolated,freqHz:3},0,3840,2160).find(x=>x.text.startsWith('u / V'))?.font).toBe('13px sans-serif');
  expect(marks.some(x=>x.text==='N'||x.text==='S')).toBe(false);
  expect(marks.some(x=>x.text.includes('中性面'))).toBe(false);
  expect(plugin.formatFormulas?.(fixture(isolated,0),isolated).find(x=>x.id==='ac-rms-eq')?.latex).toBe('A=NBS\\omega');
 });
 it('labels realized square and DC-shifted voltage bounds without changing the voltage zero axis',()=>{
  const d=resolvePluginParams(plugin.paramSchema,acGeneratorPresets.find(q=>q.id==='duty-square-wave-rms')!.params);
  const c=resolvePluginParams(plugin.paramSchema,acGeneratorPresets.find(q=>q.id==='dc-ac-superposition')!.params);
  const voltage=(p:AcGeneratorParams)=>labels(p,0).find(x=>x.text.startsWith('u / V'))?.text;
  expect(voltage(d)).toContain('u / V · 0–12.6 · Urms=6.28');
  expect(voltage({...d,dutyCycleD:0})).toContain('u / V · 0 · Urms=0.00');
  expect(voltage({...d,dutyCycleD:1})).toContain('u / V · 12.6 · Urms=12.57');
  expect(voltage(c)).toContain('u / V · −2.6 至 22.6 · Urms=13.38');
 });
 it('keeps the compact ink size and lets the actual sine plot time axis use 20px at 4K',()=>{
  const axis=(w:number,h:number)=>labels(stock,0,w,h).find(x=>x.text.startsWith('t/T'));
  expect(axis(1024,576)?.font).toBe('11px sans-serif');
  expect(axis(3840,2160)?.font).toBe('20px sans-serif');
 });

 it('prints a readable voltage RMS label at the original sine slot, preserving exact independent-wave output',()=>{
  const ir=plugin.exportDiagramIR?.(fixture(stock,0),stock);
  expect(ir?.primitives.filter(p=>p.kind==='polyline').map(p=>p.points.length)).toEqual([81,81,5]);
  expect(ir?.primitives.find(p=>p.kind==='mathLabel')).toEqual({kind:'mathLabel',x:.08,y:.95,text:'Uᵣₘₛ = 8.89 V'});
  const isolated={...stock,waveform:'sawtooth' as const};
  const non=plugin.exportDiagramIR?.(fixture(isolated,0),isolated);
  expect(non?.primitives.filter(p=>p.kind==='polyline').map(p=>p.points.length)).toEqual([81,81]);
  expect(non?.primitives.find(p=>p.kind==='mathLabel')).toEqual({kind:'mathLabel',x:-2.25,y:.95,text:'Uᵣₘₛ = 7.26 V'});
  const altered={...isolated,freqHz:3};
  const other=plugin.exportDiagramIR?.(fixture(altered,0),altered);
  expect(other?.primitives.find(p=>p.kind==='mathLabel')).toMatchObject({text:expect.stringContaining('U_{\\rm rms}=')});
 });

 it('stacks the physical generator and complete RMS plot in portrait while retaining full size labels',()=>{
  const row=screenMarks(stock,390,844);
  const plane=row.find(q=>q.text.startsWith('中性面')),title=row.find(q=>q.text==='正弦交流 · 负载');
  const voltage=row.find(q=>q.text.startsWith('u / V')),power=row.find(q=>q.text.startsWith('p / W'));
  const phase=row.find(q=>q.text.startsWith('t/T ·'));
  expect(plane&&title&&voltage&&power&&phase).toBeTruthy();
  expect(row.every(q=>Number.isFinite(q.x)&&Number.isFinite(q.y))).toBe(true);
  expect(plane!.y).toBeLessThan(title!.y);
  expect(title!.y+12).toBeLessThan(voltage!.y);
  expect(voltage!.y+12).toBeLessThan(power!.y);
  expect(power!.y+12).toBeLessThan(phase!.y);
  expect(voltage!.font).toBe('13px sans-serif');
  expect(title!.font).toBe('bold 14px sans-serif');
  expect(generatorDiagramBounds(stock,true)).toMatchObject({minX:-2.6,maxX:2.9,minY:-4.80,maxY:.90});
 });

 it('keeps duty-cycle labels separate from the plot in portrait',()=>{
  const duty=resolvePluginParams(plugin.paramSchema,acGeneratorPresets.find(q=>q.id==='duty-square-wave-rms')!.params);
  const row=screenMarks(duty,390,844),phase=row.find(q=>q.text.startsWith('t/T ·'))!,dutyMark=row.find(q=>q.text.startsWith('D='))!;
  expect(row.find(q=>q.text.startsWith('u / V'))?.font).toBe('13px sans-serif');
  expect(row.find(q=>q.text.startsWith('p / W'))?.font).toBe('13px sans-serif');
  expect(row.every(q=>Number.isFinite(q.x)&&Number.isFinite(q.y))).toBe(true);
  expect(dutyMark.y+10).toBeLessThan(phase.y);
 });

});
