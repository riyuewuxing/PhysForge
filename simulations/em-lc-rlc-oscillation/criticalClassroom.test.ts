import { resolvePluginParams, type Viewport } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { createInitialState, stepLcRlcOscillation } from './engine.js';
import { stockCriticalRate } from './criticalClassroom.js';
import { emLcRlcOscillationPlugin as plugin, lcScene } from './plugin.js';
import { lcRlcPresets } from './presets.js';

const id='rlc-critical-decay', caption='临界阻尼 · 无振荡周期', layers=new Set(['circuit','energyBars']);
function params(presetId:string) {
  const match=lcRlcPresets.find(x=>x.id===presetId);
  if(!match)throw Error('Missing fixture '+presetId);
  return resolvePluginParams(plugin.paramSchema,match.params);
}
function label(width:number,height:number) {
  const p=params(id),s=createInitialState(p),calls:{text:string;font:string}[]=[];
  const no=()=>{};
  const c={font:'10px sans-serif',save:no,restore:no,setLineDash:no,beginPath:no,moveTo:no,
    lineTo:no,closePath:no,fill:no,stroke:no,arc:no,fillRect:no,strokeRect:no,
    createLinearGradient:()=>({addColorStop:no}),measureText:(s:string)=>({width:s.length*6}),
    fillText(s:string){calls.push({text:s,font:this.font});}};
  const v:Viewport={width,height,dpr:1,scale:1,offsetX:0,offsetY:0};
  plugin.renderCanvas?.(c as unknown as CanvasRenderingContext2D,s,p,v,layers);
  return calls.find(x=>x.text==='q=0.500 C')?.font;
}
describe('E09 critical stock presentation and neighboring physical boundaries',()=>{
  it('shows the repeated real root with its polynomial/exponential initial-condition term, not a period',()=>{
    const p=params(id),s=createInitialState(p);
    // A native Step is four FIXED_DT=1/240 calls, not a single 1/60 engine call.
    // Match six genuine browser Step clicks at the identical original tolerance.
    let a=s;
    for(let k=0;k<24;k++)a=stepLcRlcOscillation(a,p,1/240).nextState;
    expect(p.driveVoltAmpUm).toBe(10); // stored but the free mode has no effective source
    for(const z of [s,a]){
      expect(stockCriticalRate(z,p)).toBe(-4);
      expect(z.uDriveV).toBe(0);expect(z.sourceWorkJ).toBe(0);
      expect(z.dampedPeriod).toBeUndefined();expect(z.measuredPeriod).toBeNull();
      const rows=plugin.formatFormulas?.(z,p);
      expect(rows?.map(x=>x.id)).toEqual(['lc-critical-repeated-root','lc-kvl','lc-energy']);
      expect(rows?.[0]).toMatchObject({
        latex:'\\lambda_1=\\lambda_2=-\\frac{R}{2L},\\quad q(t)=q_0(1-\\lambda t)e^{\\lambda t}',
        substitutedLatex:'\\lambda_1=\\lambda_2=-4.000\\,\\mathrm{s}^{-1},\\quad i_0=0\\,\\mathrm A'});
      expect(rows?.[2]?.latex).toBe('E_C+E_L+Q_{\\rm heat}=E_0+W_s');
    }
    expect(a.chargeQ).toBeCloseTo(.5*(1+.4)*Math.exp(-.4),10);
    expect(a.currentI).toBeCloseTo(-.8*Math.exp(-.4),10);
    const ir=plugin.exportDiagramIR?.(a,p);
    expect(ir?.title).toBe('RLC 临界阻尼：非振荡衰减与能量');
    expect(ir?.primitives).toContainEqual(expect.objectContaining({kind:'text',text:caption}));
    expect(ir?.primitives.some(x=>x.kind==='text'&&x.text.includes('等待两次'))).toBe(false);
  });
  it.each(['rlc-overdamped-decay','rlc-damped-decay','rlc-series-resonance-peak','lc-free-energy-exchange'])
    ('leaves %s outside the repeated-root formula, caption and title',name=>{
      const p=params(name),s=createInitialState(p);
      expect(stockCriticalRate(s,p)).toBeNull();
      expect(plugin.formatFormulas?.(s,p).some(x=>x.id==='lc-critical-repeated-root')).toBe(false);
      expect(lcScene(s,p,layers).some(x=>x.primitive.kind==='text'&&x.primitive.text===caption)).toBe(false);
      expect(plugin.exportDiagramIR?.(s,p).title).not.toContain('临界阻尼');
    });
  it('changes to the existing distinct roots presentation only on the genuine 2 -> 2.2 Ω transition',()=>{
    const p={...params(id),resistanceR:2.2},s=createInitialState(p);
    expect(s.dampingRegime).toBe(3);
    expect(plugin.formatFormulas?.(s,p)[0]?.id).toBe('lc-overdamped-roots');
    expect(stockCriticalRate(s,p)).toBeNull();
    const earlier={...p,resistanceR:1.8};
    expect(createInitialState(earlier).dampingRegime).toBe(1);
    expect(stockCriticalRate(createInitialState(earlier),earlier)).toBeNull();
  });
  it('dismisses nonstock initial charge/current or actual applied voltage',()=>{
    const p=params(id),s=createInitialState(p),q={...p,initialChargeC:.6};
    expect(stockCriticalRate(createInitialState(q),q)).toBeNull();
    expect(stockCriticalRate({...s,currentI:.1},p)).toBeNull();
    expect(stockCriticalRate({...s,uDriveV:.1},p)).toBeNull();
  });
  it('keeps the compact label and boosts it in the existing UHD slot',()=>{
    expect(label(1024,576)).toBe('11px sans-serif');
    expect(label(3840,2160)).toBe('20px sans-serif');
  });
});
