import {describe,it,expect} from 'vitest';
import {compactEndpointTickIndices} from './compactGraphTicks.js';
import type {GraphItem} from './geometry.js';

describe('tiny X01 plot axis labels',()=>{
  it('selects real first and last ticks on each axis, without touching data',()=>{
    const text=(value:string,align:'middle'|'end'):GraphItem=>({role:'tick',primitive:{kind:'text',x:0,y:0,text:value,align}});
    const items:GraphItem[]=[text('0','middle'),text('0.1','middle'),text('0.6','middle'),
      text('-0.5','end'),text('0','end'),text('1.5','end'),
      {role:'measured',primitive:{kind:'circle',cx:0,cy:0,r:.025,fill:true}}];
    expect([...compactEndpointTickIndices(items)]).toEqual([0,2,3,5]);
    expect(items[6]?.role).toBe('measured');
  });
  it('retains a lone tick exactly once and handles empty input',()=>{
    const one:GraphItem[]=[{role:'tick',primitive:{kind:'text',x:0,y:0,text:'0',align:'middle'}}];
    expect([...compactEndpointTickIndices(one)]).toEqual([0]);
    expect([...compactEndpointTickIndices([])]).toEqual([]);
  });
});
