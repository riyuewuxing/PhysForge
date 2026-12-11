import { createWorldMapper, resolvePluginParams, type SimulationPluginV2, type Viewport } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { compRigidRollingSlipPlugin } from './plugin.js';
import { rigidRollingPresets } from './presets.js';
import { createInitialState, stepRigidRollingSlip, type RigidRollingParams, type RigidRollingState } from './engine.js';
import { rollingScene, rollingViewBounds, SPEED_SCALE } from './geometry.js';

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

  it('preserves the current input when an inverse pointer is non-finite or overflows',()=>{
    const p=params(0,{scenario:'flat-bowling-slip',v0Mps:7,radiusM:.12,omega0Radps:20});
    const handles=plugin.getControlHandles?.(createInitialState(p),p)??[];
    expect(handles.find(h=>h.id==='initial-velocity')!.onDrag({x:Number.POSITIVE_INFINITY,y:0}).v0Mps).toBe(p.v0Mps);
    expect(handles.find(h=>h.id==='initial-omega')!.onDrag({x:Number.MAX_VALUE,y:0}).omega0Radps).toBe(p.omega0Radps);
    expect(handles.find(h=>h.id==='body-radius')!.onDrag({x:Number.MAX_VALUE,y:Number.MAX_VALUE}).radiusM).toBe(p.radiusM);

    const race=params(0,{scenario:'incline-race',inclineDeg:20}),raceState=createInitialState(race),raceBody=rollingScene(raceState,race).selected;
    const angle=plugin.getControlHandles?.(raceState,race).find(h=>h.id==='incline-angle')!;
    expect(angle.onDrag({x:Number.NaN,y:0}).inclineDeg).toBe(race.inclineDeg);
    expect(angle.onDrag({x:(raceBody.trackStart.x+raceBody.trackEnd.x)/2,y:(raceBody.trackStart.y+raceBody.trackEnd.y)/2}).inclineDeg).toBe(race.inclineDeg);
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
    const body=rollingScene(createInitialState(flat),flat).selected;
    expect(plugin.getDirectScalarGroups?.(flat)[0]?.position).toEqual({x:body.center.x+body.radius+.20,y:body.center.y});
    expect(plugin.getDirectScalarGroups?.(flat)[0]?.keys).toEqual(['shape','massKg','muK']);
    expect(plugin.getParamFields?.(flat).find(f=>f.key==='muK')?.label).toContain('仅打滑段生效');
    expect(plugin.getDirectScalarGroups?.(race)[0]?.keys).toEqual(['shape','massKg','radiusM']);
    expect(plugin.getParamFields?.(race).find(f=>f.key==='radiusM')?.label).toContain('图标不按比例');
  });
});

it('C01 short classroom side margin preserves the identical world/edit contract for a race and a sliding ball',()=>{
  const v:Viewport={width:972,height:509,dpr:1,scale:.65,offsetX:0,offsetY:0};
  for(const scenario of ['flat-bowling-slip','incline-race'] as const){const p=params(0,{scenario});const a=plugin.getDirectScalarGroups!(p,v)[0]!,b=plugin.getDirectScalarGroups!(p)[0]!;const lane=(a as typeof a & {ownerLane?:{x:number;y:number;editorWidth:number}}).ownerLane;
    expect(lane).toBeDefined();expect([a.position,a.keys,a.id]).toEqual([b.position,b.keys,b.id]);expect(lane!.x+12+lane!.editorWidth).toBeLessThan(rollingViewBounds(p,v).left);
    expect(plugin.getDirectScalarGroups!(p,{...v,offsetX:-360})[0]).not.toHaveProperty('ownerLane');}
});

it('keeps the race trigger attached to the actual selected body rather than parking a remote editor across the tracks',()=>{
 const v:Viewport={width:1100,height:580,dpr:1,scale:.75,offsetX:0,offsetY:0};
 for(const shape of ['solid-sphere','solid-cylinder','hollow-sphere','thin-ring'] as const){
   const p=params(0,{scenario:'incline-race',shape}),body=rollingScene(createInitialState(p),p).selected,base=plugin.getDirectScalarGroups!(p)[0]!;
   const g=plugin.getDirectScalarGroups!(p,v)[0]!,m=createWorldMapper(v);
   expect([g.id,g.position,g.keys]).toEqual([base.id,base.position,base.keys]);
   const lane=(g as typeof g&{ownerLane?:{x:number;y:number;editorWidth:number}}).ownerLane;
   if(lane){expect(Math.hypot(lane.x+44-m.toX(body.center.x),lane.y-m.toY(body.center.y))).toBeLessThan(150);expect(lane.x+12+lane.editorWidth).toBeLessThan(rollingViewBounds(p,v).left);}
   if(shape==='thin-ring'||shape==='solid-cylinder')expect(lane).toBeUndefined();
 }
});
