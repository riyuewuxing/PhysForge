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

function nativeLabelCalls(id: string, width: number, height: number, dpr = 1) {
  const p=params(id),s=createInitialState(p);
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

  it.each(['rlc-damped-decay','rlc-series-resonance-peak'])('keeps the previous loss and source formula and large text baseline for %s',id=>{
    const p=params(id),s=createInitialState(p);
    expect(plugin.formatFormulas?.(s,p).find(item=>item.id==='lc-energy')).toEqual({
      id:'lc-energy',label:'实际功—热账本',latex:'E_C+E_L+Q_{\\rm heat}=E_0+W_s',
      substitutedLatex:'Q_{\\rm heat}=0.000\\,\\mathrm J,\\;W_s=0.000\\,\\mathrm J'
    });
    expect(nativeLabelCalls(id,3840,2160).find(x=>x.text.startsWith('i='))?.font).toBe('11px sans-serif');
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
