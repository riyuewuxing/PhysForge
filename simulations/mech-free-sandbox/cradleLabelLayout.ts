/** Pack measured velocity labels into non-intersecting horizontal lanes.
 * B4 cradle and two-ball collisions use this; physical coordinates/velocities never change. */
export interface CradleLabel {
  id:string; text:string; color:string; x:number; top:number; bottom:number; width:number;
}
export interface PlacedCradleLabel extends CradleLabel { y:number; lane:number; }
export function layoutCradleLabels(labels:readonly CradleLabel[],width:number,height:number):PlacedCradleLabel[]{
  if(!labels.length)return [];
  const gap=8, pitch=22, margin=6;
  const sorted=[...labels].sort((a,b)=>a.x-b.x||a.id.localeCompare(b.id));
  const lanes:number[]=[];
  const placed=sorted.map(label=>{
    const half=label.width/2;
    const x=width<2*(half+margin)?width/2:Math.max(half+margin,Math.min(width-half-margin,label.x));
    const left=x-half,right=x+half;
    let lane=lanes.findIndex(end=>end+gap<=left);
    if(lane<0){lane=lanes.length;lanes.push(right);}else lanes[lane]=right;
    return {...label,x,lane,y:0};
  });
  const top=Math.min(...labels.map(l=>l.top)),bottom=Math.max(...labels.map(l=>l.bottom));
  const needed=lanes.length*pitch+8;
  const above=top-42,below=height-bottom-8;
  const useAbove=above>=needed||above>=below;
  const first=useAbove?Math.max(42+(lanes.length-1)*pitch,top-15):Math.min(height-10-(lanes.length-1)*pitch,bottom+15);
  return placed.map(label=>({...label,y:first+(useAbove?-1:1)*label.lane*pitch}));
}

/** Bounds are actual CSS drawing pixels. The cradle lane API above is unchanged. */
export interface B4LabelBox { left:number; right:number; top:number; bottom:number; }
export interface B4SpeedLabel {
  readonly id:string; readonly text:string; readonly color:string; readonly x:number;
  readonly body:B4LabelBox;
  /** Measured ink offsets from the centered, middle-baseline Canvas anchor. */
  readonly left:number; readonly right:number; readonly ascent:number; readonly descent:number;
}

const clamp=(v:number,lo:number,hi:number)=>hi<lo?(lo+hi)/2:Math.min(hi,Math.max(lo,v));
const GAP=6;

export function b4SpeedLabelBox(label:B4SpeedLabel,x:number,y:number):B4LabelBox {
  return {left:x-label.left,right:x+label.right,top:y-label.ascent,bottom:y+label.descent};
}

/** Projection of the same rotated rectangle that Canvas paints; no physics mutation. */
export function b4PaintedBlockBox(x:number,y:number,halfW:number,halfH:number,angleRad:number):B4LabelBox {
  const c=Math.abs(Math.cos(angleRad)),s=Math.abs(Math.sin(angleRad));
  const w=c*halfW+s*halfH,h=s*halfW+c*halfH;
  return {left:x-w,right:x+w,top:y-h,bottom:y+h};
}

/** Reserve both the current B4 shell handle poses so hover cannot jump a speed label.
 * Padding includes the bright ring, normal idle font baseline and bubble border. */
export function b4MassCaptionBounds(x:number,y:number,width:number,height:number,
    idleTextWidth:number,hoverTextWidth:number):B4LabelBox[] {
  const full=hoverTextWidth+14;
  const hoverX=Math.max(6,Math.min(width-full-6,x+14));
  const hoverCenter=Math.max(18,Math.min(height-8,y-16))-2;
  return [
    {left:x-16,right:x+16,top:y-16,bottom:y+16},
    {left:x+8,right:x+12+idleTextWidth,top:y-9,bottom:y+10},
    {left:hoverX-2,right:hoverX+full+2,top:hoverCenter-13,bottom:hoverCenter+13}
  ];
}

/** Prefer each body's own local above lane, moving only enough to clear the
 * actual ink of its neighbor and painted obstacles. No world-space camera or
 * body coordinates are changed. The status banner retains its top margin. */
export function layoutB4ClassroomSpeeds(labels:readonly B4SpeedLabel[],width:number,height:number,
    captionBounds:readonly B4LabelBox[]):Array<B4SpeedLabel & { x:number; y:number }> {
  const obstacles:B4LabelBox[]=[...labels.map(l=>l.body),...captionBounds];
  const placed:Array<B4SpeedLabel & {x:number;y:number}>=[];
  for(const label of labels){
    const minX=6+label.left,maxX=width-6-label.right;
    const minY=45+label.ascent,maxY=height-8-label.descent;
    const preferY=clamp(label.body.top-label.descent-10,minY,maxY);
    const preferX=clamp(label.x,minX,maxX);
    let best:{x:number;y:number;cost:number}|null=null;
    const ys=[preferY,minY,maxY,...obstacles.flatMap(b=>[b.top-label.descent-GAP,b.bottom+label.ascent+GAP])];
    for(const y of ys){
      if(y<minY||y>maxY)continue;
      const blocked=obstacles.filter(b=>y-label.ascent<b.bottom+GAP&&y+label.descent>b.top-GAP)
        .map(b=>[b.left-label.right-GAP,b.right+label.left+GAP] as const);
      const xs=[preferX,minX,maxX,...blocked.flatMap(b=>b)];
      for(const x of xs){
        if(x<minX||x>maxX||blocked.some(([a,b])=>x>a+1e-7&&x<b-1e-7))continue;
        const cost=Math.abs(x-preferX)+1.25*Math.abs(y-preferY)+(y>label.body.bottom?8:0);
        if(!best||cost<best.cost-1e-7)best={x,y,cost};
      }
    }
    // A manually clipped/very narrow scene can be physically unable to host
    // both labels. Keep the labeled values rather than hiding or truncating.
    const {x,y}=best??{x:preferX,y:preferY};
    placed.push({...label,x,y});
    obstacles.push(b4SpeedLabelBox(label,x,y));
  }
  return placed;
}
