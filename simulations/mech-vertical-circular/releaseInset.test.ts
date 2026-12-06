import {describe,expect,it} from 'vitest';
import {placeReleaseInset,releaseInsetGeometry} from './releaseInset.js';

describe('release inset is a separately scaled classroom annotation',()=>{
  it('only fits wide stages and never overwrites blocked geometry',()=>{
    const size={width:194,height:144};
    expect(placeReleaseInset({width:800,height:600},size,[])).toBeNull();
    const view={width:1400,height:800};
    const box=placeReleaseInset(view,size,[{x:200,y:225,width:280,height:200}]);
    expect(box).not.toBeNull();
    expect(box!.x-box!.width/2).toBeGreaterThanOrEqual(20);
    expect(box!.y+box!.height/2).toBeLessThanOrEqual(624);
    expect(placeReleaseInset(view,size,[{x:350,y:400,width:700,height:800}])).toBeNull();
  });
  it('retains release direction, outer-track limit and contact radius',()=>{
    const g=releaseInsetGeometry({x:1,y:0,vx:0,vy:3},true);
    expect(g.tangent).toEqual({x:0,y:-1});
    expect(g.track[0]).toEqual({x:0,y:0});
    for(const {x,y} of g.track){
      expect(Math.hypot(1+x,y)).toBeCloseTo(1,12);
      expect(y).toBeLessThanOrEqual(0);
    }
    expect(releaseInsetGeometry({x:0,y:1,vx:0,vy:0},false).tangent).toBeNull();
  });
});
