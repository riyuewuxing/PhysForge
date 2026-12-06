import {describe,it,expect} from 'vitest';
import {createWorldMapper,resolvePluginParams} from '@physforge/sim-sdk';
import {quantumGeometry,IV_PLOT} from './sceneGeometry.js';
import {createInitialState} from './engine.js';
import {modernPhotoelectricComptonPlugin as plugin} from './plugin.js';
import {photoelectricComptonPresets} from './presets.js';
import {quantumInitialCamera,quantumPanelOffset,quantumViewBounds,QUANTUM_BOUNDS,resolveQuantumSliceCamera} from './sceneBounds.js';
describe('N01 portrait panel translation',()=>{
  const phone={width:390,height:740},wide={width:1440,height:900};
  it('preserves the wide canonical world and fits both portrait mode envelopes',()=>{
    for(const mode of ['photoelectric','compton']){
      expect(quantumViewBounds(mode,wide)).toEqual(QUANTUM_BOUNDS);
      expect(quantumPanelOffset(mode,'apparatus',wide)).toEqual({x:0,y:0});
      const q=quantumInitialCamera(mode,phone),v={...phone,dpr:2,scale:q.scale,offsetX:q.offsetRatioX*phone.width,offsetY:q.offsetRatioY*phone.height};
      const m=createWorldMapper(v),b=quantumViewBounds(mode,phone);
      expect(m.toX(b.minX)).toBeGreaterThanOrEqual(23.99);
      expect(m.toX(b.maxX)).toBeLessThanOrEqual(phone.width-23.99);
      expect(m.toY(b.maxY)).toBeGreaterThanOrEqual(23.99);
      expect(m.toY(b.minY)).toBeLessThanOrEqual(phone.height-23.99);
    }
  });
  it('all actual control handles preserve signed physical values at translated positions',()=>{
    for(const preset of photoelectricComptonPresets){
      const p=resolvePluginParams(plugin.paramSchema,preset.params),s=createInitialState(p);
      const a=plugin.getControlHandles!(s,p);
      const q=quantumInitialCamera(p.mode,phone),v={...phone,dpr:2,scale:q.scale,offsetX:q.offsetRatioX*phone.width,offsetY:q.offsetRatioY*phone.height};
      const b=plugin.getControlHandles!(s,p,v);
      expect(a.length).toBe(b.length);
      for(const h of b){
        const old=a.find(x=>x.id===h.id)!;
        const shift=quantumPanelOffset(p.mode,h.id==='anode-voltage-point'?'characteristic':'apparatus',v);
        expect(h.position.x-old.position.x).toBeCloseTo(shift.x,12);
        expect(h.position.y-old.position.y).toBeCloseTo(shift.y,12);
        expect(h.onDrag(h.position)).toEqual(old.onDrag(old.position));
      }
      if(p.mode==='compton'){
        const h=b[0]!;expect(h.origin).toBeDefined();const o=h.origin!;
        // The pointer is quantized to CSS pixels. A tiny below-axis residual
        // on the left must not map 180 degrees to forward scattering.
        expect(h.onDrag({x:o.x-.8,y:o.y-1e-5})).toEqual({scatterAngleDeg:180});
        expect(h.onDrag({x:o.x+.8,y:o.y-1e-5})).toEqual({scatterAngleDeg:0});
      }
      expect(plugin.exportDiagramIR!(s,p).viewBox).toEqual(QUANTUM_BOUNDS);
    }
  });
});

describe('final chat02 photoelectric clearance',()=>{
  it('fits actual standalone geometry in wide and portrait canvas with 32px margins',()=>{
    for(const mode of ['photoelectric','compton'])for(const size of [{width:1100,height:818},{width:390,height:700},{width:1024,height:540}]){
      const v={...size,dpr:1,...resolveQuantumSliceCamera(mode,size.width,size.height)};
      const m=createWorldMapper(v),b=quantumViewBounds(mode,v);
      expect(m.toX(b.minX)).toBeGreaterThanOrEqual(31.99);
      expect(m.toX(b.maxX)).toBeLessThanOrEqual(v.width-31.99);
      expect(m.toY(b.maxY)).toBeGreaterThanOrEqual(31.99);
      expect(m.toY(b.minY)).toBeLessThanOrEqual(v.height-31.99);
    }
  });
  it('keeps state caption out of the electrodes and places reference legend above the physical graph',()=>{
    for(const preset of photoelectricComptonPresets){
      const p=resolvePluginParams(plugin.paramSchema,preset.params);
      if(p.mode!=='photoelectric')continue;
      const marks=quantumGeometry(createInitialState(p),p).marks;
      const caption=marks.find(m=>m.primitive.kind==='text'&&/有电子被收集|逸出但未收集|无入射光|未过阈 · 无逸出/.test(m.primitive.text))?.primitive;
      const legend=marks.find(m=>m.primitive.kind==='text'&&m.primitive.text.startsWith('虚线：'))?.primitive;
      expect(caption?.kind).toBe('text');
      if(caption?.kind!=='text')throw Error('missing status');
      expect(caption.y).toBeLessThan(-.30);
      expect(caption.y).toBeGreaterThan(-.62);
      if(legend?.kind==='text')expect(legend.y-(IV_PLOT.y+IV_PLOT.height)).toBeGreaterThan(.20);
    }
  });
});
