import { resolvePluginParams, type Viewport } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { createInitialState, stepLcRlcOscillation } from './engine.js';
import { stockOverdampedRates } from './overdampedClassroom.js';
import { emLcRlcOscillationPlugin as plugin, lcScene } from './plugin.js';
import { lcRlcPresets } from './presets.js';

const id='rlc-overdamped-decay';
const layers=new Set(['circuit','energyBars']);
function params(presetId:string) {
  const match=lcRlcPresets.find(p=>p.id===presetId);
  if(!match)throw Error('Missing actual fixture '+presetId);
  return resolvePluginParams(plugin.paramSchema,match.params);
}
function label(id:string, width:number, height:number, initialCharge?:number) {
  const base=params(id),p=initialCharge===undefined?base:{...base,initialChargeC:initialCharge},
    s=createInitialState(p),calls:{text:string;font:string}[]=[];
  const no=()=>{};
  const ctx={font:'10px sans-serif',save:no,restore:no,setLineDash:no,beginPath:no,moveTo:no,
    lineTo:no,closePath:no,fill:no,stroke:no,arc:no,fillRect:no,strokeRect:no,
    createLinearGradient:()=>({addColorStop:no}),measureText:(s:string)=>({width:s.length*6}),
    fillText(s:string){calls.push({text:s,font:this.font});}};
  const v:Viewport={width,height,dpr:1,scale:1,offsetX:0,offsetY:0};
  plugin.renderCanvas?.(ctx as unknown as CanvasRenderingContext2D,s,p,v,layers);
  return calls.find(x=>x.text==='q='+s.chargeQ.toFixed(3)+' C')?.font;
}
describe('E09 scoped classroom overdamped presentation',()=>{
  it('replaces a non-applicable period card and waiting caption at the actual passive stock',()=>{
    const p=params(id),s=createInitialState(p),at=stepLcRlcOscillation(s,p,.1).nextState;
    // The inactive driver is present in stored parameters, not applied to this circuit.
    expect(p.driveVoltAmpUm).toBe(10);
    for(const q of [s,at]){
      expect(q.uDriveV).toBe(0);expect(q.sourceWorkJ).toBe(0);
      expect(q.dampedPeriod).toBeUndefined();expect(q.measuredPeriod).toBeNull();
      const rows=plugin.formatFormulas?.(q,p)??[];
      expect(rows.map(item=>item.id)).toEqual(['lc-overdamped-roots','lc-kvl','lc-energy']);
      expect(rows[0]).toMatchObject({label:'过阻尼 · 两个负实根 · 无振荡周期',
        substitutedLatex:'\\lambda_+=-1.528\\,\\mathrm{s}^{-1},\\;\\lambda_-=-10.472\\,\\mathrm{s}^{-1}'});
      expect(rows[2]?.latex).toBe('E_C+E_L+Q_{\\rm heat}=E_0+W_s');
    }
    const diagram=plugin.exportDiagramIR?.(at,p);
    expect(diagram?.primitives).toContainEqual(expect.objectContaining({kind:'text',text:'过阻尼衰减 · 无振荡周期'}));
    expect(diagram?.primitives.some(q=>q.kind==='text'&&q.text.includes('等待两次'))).toBe(false);
  });
  it('uses the new rates after a real available resistance change, with an unchanged root product',()=>{
    const p={...params(id),resistanceR:3.2},s=createInitialState(p);
    const k=stockOverdampedRates(s,p);
    expect(k?.slow).toBeCloseTo(-6.4+Math.sqrt(40.96-16),12);
    expect(k?.fast).toBeCloseTo(-6.4-Math.sqrt(40.96-16),12);
    expect(k?k.slow*k.fast:0).toBeCloseTo(16,12);
    expect(plugin.formatFormulas?.(s,p)[0]?.substitutedLatex)
      .toBe('\\lambda_+=-1.404\\,\\mathrm{s}^{-1},\\;\\lambda_-=-11.396\\,\\mathrm{s}^{-1}');
  });
  it.each(['rlc-critical-decay','rlc-damped-decay','lc-free-energy-exchange','rlc-series-resonance-peak'])
    ('does not inject overdamped roots or captions into %s',preset=>{
      const p=params(preset),s=createInitialState(p);
      expect(stockOverdampedRates(s,p)).toBeNull();
      expect(plugin.formatFormulas?.(s,p).some(q=>q.id==='lc-overdamped-roots')).toBe(false);
      expect(lcScene(s,p,layers).some(q=>q.primitive.kind==='text'&&q.primitive.text==='过阻尼衰减 · 无振荡周期')).toBe(false);
    });
  it('rejects a different initial boundary, inconsistent initial i, real drive, or actual critical resistance',()=>{
    const p=params(id),s=createInitialState(p),critical={...p,resistanceR:2},differentCharge={...p,initialChargeC:.75};
    expect(stockOverdampedRates(createInitialState(critical),critical)).toBeNull();
    expect(stockOverdampedRates(createInitialState(differentCharge),differentCharge)).toBeNull();
    expect(stockOverdampedRates({...s,currentI:.2},p)).toBeNull();
    expect(stockOverdampedRates({...s,uDriveV:.2},p)).toBeNull();
  });
  it('scales the exact stock and keeps the non-stock critical initial charge negative at 11px',()=>{
    expect(label(id,1024,576)).toBe('11px sans-serif');
    expect(label(id,3840,2160)).toBe('20px sans-serif');
    expect(label('rlc-critical-decay',3840,2160,.6)).toBe('11px sans-serif');
  });
});
