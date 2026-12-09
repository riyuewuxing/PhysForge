import {describe,expect,it} from 'vitest';
import type {Viewport} from '@physforge/sim-sdk';
import {chaosNormalCoriolisPresets} from './presets.js';
import {compChaosNormalCoriolisPlugin as plugin} from './plugin.js';
import {createInitialState,stepChaosNormalCoriolis,normalQuantities,type ChaosNormalCoriolisParams} from './engine.js';

const stock=chaosNormalCoriolisPresets.find(q=>q.id==='coupled-normal-modes-beat')?.params as ChaosNormalCoriolisParams;
if(stock.mode!=='normal-modes')throw Error('named stock did not resolve to two ideal coupled oscillators');
const lane=(w:number,h:number)=>{
 const v={width:w,height:h,dpr:1,scale:.4,offsetX:0,offsetY:0} as Viewport;
 const g=plugin.getDirectScalarGroups?.(stock,v)?.find(q=>q.id==='normal-mode-inputs');
 return (g as typeof g & {ownerLane?:{top:number;bottom:number;editorWidth:number}})?.ownerLane;
};
describe('real coupled classroom stock only',()=>{
 it('retains an ordinary field on short stages and locates the actual verified tall/paired slots',()=>{
   expect(lane(370,220)).toBeUndefined();expect(lane(342,552)).toBeUndefined();
   expect(lane(342,756)).toMatchObject({top:6,bottom:82,editorWidth:195});
   expect(lane(972,706)).toMatchObject({top:6,bottom:74,editorWidth:190});
   expect(lane(1004,399)).toMatchObject({top:6,bottom:74,editorWidth:190});
 });
 for(const normalExcite of ['symmetric','antisymmetric'] as const)it(normalExcite+' modal energy stays in the occupied normal coordinate',()=>{
   const p={...stock,normalExcite};let s=createInitialState(p);
   const a=normalQuantities(s,p),sign=normalExcite==='symmetric'?1:-1;
   expect(a.w1).toBeCloseTo(5,11);expect(a.w2).toBeCloseTo(Math.sqrt(45),11);
   expect(a.x2).toBeCloseTo(sign*a.x1,11);expect(sign===1?a.Es:a.Ea).toBeCloseTo(sign===1?9:16.2,10);
   for(let j=0;j<60;j++)s=stepChaosNormalCoriolis(s,p,1/600).nextState;
   const b=normalQuantities(s,p);expect(b.x2).toBeCloseTo(sign*b.x1,11);
   expect(sign===1?b.Ea:b.Es).toBeCloseTo(0,10);expect(Math.abs(b.E-a.E)/a.E).toBeLessThan(.0001);
 });
});
