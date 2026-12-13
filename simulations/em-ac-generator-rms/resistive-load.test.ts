import { resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { emAcGeneratorRmsPlugin as plugin } from './plugin.js';
import { acGeneratorPresets } from './presets.js';
import { createInitialState, stepAcGeneratorRms } from './engine.js';

const saw=acGeneratorPresets.find(p=>p.id==='sawtooth-wave-rms')!;
const p=resolvePluginParams(plugin.paramSchema,saw.params);
const drag=plugin.getControlHandles!(createInitialState(p),p)[0]!;

describe('独立锯齿波的负载标尺',()=>{
  it('a pure resistance drag retains 4K voltage type; a different calibration does not',()=>{
    const font=(loadR:number,freqHz:number)=>{
      const q={...p,loadR,freqHz},labels:{text:string;font:string}[]=[];
      const noop=()=>{};
      const ctx={font:'10px sans-serif',save:noop,restore:noop,beginPath:noop,closePath:noop,setLineDash:noop,
        moveTo:noop,lineTo:noop,arc:noop,fill:noop,stroke:noop,fillRect:noop,createLinearGradient:()=>({addColorStop:noop}),
        measureText:(s:string)=>({width:s.length*7,actualBoundingBoxAscent:10,actualBoundingBoxDescent:3}),
        fillText(text:string){labels.push({text,font:this.font});}};
      plugin.renderCanvas?.(ctx as unknown as CanvasRenderingContext2D,createInitialState(q),q,
        {width:3840,height:2160,dpr:1,offsetX:0,offsetY:0,scale:1},new Set(['powerFill']));
      return labels.find(a=>a.text.startsWith('u / V'))?.font;
    };
    for(const r of [2,10,30]){
      expect(font(r,2)).toBe('22px sans-serif');
      expect(font(r,3)).toBe('13px sans-serif');
    }
  });
  it('changes only load, not waveform calibration, and locks accumulated heat',()=>{
    expect(drag).toMatchObject({id:'resistive-load',requiredLayer:'powerFill'});
    expect(plugin.getDirectScalarGroups!(p)).toEqual([]);
    expect(drag.onDrag(drag.position)).toEqual({loadR:p.loadR});
    expect(drag.onDrag({x:NaN,y:0})).toEqual({loadR:p.loadR});
    expect(drag.onDrag({x:-1e6,y:0})).toEqual({loadR:2});
    expect(drag.onDrag({x:1e6,y:0})).toEqual({loadR:30});
    expect(plugin.getControlHandles!(stepAcGeneratorRms(createInitialState(p),p,.125).nextState,p)).toEqual([]);
  });
  it('maps every legal tick, including endpoints, and checks a full-period Joule integral',()=>{
    for(let i=0;i<=14;i++){
      const R=2+2*i;
      const patch=drag.onDrag({x:-2.25+4.5*(.565+.42*i/14),y:0});
      expect(patch).toEqual({loadR:R});
      const q={...p,loadR:R},s=createInitialState(q);
      const peak=2*Math.PI*q.freqHz*q.turnsN*q.magneticB*q.coilAreaS;
      const average=peak**2/(3*R);
      expect(s.uRmsV).toBeCloseTo(peak/Math.sqrt(3),11);
      expect(s.pAvgW).toBeCloseTo(average,11);
      expect(stepAcGeneratorRms(s,q,1/q.freqHz).nextState.jouleHeatJ).toBeCloseTo(average/q.freqHz,10);
    }
  });
});
