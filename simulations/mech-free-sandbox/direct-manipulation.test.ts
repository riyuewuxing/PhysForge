import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { mechFreeSandboxPlugin as model } from './plugin.js';
import { createInitialState, computeObservables } from './engine.js';

describe('B4 labelled independent inputs in explicitly named classroom modes',()=>{
 it('offers real apparatus parameters rather than moving output velocities or ropes',()=>{
  const p=resolvePluginParams(model.paramSchema,{scenario:'atwood-constrained',massRatio:2,gravity:9.8});
  const s=createInitialState(p);
  const [g]=model.getDirectScalarGroups!(p);
  expect(g?.requiredLayer).toBe('bodies');
  expect(g?.keys).toEqual(['massRatio','gravity']);
  expect(model.getControlHandles!(s,p).every(h=>h.requiredLayer==='bodies')).toBe(true);
  expect(model.getControlHandles!({...s,t:.2},p)).toEqual([]);
  const got=computeObservables(s,p);
  expect(got.constraintTensionN).toBeCloseTo(2*2*9.8/3,7);
 });
 it('offers spring stiffness and ball-contact restitution without dragging outcome velocities',()=>{
  const p=resolvePluginParams(model.paramSchema,{scenario:'spring-oscillator'});
  expect(model.getDirectScalarGroups!(p)[0]?.keys).toEqual(['springK']);
  const q=resolvePluginParams(model.paramSchema,{scenario:'newtons-cradle'});
  const state=createInitialState(q);
  const [contact]=model.getDirectScalarGroups!(q);
  expect(contact).toMatchObject({id:'cradle-track-contact',keys:['restitution'],requiredLayer:'bodies'});
  const disks=state.bodies.filter(b=>b.dynamic);
  expect(disks.map(b=>b.vx)).toEqual([3,0,0,0]);
  expect(contact!.position.x).toBeGreaterThan(disks[0]!.x);
  expect(contact!.position.x).toBeLessThan(disks[1]!.x);
  expect(model.getControlHandles!(state,q)).toEqual([]);
  const edited=resolvePluginParams(model.paramSchema,{scenario:'newtons-cradle',restitution:.25});
  expect(createInitialState(edited).bodies).toEqual(state.bodies);
 });
});
