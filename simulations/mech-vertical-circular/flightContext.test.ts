import {describe,it,expect} from 'vitest';
import {flightSegmentBox,placeFlightContext,type FlightBox} from './flightContext.js';
const canvas={width:800,height:480},ball={x:340,y:240};
const hit=(a:FlightBox,b:FlightBox)=>Math.abs(a.x-b.x)<(a.width+b.width)/2&&Math.abs(a.y-b.y)<(a.height+b.height)/2;
describe('M06 local flight context screen annotation',()=>{
  it('keeps the hint off the incoming trail and outgoing velocity arrow',()=>{
    const obstacles=[flightSegmentBox({x:290,y:40},ball,5),flightSegmentBox(ball,{x:350,y:290},12),{...ball,width:20,height:20}];
    const q=placeFlightContext(ball,176,24,canvas,obstacles)!;
    expect(q).not.toBeNull();expect(obstacles.some(o=>hit(q,o))).toBe(false);
    expect(q.x).toBeGreaterThan(ball.x);expect(q.y).toBeLessThan(ball.y);
  });
  it('uses the other side when the preferred side is occupied by ordinary text',()=>{
    const q=placeFlightContext(ball,176,24,canvas,[{x:460,y:220,width:210,height:100}])!;
    expect(q).not.toBeNull();expect(q.x).toBeLessThan(ball.x);
  });
  it('keeps the caption within the screen near either edge',()=>{
    for(const x of [12,788]){
      const q=placeFlightContext({x,y:240},176,24,canvas,[])!;
      expect(q).not.toBeNull();expect(q.x-q.width/2).toBeGreaterThanOrEqual(8);
      expect(q.x+q.width/2).toBeLessThanOrEqual(canvas.width-8);
    }
  });
  it('does not paint a fallback over actual geometry when no clear box fits',()=>{
    expect(placeFlightContext(ball,176,24,canvas,[{x:400,y:240,width:800,height:480}])).toBeNull();
    expect(placeFlightContext({x:50,y:50},176,24,{width:100,height:100},[])).toBeNull();
  });
});
