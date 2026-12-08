import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { createInitialState, stepElectrostatic, type ElectrostaticParams } from './engine.js';
import { electrostaticPresets } from './presets.js';
import { emElectrostaticFieldPlugin } from './plugin.js';

function preset(id:string):ElectrostaticParams{
  const row=electrostaticPresets.find(item=>item.id===id);
  if(!row)throw new Error('Missing E01 preset '+id);
  return resolvePluginParams(emElectrostaticFieldPlugin.paramSchema,row.params);
}
function handles(p:ElectrostaticParams,state=createInitialState(p)){
  return emElectrostaticFieldPlugin.getControlHandles!(state,p);
}
function handle(p:ElectrostaticParams,id:string,state=createInitialState(p)){
  const found=handles(p,state).find(item=>item.id===id);
  if(!found)throw new Error('Missing E01 control '+id);
  return found;
}

describe('E01 direct manipulation geometry contracts',()=>{
  it('maps visible source-charge positions back to the exact signed schema grid and hides them after motion',()=>{
    const p=preset('dipole-opposite-charges'),state=createInitialState(p);
    const h=handles(p,state);
    expect(h.map(item=>item.id)).toEqual(['q1-pos','q2-pos','initial-particle-y','initial-velocity']);
    const q1=handle(p,'q1-pos'),q2=handle(p,'q2-pos');
    expect(q1.requiredLayer).toBeUndefined(); // Charge symbols are painted even if field overlays are hidden.
    expect(q1.onDrag({x:-9,y:0})).toEqual({x1:-2.2});
    expect(q1.onDrag({x:2,y:0})).toEqual({x1:-.3});
    expect(q2.onDrag({x:-2,y:0})).toEqual({x2:.3});
    expect(q2.onDrag({x:9,y:0})).toEqual({x2:2.2});
    expect(handle(p,'initial-particle-y').requiredLayer).toBe('particle');
    const moved=stepElectrostatic(state,p,.01).nextState;
    expect(handles(p,moved)).toEqual([]);
  });

  it('maps the displayed 0.18 s initial velocity vector to independently snapped vx0/vy0',()=>{
    const p=preset('dipole-opposite-charges'),v=handle(p,'initial-velocity'),origin=v.origin!;
    expect(v.handleKind).toBe('vector');
    expect(v.position).toEqual({x:origin.x+p.v0x*.18,y:origin.y+p.v0y*.18});
    expect(v.hitSegment).toEqual({from:origin,to:v.position});
    expect(v.onDrag({x:origin.x+5*.18,y:origin.y-3*.18})).toEqual({v0x:5,v0y:-3});
    expect(v.onDrag({x:origin.x-99*.18,y:origin.y+99*.18})).toEqual({v0x:-4,v0y:3});
    const threshold={...p,v0x:1,v0y:0};
    expect(handles(threshold).some(item=>item.id==='initial-velocity')).toBe(true);
    const slow={...p,v0x:.8,v0y:0};
    expect(handles(slow).some(item=>item.id==='initial-velocity')).toBe(false);
  });

  it('directly edits the uniform-field particle start height at its rendered t=0 point',()=>{
    const p=preset('uniform-three-point-trisection');
    const y=handle(p,'initial-particle-y');
    expect(y.position).toEqual({x:-1.2,y:p.startY});
    expect(y.requiredLayer).toBe('particle');
    expect(y.onDrag({x:999,y:-99})).toEqual({startY:-1.6});
  });

  it('keeps the tube centerline entry as a fixed boundary instead of exposing a false initial-height control',()=>{
    const tube=preset('deflection-capacitor-tube');
    const state=createInitialState(tube);
    expect(state.py).toBe(0);
    expect(handles(tube,state)).toEqual([]);
    const fields=emElectrostaticFieldPlugin.getParamFields!(tube).map(field=>field.key);
    expect(fields).toContain('uAccelV');
    expect(fields).not.toContain('startY');
  });

});
