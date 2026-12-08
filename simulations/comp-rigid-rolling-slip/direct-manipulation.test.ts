import { resolvePluginParams, type SimulationPluginV2 } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { compRigidRollingSlipPlugin } from './plugin.js';
import { rigidRollingPresets } from './presets.js';
import { createInitialState, stepRigidRollingSlip, type RigidRollingParams, type RigidRollingState } from './engine.js';
import { rollingScene, SPEED_SCALE } from './geometry.js';

function params(idx:number, overrides:Partial<RigidRollingParams>={}):RigidRollingParams{
  return resolvePluginParams(compRigidRollingSlipPlugin.paramSchema,{...rigidRollingPresets[idx]!.params,...overrides});
}
const plugin=compRigidRollingSlipPlugin as SimulationPluginV2<RigidRollingParams,RigidRollingState>;

describe('C01 direct manipulation contract',()=>{
  it('maps the displayed signed velocity vectors back to their stepped initial inputs',()=>{
    const p=params(0,{scenario:'flat-bowling-slip',radiusM:.12,v0Mps:7,omega0Radps:0});
    const handles=plugin.getControlHandles?.(createInitialState(p),p)??[];
    expect(handles.map(h=>h.id)).toEqual(['initial-velocity','initial-omega','body-radius']);
    const v=handles.find(h=>h.id==='initial-velocity')!;
    const w=handles.find(h=>h.id==='initial-omega')!;
    expect(v.onDrag({x:4.74*SPEED_SCALE,y:0}).v0Mps).toBe(4.5);
    expect(w.onDrag({x:-43*p.radiusM*SPEED_SCALE,y:0}).omega0Radps).toBe(40);
  });

  it('changes the true flat-body radius from the rendered radius segment, clamped to its declared grid',()=>{
    const p=params(0,{scenario:'flat-bowling-slip',radiusM:.12});
    const state=createInitialState(p),body=rollingScene(state,p).selected;
    const radius=plugin.getControlHandles?.(state,p).find(h=>h.id==='body-radius')!;
    expect(radius.handleKind).toBe('radius');
    expect(radius.hitSegment).toEqual({from:body.center,to:{x:body.center.x,y:body.center.y+body.radius}});
    expect(radius.onDrag({x:body.center.x,y:body.center.y+.20}).radiusM).toBe(.2);
    expect(radius.onDrag({x:body.center.x,y:body.center.y+9}).radiusM).toBe(.3);
  });

  it('maps the actual race-track line angle to the incline grid and prevents mid-run initial edits',()=>{
    const p=params(0,{scenario:'incline-race',inclineDeg:20});
    const state=createInitialState(p),body=rollingScene(state,p).selected;
    const handle=plugin.getControlHandles?.(state,p).find(h=>h.id==='incline-angle')!;
    const origin={x:(body.trackStart.x+body.trackEnd.x)/2,y:(body.trackStart.y+body.trackEnd.y)/2};
    expect(handle.hitSegment).toEqual({from:body.trackStart,to:body.trackEnd});
    const theta=32.5*Math.PI/180;
    expect(handle.onDrag({x:origin.x+Math.cos(theta),y:origin.y-Math.sin(theta)}).inclineDeg).toBe(35);
    expect(plugin.getControlHandles?.(stepRigidRollingSlip(state,p,.02).nextState,p)).toEqual([]);
  });

  it('keeps local scalars honest about the schematic race icon and active slip physics',()=>{
    const flat=params(0,{scenario:'flat-bowling-slip'});
    const race=params(0,{scenario:'incline-race'});
    expect(plugin.getDirectScalarGroups?.(flat)[0]?.keys).toEqual(['shape','massKg','muK']);
    expect(plugin.getParamFields?.(flat).find(f=>f.key==='muK')?.label).toContain('仅打滑段生效');
    expect(plugin.getDirectScalarGroups?.(race)[0]?.keys).toEqual(['shape','massKg','radiusM']);
    expect(plugin.getParamFields?.(race).find(f=>f.key==='radiusM')?.label).toContain('图标不按比例');
  });
});
