import {describe,it,expect} from 'vitest';
import {eddyPivot,eddyDisplayBob,eddyPortrait} from './plugin.js';
describe('E06 portrait diagram coordinates',()=>{
  const phone={width:390,height:740},wide={width:1280,height:720};
  it('separates portrait pivots without changing canonical wide coordinates',()=>{
    expect(eddyPortrait(phone)).toBe(true);expect(eddyPortrait(wide)).toBe(false);
    expect(eddyPivot(-1,1,wide)).toEqual({x:-1.4,y:.5});
    expect(eddyPivot(1,1,wide)).toEqual({x:1.4,y:.5});
    expect(eddyPivot(-1,1,phone).x).toBe(eddyPivot(1,1,phone).x);
    expect(eddyPivot(-1,1,phone).y-eddyPivot(1,1,phone).y).toBeCloseTo(2.7);
  });
  it('retains true lengths and inverse signed angle at both sizes',()=>{
    for(const v of [phone,wide])for(const L of [.5,1,1.6])for(const side of [-1,1])for(const deg of [-60,-35,0,35,60]){
      const q=eddyPivot(side,L,v),b=eddyDisplayBob(side,deg*Math.PI/180,L,v);
      expect(Math.hypot(b.x-q.x,b.y-q.y)).toBeCloseTo(L,12);
      expect(Math.atan2(b.x-q.x,q.y-b.y)*180/Math.PI).toBeCloseTo(deg,10);
    }
  });
});
