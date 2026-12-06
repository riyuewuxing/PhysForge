import {describe,it,expect} from 'vitest';
import {measuredDiagramLane,intersectingLaneObstacles,measuredFiniteDiagramLane,measuredDeviceLane,measuredInductionPortraitLane} from './measuredDiagramLane.js';
describe('measured diagram lane',()=>{
 it('does not reserve docked siblings twice',()=>{
  const outside=[{role:'panel' as const,rect:{left:800,right:1000,top:0,bottom:500}},{role:'dock' as const,rect:{left:0,right:800,top:500,bottom:550}}];
  expect(intersectingLaneObstacles(800,500,outside)).toHaveLength(0);
  expect(measuredDiagramLane(800,500,outside)).toEqual(measuredDiagramLane(800,500,[]));
 });
 it('reserves real overlapping title, inspector and scope',()=>{
  expect(measuredDiagramLane(1000,500,[{role:'panel',rect:{left:780,right:980,top:8,bottom:400}},{role:'dock',rect:{left:260,right:640,top:360,bottom:495}},{role:'title',rect:{left:20,right:700,top:4,bottom:50}}])).toEqual({left:17.5,right:762.5,top:67.5,bottom:342.5});
 });
});

describe('finite portrait header lane',()=>{
 it('uses the full width below a real top formula card, never covering its rectangle',()=>{
   const os=[{role:'title' as const,rect:{left:12,right:180,top:18,bottom:75}},{role:'panel' as const,rect:{left:217,right:370,top:24,bottom:90}},{role:'dock' as const,rect:{left:25,right:365,top:760,bottom:820}}];
   const old=measuredDiagramLane(390,844,os),fit=measuredFiniteDiagramLane(390,844,os,true);
   expect(old.right).toBeCloseTo(203.35,8);
   expect(fit.left).toBeCloseTo(13.65,8);expect(fit.right).toBeCloseTo(376.35,8);
   expect(fit.top).toBeCloseTo(103.65,8);expect(fit.bottom).toBeCloseTo(746.35,8);
   expect(measuredFiniteDiagramLane(390,844,os,false)).toEqual(old);
   expect(measuredFiniteDiagramLane(844,390,os,true)).toEqual(measuredDiagramLane(844,390,os));
   const tall=os.map(o=>o.role==='panel'?{...o,rect:{...o.rect,bottom:650}}:o);
   expect(measuredFiniteDiagramLane(390,844,tall,true)).toEqual(measuredDiagramLane(390,844,tall));
 });
});

describe('S02 live formula card lane',()=>{
 it('reserves actual loaded panel height instead of fallback or side-only geometry',()=>{
  const os=[{role:'title' as const,rect:{left:68,right:202,top:24,bottom:134}},
    {role:'panel' as const,rect:{left:218,right:366,top:24,bottom:453}},
    {role:'dock' as const,rect:{left:18,right:373,top:738,bottom:820}}];
  const lane=measuredDeviceLane(390,844,os,true);
  expect(lane.left).toBeCloseTo(13.65);expect(lane.right).toBeCloseTo(376.35);
  expect(lane.top).toBeCloseTo(466.65);expect(lane.bottom).toBeCloseTo(724.35);
  expect(measuredDeviceLane(390,844,os,false)).toEqual(measuredDiagramLane(390,844,os));
  expect(measuredDeviceLane(844,390,os,true)).toEqual(measuredFiniteDiagramLane(844,390,os,true));
  const tooTall=os.map(o=>o.role==='panel'?{...o,rect:{...o.rect,bottom:650}}:o);
  expect(measuredDeviceLane(390,844,tooTall,true)).toEqual(measuredFiniteDiagramLane(390,844,tooTall,true));
 });
});

describe('Q02 portrait bottom formula lane',()=>{
 it('keeps horizontal lane positive on a real fractional-pixel sibling overlap',()=>{
 const os=[{role:'panel' as const,docked:true,rect:{left:7,right:383,top:517.75,bottom:669}}];
 const old=measuredDiagramLane(390,518,os),next=measuredInductionPortraitLane(390,518,os);
 expect(old.right).toBeLessThan(0);expect(next.left).toBeCloseTo(13.65);expect(next.right).toBeCloseTo(376.35);expect(next.bottom).toBeCloseTo(504.1);
 });
 it('does not recategorize a real inspector or landscape layout',()=>{
 const os=[{role:'panel' as const,docked:false,rect:{left:205,right:390,top:0,bottom:500}}];expect(measuredInductionPortraitLane(390,518,os)).toEqual(measuredDiagramLane(390,518,os));
 expect(measuredInductionPortraitLane(1024,571,os)).toEqual(measuredDiagramLane(1024,571,os));
 });
});
