import {describe,expect,it} from 'vitest';
import {fitFlatContactStoryAxis} from './flatContactCaptions.js';

describe('O01 flat contact compact Story axis',()=>{
  // Native 1280x720 Story evidence, Canvas-local CSS coordinates.
  const axis={x:424.8,y:433.82432,ink:{left:405.659863,right:443.828061,top:428.38682,bottom:440.38682}};
  const ticks=[193.056,308.928,424.8,540.672,656.544].map(x=>({left:x-12,right:x+12,top:381.52986,bottom:390.52986}));
  const rail={left:239.4048,right:610.1952,top:426.31616,bottom:438.31616};
  it('moves the overlapping axis into true clear space without moving ticks or rail',()=>{
    const moved=fitFlatContactStoryAxis(axis,ticks,ticks,rail)!;
    expect(moved.x).toBe(axis.x);
    expect(moved.ink.top-ticks[2]!.bottom).toBeGreaterThan(4);
    expect(rail.top-moved.ink.bottom).toBeGreaterThan(4);
    expect(moved.ink.bottom-moved.ink.top).toBeCloseTo(12,8);
  });
  it('preserves already clear, cropped and occupied candidate lanes',()=>{
    expect(fitFlatContactStoryAxis({...axis,y:411,ink:{...axis.ink,top:405,bottom:418}},ticks,ticks,rail)).toBeNull();
    expect(fitFlatContactStoryAxis(axis,ticks.slice(1),ticks,rail)).toBeNull();
    expect(fitFlatContactStoryAxis(axis,ticks,[...ticks,{left:401,right:446,top:400,bottom:420}],rail)).toBeNull();
    expect(fitFlatContactStoryAxis(axis,ticks,ticks,{...rail,top:405})).toBeNull();
  });
});
