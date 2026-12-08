import {describe,it,expect} from 'vitest';
import {layoutB5HandleCaption} from './b5HandleCaption.js';
import type {LabelObstacle} from '@physforge/sim-sdk';

// Deterministic metrics verify the allocation contract; real browser ink is
// independently checked by the S04 dynamic audit, not replaced by this mock.
const ctx={save(){},restore(){},font:'',textAlign:'left',textBaseline:'middle',
  measureText:()=>({width:35,actualBoundingBoxLeft:0,actualBoundingBoxRight:35,actualBoundingBoxAscent:6,actualBoundingBoxDescent:6})
} as unknown as CanvasRenderingContext2D;
const collision=(a:LabelObstacle,b:LabelObstacle)=>Math.abs(a.x-b.x)<(a.width+b.width)/2&&Math.abs(a.y-b.y)<(a.height+b.height)/2;
describe('caption width guard and S04 portrait opt-in',()=>{
  const vp={width:390,height:501},anchor={x:72,y:246};
  it('preserves the default desktop-only policy for all unchanged callers',()=>{
    expect(layoutB5HandleCaption(ctx,vp,anchor,'b=0.38',1,[])).toBeNull();
    expect(layoutB5HandleCaption(ctx,{width:299,height:501},anchor,'b=0.38',1,[],8,300)).toBeNull();
    expect(layoutB5HandleCaption(ctx,{width:390,height:299},anchor,'b=0.38',1,[],8,300)).toBeNull();
  });
  it('uses measured full-size text and safe reserve on 390px portrait',()=>{
    const occupied:LabelObstacle={x:110,y:270,width:45,height:28};
    const c=layoutB5HandleCaption(ctx,vp,anchor,'b=0.38',1,[occupied],8,300)!;
    expect(c).not.toBeNull();expect(c.idleFont).toBe('bold 11px sans-serif');expect(c.hoverFont).toBe('bold 12px sans-serif');
    expect(c.x).toBeGreaterThanOrEqual(6);expect(c.x+c.width).toBeLessThanOrEqual(vp.width-6);
    expect(c.y).toBeGreaterThanOrEqual(6);expect(c.y+c.height).toBeLessThanOrEqual(vp.height-6);
    expect(collision(c.obstacle,occupied)).toBe(false);expect(anchor).toEqual({x:72,y:246});
  });
  it('does not change the accepted desktop candidate order',()=>{
    const desktop={width:1024,height:571};
    expect(layoutB5HandleCaption(ctx,desktop,anchor,'b=0.38',1,[],1,600)).toEqual(layoutB5HandleCaption(ctx,desktop,anchor,'b=0.38',1,[]));
  });
});
