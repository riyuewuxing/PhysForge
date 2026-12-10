import {describe,expect,it} from 'vitest';
import type {Viewport} from '@physforge/sim-sdk';
import {placeManualCapacitorOwnerLanes,capacitorLayout,fitCapacitorViewport, type CapSafeRect} from './layout.js';
import {createInitialState,type CapacitorMillikanParams} from './engine.js';
import {capacitorMillikanPresets} from './presets.js';
import {emCapacitorMillikanPlugin as plugin} from './plugin.js';

const p=capacitorMillikanPresets.find(x=>x.id==='closed-switch-const-u')!.params as CapacitorMillikanParams;
const layers=new Set(['plates','oilDrop','electrometer']);
const poses=[
  { host:'web' as const,v:{width:342,height:756,dpr:1,scale:.6081799253,offsetX:37.8643,offsetY:-112.8036},
    clip:{left:1,top:1,right:341,bottom:755},
    occupied:[{left:12,top:533,right:330,bottom:679},{left:13,top:684,right:195,bottom:742}]},
  { host:'file-origin' as const,v:{width:370,height:420,dpr:1,scale:.4377907052,offsetX:40.2088,offsetY:1.2293},
    clip:{left:1,top:1,right:369,bottom:419},occupied:[]},
];
const separated=(a:CapSafeRect,b:CapSafeRect,margin=0)=>a.right+margin<=b.left||a.left>=b.right+margin||a.bottom+margin<=b.top||a.top>=b.bottom+margin;
describe('E02 truthful manual scalar controls using the current measured host clip',()=>{
  it.each(poses)('derives two disjoint usable lanes for the observed $host camera',({v,clip,occupied,host})=>{
    const rows=placeManualCapacitorOwnerLanes(p,v,{clip,occupied});
    expect(rows,JSON.stringify(capacitorLayout(createInitialState(p),p,v,layers).boxes)).toHaveLength(2);
    const g=plugin.getDirectScalarGroups(p,v,{host,ownerViewport:{clip,occupied}});
    expect(g.map(x=>x.id)).toEqual(['capacitor-dielectric','capacitor-source-u0']);
    expect(g.map(x=>x.ownerLane)).toEqual(rows);
    const boxes=capacitorLayout(createInitialState(p),p,v,layers).boxes;
    const chips=[];
    for(const lane of rows!){
      const x=lane.x+12;
      const e=(limit:number)=>Math.max(5,Math.min(limit-lane.editorWidth-5,x));
      const editor={left:e(clip.right),right:e(v.width)+lane.editorWidth,top:lane.top,bottom:lane.bottom};
      const chip={left:x,right:x+114,top:lane.y-15,bottom:lane.y+15};chips.push(chip);
      for(const r of [editor,chip]){
        expect(r.left).toBeGreaterThanOrEqual(clip.left+5);
        expect(r.right).toBeLessThanOrEqual(clip.right-5);
        expect(r.top).toBeGreaterThanOrEqual(clip.top+6);
        expect(r.bottom).toBeLessThanOrEqual(clip.bottom-6);
        expect([...occupied,...boxes].every(x=>separated(x,r,6))).toBe(true);
      }
    }
    expect(separated(chips[0]!,chips[1]!,6)).toBe(true);
  });
  it('does not return clipped or occluded controls when no true shelf fits',()=>{
    const {v,clip,host}=poses[0]!;
    const occluded={ownerViewport:{clip,occupied:[clip]},host};
    expect(plugin.getDirectScalarGroups(p,v,occluded)).toEqual([]);
    expect(plugin.getDirectScalarGroups(p,v,{host,ownerViewport:{clip:{...clip,right:144},occupied:[]}})).toEqual([]);
    expect(plugin.getDirectScalarGroups(p,v).map(x=>x.id)).toEqual(['capacitor-dielectric','capacitor-source-u0']);
  });
  it('keeps the automatic certificate and provides no stale lane after a new measured camera',()=>{
    const {v,clip,host}=poses[0]!,open={...p,switchMode:'open-const-q' as const};
    const fit=fitCapacitorViewport(p,v,{left:12,right:330,top:12,bottom:521})!;
    const fallback=plugin.getDirectScalarGroups(p,fit);
    expect(fallback.every(x=>x.ownerLane)).toBe(true);
    expect(plugin.getDirectScalarGroups(p,fit,{host,ownerViewport:{clip,occupied:[]}})).toEqual(fallback);
    expect(plugin.getDirectScalarGroups(open,v).map(x=>x.id)).toEqual(['capacitor-dielectric']);
    const moved:Viewport={...v,offsetY:v.offsetY-300};
    expect(placeManualCapacitorOwnerLanes(p,v,{clip,occupied:[]})).not.toEqual(placeManualCapacitorOwnerLanes(p,moved,{clip,occupied:[clip]}));
  });
});
