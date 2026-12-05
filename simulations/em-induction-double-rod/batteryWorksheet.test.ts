import {resolvePluginParams} from '@physforge/sim-sdk';
import {describe,expect,it} from 'vitest';
import {createInitialState,type InductionParams} from './engine.js';
import {emInductionDoubleRodPlugin as plugin} from './plugin.js';

function paramsFor(id:string):InductionParams{
  const preset=plugin.presets.find(p=>p.id===id);
  if(!preset)throw new Error('missing E04 fixture '+id);
  return resolvePluginParams(plugin.paramSchema,preset.params);
}
function irFor(p:InductionParams){
  const result=plugin.exportDiagramIR?.(createInitialState(p),p);
  if(!result)throw new Error('missing E04 DiagramIR');
  return result;
}

describe('E04 battery worksheet polarity',()=>{
  it('places the long positive terminal on the upper lead, from which driven conventional current exits',()=>{
    const p=paramsFor('single-rod-battery-drive'),ir=irFor(p);
    const source=ir.primitives.find(x=>x.kind==='circuitElement');
    expect(source).toMatchObject({kind:'circuitElement',element:'battery',label:'E',y1:+p.railWidth/2,y2:-p.railWidth/2});
    const upper=ir.primitives.find(x=>x.kind==='arrow'&&x.y1===+p.railWidth/2&&x.y2===+p.railWidth/2);
    const lower=ir.primitives.find(x=>x.kind==='arrow'&&x.y1===-p.railWidth/2&&x.y2===-p.railWidth/2);
    expect(upper?.kind==='arrow'&&upper.x2>upper.x1).toBe(true);
    expect(lower?.kind==='arrow'&&lower.x2<lower.x1).toBe(true);
  });

  it('keeps other circuit terminals and the double-rod topology unchanged',()=>{
    const capacitor=paramsFor('single-rod-capacitor');
    for(const circuitLoad of ['capacitor','resistor'] as const){
      const ir=irFor({...capacitor,circuitLoad});
      const load=ir.primitives.find(x=>x.kind==='circuitElement');
      expect(load).toMatchObject({kind:'circuitElement',element:circuitLoad,label:circuitLoad==='capacitor'?'C':'R',
        y1:-capacitor.railWidth/2,y2:+capacitor.railWidth/2});
    }
    const dual=irFor(paramsFor('double-rod-momentum-conservation'));
    expect(dual.primitives.some(x=>x.kind==='circuitElement')).toBe(false);
  });
});
