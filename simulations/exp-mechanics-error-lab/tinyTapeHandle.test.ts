import {describe,it,expect} from 'vitest';
import {createWorldMapper,resolvePluginParams,type Viewport} from '@physforge/sim-sdk';
import {expMechanicsErrorLabPlugin as plugin} from './plugin.js';
import {tapeY} from './geometry.js';

const stock=plugin.presets.find(x=>x.id==='af-under-compensated-f-intercept')!;
const params=resolvePluginParams(plugin.paramSchema,stock.params);
const state=plugin.engine.createInitialState(params);
const viewport=(width:number,height:number,scale:number):Viewport=>({width,height,scale,offsetX:0,offsetY:0,dpr:1,theme:'chalkboard'});
describe('tiny X01 paper ruler handle',()=>{
 it('moves only vertically by 11 CSS px while preserving the horizontal ruler inverse',()=>{
  const v=viewport(370,220,.37), h=plugin.getControlHandles!(state,params,v)[0]!,old=plugin.getControlHandles!(state,params)[0]!;
  expect(h.position.x).toBe(old.position.x);
  expect((h.position.y-tapeY)*createWorldMapper(v).len(1)).toBeCloseTo(11,8);
  expect(h.onDrag!({x:h.position.x+.1,y:h.position.y})).toEqual(old.onDrag!({x:h.position.x+.1,y:old.position.y}));
 });
 it('keeps finite position under a zero-scale viewport',()=>{
  const h=plugin.getControlHandles!(state,params,viewport(370,220,0))[0]!;
  expect(h.position.y).toBe(tapeY);
 });
 it('does not change a different force-law lesson on a tiny viewport',()=>{
  const other={...params,frictionForceN:.1};
  const otherState=plugin.engine.createInitialState(other);
  const h=plugin.getControlHandles!(otherState,other,viewport(370,220,.37))[0]!;
  expect(h.position.y).toBe(tapeY);
 });
 it('leaves ordinary-size handle position unchanged',()=>{
  const h=plugin.getControlHandles!(state,params,viewport(900,600,.78))[0]!;
  expect(h.position.y).toBe(tapeY);
 });
});
