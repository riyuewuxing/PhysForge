import type { Viewport } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { capacitorLayout, fitCapacitorViewport, fittedCapacitorOwnerLanes } from './layout.js';
import { createInitialState, type CapacitorMillikanParams } from './engine.js';
import { emCapacitorMillikanPlugin } from './plugin.js';
import { capacitorMillikanPresets } from './presets.js';

const stock=capacitorMillikanPresets.find(p=>p.id==='closed-switch-const-u')!.params as CapacitorMillikanParams;
const layers=new Set(['plates','oilDrop','electrometer']);
const fixtures=[
  {width:342,height:756,dpr:1,safe:{left:12,right:330,top:12,bottom:521}},
  {width:370,height:420,dpr:1,safe:{left:26,right:344,top:28,bottom:392}},
];
describe('E02 exact compact local owner shelf',()=>{
  it.each(fixtures)('keeps editors, controls and scientific layout disjoint at $width×$height',({safe,...dims})=>{
    const seed:Viewport={...dims,scale:1,offsetX:0,offsetY:0};
    for(const switchMode of ['closed-const-u','open-const-q'] as const){
      const p={...stock,switchMode},fitted=fitCapacitorViewport(p,seed,safe);
      expect(fitted).not.toBeNull();
      const lanes=fittedCapacitorOwnerLanes(p,fitted!);
      const {boxes,ownerShelf}=capacitorLayout(createInitialState(p),p,fitted!,layers);
      expect(lanes,JSON.stringify({switchMode,safe,ownerShelf,boxes,fitted})).toHaveLength(2);
      const plate=boxes.find(b=>b.id==='top-plate')!;
      expect(plate.right-plate.left).toBeGreaterThan(95);
      const firstInk=Math.min(...boxes.map(b=>b.top));
      for(const lane of lanes!){
        expect(lane.bottom-lane.top).toBe(70);
        expect(firstInk-lane.bottom).toBeGreaterThanOrEqual(7.99);
        expect(lane.top).toBeGreaterThan(safe.top);
        expect(lane.y-15-lane.bottom).toBeGreaterThanOrEqual(3.99);
      }
      expect(lanes![1].x-lanes![0].x).toBe(42);
      const groups=emCapacitorMillikanPlugin.getDirectScalarGroups(p,fitted!);
      expect(groups.map(x=>x.id)).toEqual(switchMode==='closed-const-u'?['capacitor-dielectric','capacitor-source-u0']:['capacitor-dielectric']);
      expect(groups.every(x=>x.ownerLane!==undefined)).toBe(true);
      expect(fittedCapacitorOwnerLanes(p,{...fitted!,offsetY:fitted!.offsetY+1})).toBeUndefined();
      expect(fittedCapacitorOwnerLanes({...p,probeFracP:.8},fitted!)).toBeUndefined();
    }
  });
  it('keeps noncompact and oil-enabled placements unchanged',()=>{
    const v:Viewport={width:1280,height:720,dpr:1,scale:1,offsetX:0,offsetY:0};
    const safe={left:24,right:1256,top:24,bottom:696};
    const outer=fitCapacitorViewport(stock,v,safe);
    expect(outer).not.toBeNull();
    expect(fittedCapacitorOwnerLanes(stock,outer!)).toBeUndefined();
    const active={...stock,oilDropEnabled:true};
    expect(emCapacitorMillikanPlugin.getDirectScalarGroups(active,v).map(x=>x.id)).toEqual(
      ['capacitor-dielectric','capacitor-source-u0','millikan-drop-properties']);
    expect(emCapacitorMillikanPlugin.getDirectScalarGroups(active,v).every(x=>x.ownerLane===undefined)).toBe(true);
  });
});
