// Screen-space annotation only; never modify the physical trajectory.
export type FlightBox={x:number;y:number;width:number;height:number};
type Point={x:number;y:number};
export function flightSegmentBox(a:Point,b:Point,pad:number):FlightBox{
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,width:Math.abs(b.x-a.x)+2*pad,height:Math.abs(b.y-a.y)+2*pad};
}
const intersects=(a:FlightBox,b:FlightBox)=>Math.abs(a.x-b.x)<(a.width+b.width)/2&&Math.abs(a.y-b.y)<(a.height+b.height)/2;
export function placeFlightContext(ball:Point,width:number,height:number,canvas:{width:number;height:number},obstacles:readonly FlightBox[]):FlightBox|null{
  const dx=width/2+26,dy=height/2+22;
  // Prefer a nearby lateral caption, then try the other side and vertical offsets.
  // No clamping into occupied geometry; omit the optional annotation if no clear box fits.
  for(const y of [-dy,0,dy,-2*dy,2*dy]){
    for(const side of [1,-1]){
      const q={x:ball.x+side*dx,y:ball.y+y,width,height};
      if(q.x-width/2<8||q.x+width/2>canvas.width-8||q.y-height/2<8||q.y+height/2>canvas.height-8)continue;
      if(!obstacles.some(o=>intersects(q,o)))return q;
    }
  }
  return null;
}
