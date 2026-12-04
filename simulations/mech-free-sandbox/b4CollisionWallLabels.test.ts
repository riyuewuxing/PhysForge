import { describe,expect,it } from 'vitest';
import { b4CollisionInboardLane,b4PaintedBlockBox,b4SpeedLabelBox,layoutB4ClassroomSpeeds,
  layoutB4CollisionMassCaption,type B4LabelBox,type B4SpeedLabel } from './cradleLabelLayout.js';

const width=944,height=582;
const lane=b4CollisionInboardLane(width,61.72,882.28)!;
const idle={width:48.92,actualBoundingBoxLeft:0,actualBoundingBoxRight:48.92,actualBoundingBoxAscent:10,actualBoundingBoxDescent:4};
const hover={width:53.27,actualBoundingBoxLeft:0,actualBoundingBoxRight:53.27,actualBoundingBoxAscent:7,actualBoundingBoxDescent:7};
const overlaps=(a:B4LabelBox,b:B4LabelBox)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
const inside=(a:B4LabelBox)=>a.left>=lane.left-1e-8&&a.right<=lane.right+1e-8&&a.top>=lane.top-1e-8&&a.bottom<=height-8+1e-8;

function solveAtWall(x1:number,x2:number) {
  const ballY=375.6,anchorY=291.30,r=28.1013;
  const labels:B4SpeedLabel[]=[x1,x2].map((x,i)=>({
    id:'b'+(i+1),text:'measured vₓ',color:i?'pink':'blue',x,
    body:b4PaintedBlockBox(x,ballY,r,r,0),left:88.49,right:88.49,ascent:9,descent:6
  }));
  const bodies=labels.map(l=>l.body);
  const caption=layoutB4CollisionMassCaption(lane,x2,anchorY,height,idle,hover,bodies)!;
  const centers=layoutB4ClassroomSpeeds(labels,width,height,caption.obstacles,lane);
  return {caption,bodies,speed:centers.map(t=>b4SpeedLabelBox(t,t.x,t.y)),anchor:{x:x2,y:anchorY}};
}

describe('B4 compact collision wall labels',()=>{
  it('keeps the archived elastic and bunched inelastic right-wall captions off the steel',()=>{
    // Native measurements from 47214994555, rounded to hundredths.
    for(const [x1,x2] of [[483.62,854.18],[797.94,854.18]] as const){
      const {caption,bodies,speed,anchor}=solveAtWall(x1,x2);
      const [marker,idleBox,hoverBox]=caption.obstacles;
      expect(marker!.left).toBeCloseTo(anchor.x-16,8);
      expect(marker!.top).toBeCloseTo(anchor.y-16,8);
      expect(idleBox!.right).toBeLessThan(anchor.x);
      expect(hoverBox!.right).toBeLessThan(anchor.x);
      for(const b of [...speed,idleBox!,hoverBox!]){
        expect(inside(b)).toBe(true);
        expect(bodies.some(body=>overlaps(b,body))).toBe(false);
      }
      expect(overlaps(speed[0]!,speed[1]!)).toBe(false);
      expect(speed.every(b=>!caption.obstacles.some(stop=>overlaps(b,stop)))).toBe(true);
    }
  });

  it('mirrors the caption inside the left wall without moving its actual handle',()=>{
    // This left-side case is the reflected geometry fixture, not an archived left-wall run.
    const x1=width-797.94,x2=width-854.18;
    const {caption,bodies,speed,anchor}=solveAtWall(x1,x2);
    const [marker,idleBox,hoverBox]=caption.obstacles;
    expect(marker!.right).toBeCloseTo(anchor.x+16,8);
    expect(idleBox!.left).toBeGreaterThan(anchor.x);
    expect(hoverBox!.left).toBeGreaterThan(anchor.x);
    expect([...speed,idleBox!,hoverBox!].every(b=>inside(b)&&!bodies.some(body=>overlaps(b,body)))).toBe(true);
    expect(overlaps(speed[0]!,speed[1]!)).toBe(false);
    expect(speed.every(b=>!caption.obstacles.some(stop=>overlaps(b,stop)))).toBe(true);
  });

  it('keeps a stable inboard left cue at wide start and right wall when requested',()=>{
    const wide=b4CollisionInboardLane(2982,505.35,2474.65)!;
    for(const x of [1600,2408]){
      const solved=layoutB4CollisionMassCaption(wide,x,1136,1937,idle,hover,[],"left")!;
      expect(solved.obstacles.slice(1).every(r=>r.right<=x-19&&r.left>=wide.left)).toBe(true);
      expect(solved.obstacles[0]?.left).toBe(x-16);
    }
  });

  it('does not offer a wall lane for invalid or unusably narrow wall projections',()=>{
    expect(b4CollisionInboardLane(width,882,61)).toBeUndefined();
    expect(b4CollisionInboardLane(width,100,200)).toBeUndefined();
    expect(b4CollisionInboardLane(width,Number.NaN,882)).toBeUndefined();
  });
});
