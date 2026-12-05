import { resolvePluginParams, type Viewport } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { createInitialState, stepLcRlcOscillation } from './engine.js';
import { emLcRlcOscillationPlugin as plugin } from './plugin.js';
import { lcRlcPresets } from './presets.js';

function params(id: string) {
  const preset=lcRlcPresets.find(item=>item.id===id);
  if(!preset) throw new Error('Expected LC fixture '+id);
  return resolvePluginParams(plugin.paramSchema,preset.params);
}

function nativeLabelCalls(id: string, width: number, height: number, dpr = 1, initialCharge?:number, driveOmega?:number) {
  const base=params(id),p={...base,initialChargeC:initialCharge??base.initialChargeC,driveOmega:driveOmega??base.driveOmega},s=createInitialState(p);
  const calls:{text:string;font:string;x:number;y:number;maxWidth?:number}[]=[];
  const noop=()=>{};
  // The real render method is called; this spy records semantic slot text/font.
  // It is not a raster or a replacement for the separately retained browser images.
  const ctx={
    font:'10px sans-serif', save:noop, restore:noop, setLineDash:noop, beginPath:noop,
    moveTo:noop, lineTo:noop, closePath:noop, fill:noop, stroke:noop, arc:noop,
    fillRect:noop, strokeRect:noop, createLinearGradient:()=>({addColorStop:noop}),
    measureText:(text:string)=>({width:text.length*6}),
    fillText(text:string,x:number,y:number,maxWidth?:number){calls.push({text,font:this.font,x,y,maxWidth});}
  };
  const viewport:Viewport={width,height,dpr,scale:1,offsetX:0,offsetY:0};
  plugin.renderCanvas?.(ctx as unknown as CanvasRenderingContext2D,s,p,viewport,new Set(['circuit','energyBars','phasorPlot']));
  return calls;
}

describe('E09 ideal LC presentation (not a repeated solver matrix)',()=>{
  it('substitutes both actual field energies with J at stock start and after one physical Step',()=>{
    const p=params('lc-free-energy-exchange'),s=createInitialState(p);
    const after=stepLcRlcOscillation(s,p,1/60).nextState;
    const energy=(state:typeof s)=>plugin.formatFormulas?.(state,p).find(item=>item.id==='lc-energy');
    expect(energy(s)).toMatchObject({
      latex:'E_C+E_L=E_0',substitutedLatex:'E_C=1.250\\,\\mathrm J,\\;E_L=0.000\\,\\mathrm J'
    });
    expect(energy(after)?.substitutedLatex).toBe('E_C=1.236\\,\\mathrm J,\\;E_L=0.014\\,\\mathrm J');
  });

  it.each(['rlc-critical-decay','rlc-detuned-driven','lc-lossless-detuned'])('keeps the same loss and source formula and each target’s correct UHD font for %s',id=>{
    const p=params(id),s=createInitialState(p);
    expect(plugin.formatFormulas?.(s,p).find(item=>item.id==='lc-energy')).toEqual({
      id:'lc-energy',label:'实际功—热账本',latex:'E_C+E_L+Q_{\\rm heat}=E_0+W_s',
      substitutedLatex:'Q_{\\rm heat}=0.000\\,\\mathrm J,\\;W_s=0.000\\,\\mathrm J'
    });
    // Exact critical q0=.5 gained its own visual lesson. Its non-stock q0 negative stays fixed.
    const nonStockCharge=id==='rlc-critical-decay' ? .6 : undefined;
    const font=id==='rlc-detuned-driven'||id==='lc-lossless-detuned' ? '20px sans-serif' : '11px sans-serif';
    expect(nativeLabelCalls(id,3840,2160,1,nonStockCharge).find(x=>x.text.startsWith('i='))?.font).toBe(font);
    if(id==='lc-lossless-detuned')expect(nativeLabelCalls(id,3840,2160,1,undefined,8).find(x=>x.text.startsWith('i='))?.font).toBe('11px sans-serif');
  });

  it('makes the real ideal circuit labels legible only on large teaching surfaces, independent of DPR',()=>{
    const id='lc-free-energy-exchange',find=(w:number,h:number,dpr=1)=>nativeLabelCalls(id,w,h,dpr).find(x=>x.text==='q=0.500 C');
    const compact=find(1024,576),projector=find(3840,2160);
    expect(compact?.font).toBe('11px sans-serif');
    expect(projector?.font).toBe('20px sans-serif');
    expect(find(3840,2160,2)).toEqual(projector);
    expect(find(1280,720)?.font).toBe('11px sans-serif');
  });
});

