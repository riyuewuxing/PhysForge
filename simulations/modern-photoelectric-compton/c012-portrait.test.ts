import {describe,it,expect} from 'vitest';
import {createWorldMapper,resolvePluginParams} from '@physforge/sim-sdk';
import {createInitialState} from './engine.js';
import {modernPhotoelectricComptonPlugin as plugin} from './plugin.js';
import {photoelectricComptonPresets} from './presets.js';
import {quantumInitialCamera,quantumPanelOffset,quantumViewBounds,QUANTUM_BOUNDS} from './sceneBounds.js';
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
