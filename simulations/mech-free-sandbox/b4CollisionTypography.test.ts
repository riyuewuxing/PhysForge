import {describe,expect,it} from 'vitest';
import {b4StockCollisionVelocityPx,b4RoundedLargeClassroomVelocity} from './classroomView.js';
import {b4CollisionInboardLane,b4MassCaptionBounds,b4PaintedBlockBox,b4SpeedLabelBox,layoutB4ClassroomSpeeds,
  type B4LabelBox} from './cradleLabelLayout.js';

const stock=[
  {scenario:'elastic-collision',restitution:1,massRatio:1,friction:0},
  {scenario:'elastic-collision',restitution:0,massRatio:2,friction:0}
];
const overlap=(a:B4LabelBox,b:B4LabelBox)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;

describe('B4 stock two-ball classroom speed captions',()=>{
  it('keeps exact compact sizing and raises both stock high-density captions only',()=>{
    for(const p of stock){
      expect(b4StockCollisionVelocityPx(944,492,p)).toBe(13);
      expect(b4StockCollisionVelocityPx(1232,672,p)).toBe(13);
      expect(b4StockCollisionVelocityPx(1462,913,p)).toBe(15);
      expect(b4StockCollisionVelocityPx(2979,1937,p)).toBe(22);
      expect(b4StockCollisionVelocityPx(Number.NaN,1937,p)).toBe(13);
    }
    for(const p of [{...stock[0]!,restitution:.5},{...stock[0]!,massRatio:2},{...stock[1]!,friction:.1},
      {...stock[0]!,scenario:'incline-slide'},{...stock[0]!,scenario:'atwood-constrained'},
      {...stock[0]!,scenario:'newtons-cradle'},{...stock[0]!,scenario:'spring-oscillator'}]){
      expect(b4StockCollisionVelocityPx(2979,1937,p)).toBe(13);
    }
  });
  it('omits the sign only if a reading rounds to negative zero',()=>{
    expect(b4RoundedLargeClassroomVelocity(-.0001)).toBe("0.00");
    expect(b4RoundedLargeClassroomVelocity(-.0051)).toBe("-0.01");
    expect(b4RoundedLargeClassroomVelocity(-2.6)).toBe("-2.60");
    expect(b4RoundedLargeClassroomVelocity(0)).toBe("0.00");
  });
  it('holds large conservative ink outside the spheres and both mass captions, near contact and both plates',()=>{
    const lane=b4CollisionInboardLane(2979,505.35,2473.65)!;
    for(const x of [[572.76,707.57],[1200,1334.82],[2271.43,2406.24]]){
      const body=x.map(cx=>b4PaintedBlockBox(cx,1224,67.41,67.41,0));
      const mass=b4MassCaptionBounds(x[1]!,1021.77,2979,1937,58,66);
      const source=body.map((b,i)=>({id:'b'+i,text:'collision speed',color:'#f472b6',x:x[i]!,body:b,
        left:160,right:160,ascent:17,descent:11}));
      const out=layoutB4ClassroomSpeeds(source,2979,1937,mass,lane);
      const boxes=out.map(s=>b4SpeedLabelBox(s,s.x,s.y));
      expect(boxes).toHaveLength(2);
      expect(overlap(boxes[0]!,boxes[1]!)).toBe(false);
      for(const b of boxes){
        expect(b.left).toBeGreaterThanOrEqual(lane.left);
        expect(b.right).toBeLessThanOrEqual(lane.right);
        expect([...body,...mass].some(c=>overlap(b,c))).toBe(false);
      }
    }
  });
});
