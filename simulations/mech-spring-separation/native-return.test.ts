import {describe,expect,it} from 'vitest';
import {resolvePluginParams} from '@physforge/sim-sdk';
import {mechSpringSeparationPlugin as plugin} from './plugin.js';
import {createInitialState,stepSpringSeparation} from './engine.js';
import {BLOCK_WIDTH,BLOCK_HEIGHT,springCoordinates} from './diagram.js';
const preset=plugin.presets.find(s=>s.id==='spring-zero-tangent')!;
const p=resolvePluginParams(plugin.paramSchema,preset.params);
const move=(q:typeof p,requested:number)=>{
 const s=createInitialState(q),h=plugin.getControlHandles!(s,q).find(x=>x.id==='initial-compression')!;
 return h.onDrag(springCoordinates(q).point(-requested-BLOCK_WIDTH/2,BLOCK_HEIGHT/2),q).initialComp;
};
describe('M08 draggable face and native classroom controller agree around the true zero-force return',()=>{
 it('round-trips the original and precision-imported anchors and resolves neighbouring centimetres',()=>{
  expect(move(p,.98)).toBe(.98);expect(move(p,.99)).toBe(.99);
  expect(move({...p,initialComp:.99},.98)).toBe(.98);
  expect(move({...p,initialComp:.980001},.980001)).toBe(.980001);
  expect(move(p,.9701)).toBe(.97);expect(move(p,1.002)).toBe(1);
 });
 it('keeps ordinary configurations on the old decimetre lattice and respects both hard limits',()=>{
  expect(move({...p,inclineDeg:0},.981)).toBe(1);
  expect(move(p,.803)).toBe(.8);expect(move(p,1.294)).toBe(1.3);
  expect(move(p,-1)).toBe(0);expect(move(p,2)).toBe(1.8);
 });
 it('returns from a physically different releasing case to a genuine nonseparating tangency',()=>{
  const q1={...p,initialComp:Number(move(p,.99))},q2={...p,initialComp:Number(move(q1,.98))};
  const a=stepSpringSeparation(createInitialState(q1),q1,2).nextState;
  const b=stepSpringSeparation(createInitialState(q2),q2,2).nextState;
  expect(a.separationTime).not.toBeNull();expect(b.separationTime).toBeNull();
 });
});
