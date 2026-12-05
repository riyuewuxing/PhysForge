import { resolvePluginParams, type Viewport } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { computeLcNaturalOmega, createInitialState, stepLcRlcOscillation } from './engine.js';
import { isLosslessDetunedClassroom, losslessDetunedStatus, losslessDetunedSuperposition, losslessDetunedSvgTitle } from './losslessDetunedClassroom.js';
import { emLcRlcOscillationPlugin as plugin, lcScene } from './plugin.js';
import { lcRlcPresets } from './presets.js';

const id='lc-lossless-detuned',layers=new Set(['circuit','energyBars','phasorPlot']);
function presetParams(id:string){
  const p=lcRlcPresets.find(x=>x.id===id);
  if(!p)throw Error('Expected stock '+id);
  return resolvePluginParams(plugin.paramSchema,p.params);
}
function font(width:number,height:number,p=presetParams(id),dpr=1){
  const noop=()=>{},marks:string[]=[];
  const ctx={font:'',save:noop,restore:noop,setLineDash:noop,beginPath:noop,closePath:noop,moveTo:noop,lineTo:noop,
    fill:noop,stroke:noop,arc:noop,fillRect:noop,strokeRect:noop,
    createLinearGradient:()=>({addColorStop:noop}),measureText:(s:string)=>({width:s.length*6}),
    fillText(s:string){if(s.startsWith('q='))marks.push(this.font);}};
  const v:Viewport={width,height,dpr,scale:1,offsetX:0,offsetY:0};
  plugin.renderCanvas?.(ctx as unknown as CanvasRenderingContext2D,createInitialState(p),p,v,layers);
  return marks[0];
}
describe('lossless detuned time response is not its bounded periodic particular term',()=>{
  it('separates real zero-initial-state charge, signed current and intact non-decaying free term',()=>{
    const p=presetParams(id),s=createInitialState(p),z=stepLcRlcOscillation(s,p,.05).nextState;
    expect(isLosslessDetunedClassroom(p)).toBe(true);
    expect([s.chargeQ,s.currentI,s.initialEnergyJ,s.reference.responseKind]).toEqual([0,0,0,2]);
    expect(s.reference.steadyCurrentPeak).toBeUndefined();
    const mark=plugin.formatFormulas?.(z,p)??[];
    expect(mark[0]).toMatchObject({id:'lc-reference',label:'零初态实际电荷 · 特解与自由项'});
    expect(mark[0]?.latex).toContain('\\cos(\\omega t)-\\cos(\\omega_0 t)');
    expect(mark[0]?.substitutedLatex).toContain('\\Delta X=-1.500\\,\\Omega');
    expect(mark[0]?.substitutedLatex).toContain('I_{p,m}=6.667\\,\\mathrm A');
    expect(mark[0]?.substitutedLatex).toContain('\\arg Z=-1.571\\,\\mathrm{rad}');
    expect(mark[0]?.substitutedLatex).not.toMatch(/Q_\{\\rm env\}|T_\{\\rm meas\}|\\infty/);
    expect(mark[1]?.substitutedLatex).toContain('i=1.954\\,\\mathrm A,\\;q=0.049\\,\\mathrm C');
    expect(mark[2]?.substitutedLatex).toContain('W_s=0.489\\,\\mathrm J');
    const a=lcScene(z,p,layers).flatMap(m=>m.primitive.kind==='text'?[m.primitive.text]:[]);
    expect(a).toContain(losslessDetunedStatus);expect(a).toContain(losslessDetunedSuperposition);
    expect(a.filter(s=>s.includes('6.667 A'))).toEqual(['特解 6.667 A · 非实际峰值']);
    expect(a).toContain('自然频率 ω₀=6.32 rad/s');
    const svg=plugin.exportDiagramIR?.(z,p);
    expect(svg?.title).toBe(losslessDetunedSvgTitle);
    expect(svg?.primitives.filter(m=>m.kind==='polyline').map(m=>m.points.length)).toEqual([81,41]);
  });
  it('preserves compact size, and uses a readable charge font in true UHD ordinary and generated Story canvases',()=>{
    expect(font(1024,528)).toBe('11px sans-serif');
    expect(font(1024,528,presetParams(id),2)).toBe('11px sans-serif');
    expect(font(3744,2044)).toBe('20px sans-serif');expect(font(3840,1968)).toBe('20px sans-serif');
  });
  it('leaves all other stock keys and the real edited frequency outside this dedicated UI',()=>{
    const p=presetParams(id);
    for(const q of [...lcRlcPresets.filter(x=>x.id!==id).map(x=>presetParams(x.id)),{...p,driveOmega:computeLcNaturalOmega(p)},
      {...p,driveOmega:8},{...p,driveVoltAmpUm:8},{...p,resistanceR:.8}]){
      expect(isLosslessDetunedClassroom(q)).toBe(false);
      const u=createInitialState(q),f=plugin.formatFormulas?.(u,q)??[];
      expect(f[0]?.label).not.toBe('零初态实际电荷 · 特解与自由项');
      expect(plugin.exportDiagramIR?.(u,q)?.title).not.toBe(losslessDetunedSvgTitle);
    }
    expect(font(3840,1968,{...p,driveOmega:8})).toBe('11px sans-serif');
  });
});