describe('E09 damped stock zero-initial-current classroom presentation',()=>{
  const p=params('rlc-damped-decay');
  const period=(state:ReturnType<typeof createInitialState>,q= p)=>plugin.formatFormulas?.(state,q).find(f=>f.id==='lc-period');
  it('separates the true theoretical damped period from T0 and waits for a measured crossing pair',()=>{
    const start=createInitialState(p);
    expect(start.currentI).toBe(0);
    expect(start.dampedPeriod).toBeCloseTo(1.026861682334237,12);
    expect(period(start)).toMatchObject({
      latex:'T_d=\\frac{2\\pi}{\\sqrt{(LC)^{-1}-(R/(2L))^2}}',
      substitutedLatex:'T_d=1.027\\,\\mathrm s,\\;T_0=0.993\\,\\mathrm s'
    });
    const measured=stepLcRlcOscillation(start,p,1.95).nextState;
    expect(measured.measuredPeriod).toBeCloseTo(start.dampedPeriod!,7);
    expect(period(measured)?.substitutedLatex).toContain('T_{\\rm meas}=1.027\\,\\mathrm s');
  });
  it('uses the actual edited resistance for theory without changing the passive energy ledger',()=>{
    const q={...p,resistanceR:1}, start=createInitialState(q);
    expect(period(start,q)?.substitutedLatex).toBe('T_d=1.047\\,\\mathrm s,\\;T_0=0.993\\,\\mathrm s');
    const energy=plugin.formatFormulas?.(start,q).find(f=>f.id==='lc-energy');
    expect(energy).toMatchObject({
      latex:'E_C+E_L+Q_{\\rm heat}=E_0+W_s',
      substitutedLatex:'Q_{\\rm heat}=0.000\\,\\mathrm J,\\;W_s=0.000\\,\\mathrm J'
    });
  });
  it('does not teach a damped oscillation period when not available, nor to a different stock initial condition',()=>{
    for(const q of [{...p,resistanceR:0},{...p,resistanceR:2*Math.sqrt(p.inductanceH/p.capacitanceF)},
      {...p,resistanceR:4},{...p,initialChargeC:.4},{...p,capacitanceF:.25},{...p,driveVoltAmpUm:1}]){
      const state=createInitialState(q);
      expect(period(state,q)?.latex).toBe('T_0=2\\pi\\sqrt{LC}');
      expect(period(state,q)?.substitutedLatex).not.toContain('T_d=');
    }
    const start=createInitialState(p);
    expect(period({...start,currentI:.1})?.latex).toBe('T_0=2\\pi\\sqrt{LC}');
  });
  it('keeps compact text and existing slots while enlarging classroom numbers at UHD',()=>{
    const id='rlc-damped-decay',get=(w:number,h:number,dpr=1)=>nativeLabelCalls(id,w,h,dpr).find(x=>x.text==='q=0.500 C');
    expect(get(1024,576)?.font).toBe('11px sans-serif');
    expect(get(1280,720)?.font).toBe('11px sans-serif');
    expect(get(3840,2160)?.font).toBe('20px sans-serif');
    expect(get(3840,2160,2)).toEqual(get(3840,2160));
  });
});
