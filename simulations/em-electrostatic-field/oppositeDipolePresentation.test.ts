import {resolvePluginParams} from '@physforge/sim-sdk';
import {describe,expect,it} from 'vitest';
import {createInitialState,type ElectrostaticParams} from './engine.js';
import {emElectrostaticFieldPlugin as plugin} from './plugin.js';

function parameters(id:string):ElectrostaticParams {
  const selected=plugin.presets.find(p=>p.id===id);
  if(!selected)throw new Error('missing E01 classroom preset '+id);
  return resolvePluginParams(plugin.paramSchema,selected.params);
}

function control(p:ElectrostaticParams){
  return plugin.getControlHandles?.(createInitialState(p),p)??[];
}

describe('E01 opposite-charge source presentation',()=>{
  it('does not paint idle controls over the signed stocks, keeping the real hit anchors and drag result',()=>{
    const p=parameters('dipole-opposite-charges'),handles=control(p);
    expect(handles.map(h=>[h.id,h.position,h.showWhenIdle])).toEqual([
      ['q1-pos',{x:-1.2,y:0},false],['q2-pos',{x:1.2,y:0},false]
    ]);
    const delta=handles[0]?.onDrag({x:-1.6,y:.5});
    expect(delta).toEqual({x1:-1.6});
    expect(control({...p,...delta})[0]?.showWhenIdle).toBe(false);
    expect(handles[1]?.onDrag({x:1.5,y:-.3})).toEqual({x2:1.5});
  });

  it('retains the default idle control style on the same-sign negative control',()=>{
    const p=parameters('equal-same-sign-charges'),handles=control(p);
    expect(handles).toHaveLength(2);
    expect(handles.every(h=>h.showWhenIdle===undefined)).toBe(true);
  });
});
