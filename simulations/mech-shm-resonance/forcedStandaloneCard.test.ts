import {describe,expect,it} from 'vitest';
import {placeForcedStandaloneTheoryCard as place} from './plugin.js';
const normal={width:940,height:486,pivotX:413.6,worldX:183,worldY:188,rigHalfWidth:121};
describe('M11 exact stock standalone theory card has an honestly available lane',()=>{
  it('keeps the left lane and leaves a 14px full-rig clearance at a normal desktop width',()=>{
    const q=place(normal)!;
    expect(q.y).toBe(188);
    expect(normal.pivotX-normal.rigHalfWidth-(q.x+238)).toBeCloseTo(14,10);
    expect(q.x).toBeGreaterThanOrEqual(12);
  });
  it('changes side instead of clipping at compact desktop and respects the Canvas footer',()=>{
    const compact={width:684,height:262,pivotX:300.96,worldX:178,worldY:102,rigHalfWidth:77};
    const q=place(compact)!;
    expect(q.x-(compact.pivotX+compact.rigHalfWidth)).toBeCloseTo(14,10);
    expect(q.y).toBe(66);
    expect(q.x+238).toBeLessThanOrEqual(672);
  });
  it('does not manufacture room, relayout a compact overlay, or hide the world card on fallback',()=>{
    for(const bad of [{...normal,width:600},{...normal,height:207},
      {...normal,width:640,pivotX:281.6,rigHalfWidth:130},{...normal,worldY:NaN}]){
      expect(place(bad)).toBeNull();
    }
  });
});
