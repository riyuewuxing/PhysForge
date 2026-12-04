import { describe, expect, it } from 'vitest';
import { createInitialState, type WaveOpticsParams } from './engine.js';
import { waveOpticsPresets } from './presets.js';
import { makeOpticsApparatus, opticsReadout } from './sceneGeometry.js';

const canonical: WaveOpticsParams = {
  mode:'thin-film-wedge', wavelengthNm:589, refractiveIndexN2:1,
  wedgeAngleDeg:0, defectMode:'flat', lensRadiusR:2, slitWidthMicron:4,
  gratingPitchMicron:12, slitCountN:6, halfWaveLoss:true,
};
const {params:authored}=waveOpticsPresets.find(p=>p.id==='wedge-zero-angle')!;
const zero={...canonical,...authored};
const labels=(p:WaveOpticsParams)=>makeOpticsApparatus(p).primitives.flatMap(v=>v.kind==='text'?[v.text]:[]);

describe('O01 zero-angle flat contact annotation',()=>{
  it('keeps actual coincident contact and reports no fictitious thickness or stripe spacing',()=>{
    expect(zero).toEqual(canonical);
    const a=makeOpticsApparatus(zero),t=labels(zero);
    expect(a.valid).toBe(true);
    expect(t).toEqual(['理想平行接触 · h(x) ≡ 0','α=0.000°  n=1.00','h(10 mm) = 0.00 μm','左端','右端']);
    expect(a.gapSamples?.length).toBe(101);
    expect(a.gapSamples?.every(q=>q.gapM===0&&q.upperY===q.lowerY)).toBe(true);
    const surfaces=a.primitives.filter(v=>v.kind==='polyline');
    expect(surfaces.length).toBe(4);
    expect(surfaces[0]).toEqual(surfaces[1]);
    const state=createInitialState(zero);
    expect(state.centerIntensity).toBe(0);
    expect(state.metrics.wedgeSpacingMm).toBeUndefined();
    expect(opticsReadout(state,zero)).toBe('无有限周期间距');
  });

  it('does not relabel a genuine nonzero wedge or a zero nominal angle with a local defect',()=>{
    for(const p of [
      {...zero,wedgeAngleDeg:.012},
      {...zero,defectMode:'pit' as const},
      {...zero,defectMode:'bump' as const},
    ]){
      const ts=labels(p);
      expect(ts[0]).toBe('劈尖剖面 · 厚度夸大');
      expect(ts.slice(-2)).toEqual(['薄端','厚端']);
      expect(ts.some(t=>t.includes('理想平行接触'))).toBe(false);
    }
  });

  it('does not tie the geometry wording to the chosen reflection phase',()=>{
    expect(labels({...zero,halfWaveLoss:false})).toEqual(labels(zero));
  });
});
