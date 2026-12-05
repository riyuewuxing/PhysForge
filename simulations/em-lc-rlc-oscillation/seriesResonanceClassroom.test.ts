import { resolvePluginParams, type Viewport } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { createInitialState, computeLcNaturalOmega } from './engine.js';
import { isSeriesResonanceClassroom } from './seriesResonanceClassroom.js';
import { emLcRlcOscillationPlugin as plugin, lcScene } from './plugin.js';
import { lcRlcPresets } from './presets.js';

const id='rlc-series-resonance-peak',layers=new Set(['circuit','energyBars','phasorPlot']);
function params(id:string) {
  const k=lcRlcPresets.find(x=>x.id===id);
  if(!k)throw Error('Missing stock '+id);
  return resolvePluginParams(plugin.paramSchema,k.params);
}
function font(width:number,height:number) {
  const p=params(id),s=createInitialState(p),calls:{text:string;font:string}[]=[];
  const no=()=>{};
  const c={font:'10px sans-serif',save:no,restore:no,setLineDash:no,beginPath:no,moveTo:no,
    lineTo:no,closePath:no,fill:no,stroke:no,arc:no,fillRect:no,strokeRect:no,
    createLinearGradient:()=>({addColorStop:no}),measureText:(s:string)=>({width:s.length*6}),
    fillText(s:string){calls.push({text:s,font:this.font});}};
  const v:Viewport={width,height,dpr:1,scale:1,offsetX:0,offsetY:0};
  plugin.renderCanvas?.(c as unknown as CanvasRenderingContext2D,s,p,v,layers);
  return calls.find(x=>x.text==='q=0.000 C')?.font;
}
describe('exact E09 driven-resonance teaching presentation',()=>{
  it('separates the actual zero initial i from the theoretical cancellation and 5 A peak',()=>{
    const p=params(id),s=createInitialState(p);
    const rows=plugin.formatFormulas?.(s,p)??[];
    expect(rows[0]?.substitutedLatex).toBe('X_L-X_C=0.000\\,\\Omega,\\;|Z|=2.000\\,\\Omega,\\;I_m=5.000\\,\\mathrm A');
    expect(rows[1]?.substitutedLatex).toBe('i=0.000\\,\\mathrm A,\\;q=0.000\\,\\mathrm C');
    expect(s.currentI).toBe(0);
  });
  it('keeps the computed frequency label anchored to the analytic peak when the selected point moves',()=>{
    const p=params(id),o=computeLcNaturalOmega(p),hit=.36+2.52*(o-1)/34,other={...p,driveOmega:13.2};
    for(const k of [p,other]){
      const s=createInitialState(k),scene=lcScene(s,k,layers);
      const find=(t:string)=>scene.find(x=>x.primitive.kind==='text'&&x.primitive.text.startsWith(t));
      const omega=find('ω₀=');
      if(omega?.primitive.kind!=='text')throw Error('Missing analytic frequency label');
      expect(omega.primitive.x).toBeCloseTo(hit,12);expect(omega.primitive.y).toBeCloseTo(.32,12);
      expect(find('Iₘ(ω)')?.primitive).toMatchObject({y:1.32});expect(find('Iₘ(ω)')?.slot).toBe(2.32);
      expect(scene.some(x=>x.primitive.kind==='circle'&&x.primitive.r===.045&&
        Math.abs(x.primitive.cx-(.36+2.52*(k.driveOmega-1)/34))<1e-10)).toBe(true);
    }
    const row=plugin.formatFormulas?.(createInitialState(other),other)[0];
    expect(row?.substitutedLatex).toContain('X_L-X_C=2.542\\,\\Omega');
    expect(row?.substitutedLatex).not.toContain('I_m=5.000');
  });
  it.each(['rlc-detuned-driven','lc-lossless-resonance','lc-free-energy-exchange','rlc-damped-decay','rlc-critical-decay','rlc-overdamped-decay'])
  ('does not claim the new resonant stock reference on %s',name=>{
    const p=params(name),s=createInitialState(p);
    expect(isSeriesResonanceClassroom(p)).toBe(false);
    expect(plugin.formatFormulas?.(s,p).some(q=>q.label==='稳态参考 · 净电抗与峰值')).toBe(false);
  });
  it('keeps actual compact slots while enlarging the 4K stock quantity',()=>{
    expect(font(1024,576)).toBe('11px sans-serif');
    expect(font(3840,2160)).toBe('20px sans-serif');
  });
});
