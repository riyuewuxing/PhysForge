import {describe,expect,it} from 'vitest';
import {dividerIvAnchor} from './dividerView.js';
const original={x:480,y:242},returnWire={x:640,y:350};
describe('B2 outside circuit I–U card only in a measured free lane',()=>{
  it('preserves card size and clears the actual return wire, inspector and bottom with the reference-scale lane',()=>{
    const v=dividerIvAnchor(original,150,101,returnWire,509,{left:0,right:739});expect(v).not.toEqual(original);
    expect(v.y-returnWire.y).toBeCloseTo(10.1);expect(v.x+150).toBeLessThanOrEqual(733);expect(v.y+101).toBeLessThanOrEqual(497);
    expect(v.x).toBeGreaterThanOrEqual(640-150*.65);
  });
  it('never detaches into a real blocked, narrow or insufficient-height slot',()=>{
    for(const [right,height] of [[620,509],[739,443],[650,409],[380,720]] as const)expect(dividerIvAnchor(original,150,101,returnWire,height,{left:0,right})).toBe(original);
    expect(dividerIvAnchor(original,150,101,returnWire,509,{left:600,right:739})).toBe(original);
  });
  it('keeps original fallback for full-screen, offline, open oscilloscope, manual view or tiny cards without a measured lane',()=>{
    expect(dividerIvAnchor(original,150,101,returnWire,509)).toBe(original);expect(dividerIvAnchor(original,65,48,returnWire,509,{left:0,right:739})).toBe(original);
  });
});
