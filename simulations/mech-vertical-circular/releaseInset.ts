import type {FlightBox} from './flightContext.js';
type Point = {x:number;y:number};
type Release = Point & {vx:number;vy:number};
type Size = {width:number;height:number};

export function placeReleaseInset(view:Size,size:Size,obstacles:readonly FlightBox[]):FlightBox|null{
  if(view.width<900||view.height<480)return null;
  // Reserve title, right-side inspector and bottom scope. Never cover a measured scene element.
  const left=20, right=Math.min(view.width*.5,view.width-320), top=Math.max(100,view.height*.18),
    bottom=view.height-Math.max(150,view.height*.22);
  for(const y of [.12,.51,.87]){
    for(const x of [0,.4,1]){
      if(right-left<size.width||bottom-top<size.height)return null;
      const q={x:left+size.width/2+x*(right-left-size.width),y:top+size.height/2+y*(bottom-top-size.height),...size};
      if(!obstacles.some(b=>Math.abs(q.x-b.x)<(q.width+b.width)/2+6&&Math.abs(q.y-b.y)<(q.height+b.height)/2+6))return q;
    }
  }
  return null;
}

export function releaseInsetGeometry(release:Release,outer:boolean){
  const a=Math.atan2(release.y,release.x);
  const hi=outer?Math.min(Math.PI,a+.78):a+.78,lo=outer?Math.max(0,a-.78):a-.78;
  // Relative-to-release unit-radius geometry; screen y is positive down.
  const track=Array.from({length:25},(_,i)=>{const theta=lo+(hi-lo)*i/24;
    return {x:Math.cos(theta)-Math.cos(a),y:Math.sin(a)-Math.sin(theta)};
  });
  const speed=Math.hypot(release.vx,release.vy);
  return {track,tangent:speed>1e-12?{x:release.vx/speed,y:-release.vy/speed}:null};
}
