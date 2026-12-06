import {describe,it,expect} from 'vitest';
import {measuredDiagramLane,intersectingLaneObstacles} from './measuredDiagramLane.js';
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
