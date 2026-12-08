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
 it('provides spring k only and leaves rigid-body outputs without a fabricated input',()=>{
  const p=resolvePluginParams(model.paramSchema,{scenario:'spring-oscillator'});
  expect(model.getDirectScalarGroups!(p)[0]?.keys).toEqual(['springK']);
  const q=resolvePluginParams(model.paramSchema,{scenario:'newtons-cradle'});
  expect(model.getDirectScalarGroups!(q)).toEqual([]);
 });
});
