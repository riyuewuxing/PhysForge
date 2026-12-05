type Point = Readonly<{x:number;y:number}>;
type Box = Readonly<{x:number;y:number;width:number;height:number}>;

/**
 * For this force-space diagram, find the least downward screen translation
 * that clears the Stage's measured handle obstacles. A one-pixel-per-pixel
 * sloping shoulder outside each box avoids a pop at horizontal tangency.
 * No physical state, arrow direction/length, handle, or exported geometry
 * depends on this studio layout.
 */
export function activePulleyTriangleDrop(
  edges:readonly (readonly [Point,Point])[], obstacles:readonly Box[], mark:number
):number {
  // Include stroke, its short arrow wings and a visible ink gap.
  const pad=7*mark;
  let drop=0;
  for(const box of obstacles){
    const left=box.x-box.width/2-pad, right=box.x+box.width/2+pad;
    const bottom=box.y+box.height/2+pad;
    for(const [a,b] of edges){
      const dx=b.x-a.x,dy=b.y-a.y;
      const required=(x:number,y:number)=>bottom-y-Math.max(0,left-x,x-right);
      drop=Math.max(drop,required(a.x,a.y),required(b.x,b.y));
      if(dx===0)continue;
      // The deficit is piecewise linear: its maximum is at a real
      // shaft endpoint or where the shaft enters/leaves a padded box.
      for(const x of [left,right]){
        const f=(x-a.x)/dx;
        if(f>0&&f<1)drop=Math.max(drop,required(x,a.y+f*dy));
      }
    }
  }
  return drop;
}
