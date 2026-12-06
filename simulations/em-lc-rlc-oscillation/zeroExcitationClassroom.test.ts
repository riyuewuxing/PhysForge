import { resolvePluginParams, type Viewport } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { createInitialState, stepLcRlcOscillation } from './engine.js';
import { emLcRlcOscillationPlugin as plugin, lcScene } from './plugin.js';
import { lcRlcPresets } from './presets.js';
import { isZeroExcitationClassroom, zeroExcitationPeriodCaption, zeroExcitationSvgTitle } from './zeroExcitationClassroom.js';

const layers=new Set(['circuit','energyBars','phasorPlot']),id='lc-zero-excitation';
function source(name:string){
  const preset=lcRlcPresets.find(p=>p.id===name);
  if(!preset)throw Error('Expected stock '+name);
  return resolvePluginParams(plugin.paramSchema,preset.params);
}
function font(width:number,height:number,dpr=1,label='q=0.000 C') {
  const p=source(id),s=createInitialState(p),calls:{text:string;font:string}[]=[];
  const no=()=>{};
  const c={font:'10px sans-serif',save:no,restore:no,setLineDash:no,beginPath:no,moveTo:no,lineTo:no,
    closePath:no,fill:no,stroke:no,arc:no,fillRect:no,strokeRect:no,
    createLinearGradient:()=>({addColorStop:no}),measureText:(s:string)=>({width:s.length*6}),
    fillText(text:string){calls.push({text,font:this.font});}};
  const v:Viewport={width,height,dpr,scale:1,offsetX:0,offsetY:0};
  plugin.renderCanvas?.(c as unknown as CanvasRenderingContext2D,s,p,v,layers);
  return calls.find(x=>x.text===label)?.font;
}
describe('actual exact-zero classroom annotations',()=>{
  it('retains physical truth and explicitly declines a measurable period without repeating the status',()=>{
    const p={...source(id),initialChargeC:.5},z=stepLcRlcOscillation(createInitialState(p),p,1/60).nextState;
    expect(isZeroExcitationClassroom(p)).toBe(true);
    expect([z.currentI,z.chargeQ,z.initialEnergyJ,z.measuredPeriod,z.reference.referenceCurrentPeak,z.reference.phaseRad]).toEqual([0,0,0,null,undefined,undefined]);
    const marks=lcScene(z,p,layers).flatMap(x=>x.primitive.kind==='text'?[x.primitive.text]:[]);
    expect(marks.filter(x=>x==='零驱动 · 退化无激发')).toHaveLength(1);
    expect(marks).toContain(zeroExcitationPeriodCaption);
    expect(plugin.exportDiagramIR?.(z,p)?.title).toBe(zeroExcitationSvgTitle);
  });
  it('keeps the compact source labels and only grows with actual teaching dimensions, not DPR',()=>{
    expect(font(1024,576)).toBe('11px sans-serif');
    expect(font(3840,2160)).toBe('20px sans-serif');
    expect(font(3840,2160,2)).toBe('20px sans-serif');
    expect(font(3744,2044)).toBe('20px sans-serif');
    expect(font(3840,1968)).toBe('20px sans-serif');
    expect(font(3840,1968,1,'i=0.000 A')).toBe('19px sans-serif');
  });
  it('does not call an initially zero activated source or a different frequency stock no excitation',()=>{
    const a=source(id),p={...a,driveVoltAmpUm:2},pos=createInitialState(p);
    expect(isZeroExcitationClassroom(p)).toBe(false);
    expect(isZeroExcitationClassroom({...a,driveOmega:4})).toBe(false);
    expect(pos.reference.responseKind).toBe(3);
    expect(plugin.exportDiagramIR?.(pos,p)?.title).not.toBe(zeroExcitationSvgTitle);
    expect(lcScene(pos,p,layers).some(m=>m.primitive.kind==='text'&&m.primitive.text===zeroExcitationPeriodCaption)).toBe(false);
  });
  it.each(['lc-lossless-resonance','lc-lossless-detuned','rlc-detuned-driven','rlc-series-resonance-peak','lc-free-energy-exchange','rlc-damped-decay','rlc-critical-decay','rlc-overdamped-decay'])
    ('leaves the existing neighboring classroom mode %s out of this narrow guard',name=>{
      const p=source(name);
      expect(isZeroExcitationClassroom(p)).toBe(false);
    });
});
