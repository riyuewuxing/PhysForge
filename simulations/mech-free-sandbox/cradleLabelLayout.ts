/** Pack measured velocity labels into non-intersecting horizontal lanes.
 * B4 cradle and two-ball collisions use this; physical coordinates/velocities never change. */
export interface CradleLabel {
  id:string; text:string; color:string; x:number; top:number; bottom:number; width:number;
}
export interface PlacedCradleLabel extends CradleLabel { y:number; lane:number; }
export function cradleVelocityFontPx(width:number,height:number):number{
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<1400||height<800)return 13;
  return Math.round(13+9*Math.max(0,Math.min(1,(Math.min(width,height)-680)/1250)));
}
export function layoutCradleLabels(labels:readonly CradleLabel[],width:number,height:number,fontPx=13):PlacedCradleLabel[]{
  if(!labels.length)return [];
  const gap=8,pitch=Math.max(22,fontPx+9),margin=6;
  const bodyGap=Math.max(15,Math.ceil(fontPx*.82+4));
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
  const first=useAbove?Math.max(42+(lanes.length-1)*pitch,top-bodyGap):Math.min(height-10-(lanes.length-1)*pitch,bottom+bodyGap);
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


/** Host-reserved lane for the compact, docked collision scene only. */
export interface B4CollisionReadoutLane { left:number; right:number; top:number; }

export function b4CollisionInboardLane(width:number,leftWallInnerX:number,rightWallInnerX:number):B4CollisionReadoutLane|undefined {
  if(![width,leftWallInnerX,rightWallInnerX].every(Number.isFinite))return undefined;
  const left=Math.max(6,leftWallInnerX+6),right=Math.min(width-6,rightWallInnerX-6);
  return right-left>=250?{left,right,top:45}:undefined;
}

type CaptionInk=Pick<TextMetrics,'width'|'actualBoundingBoxLeft'|'actualBoundingBoxRight'|'actualBoundingBoxAscent'|'actualBoundingBoxDescent'>;
interface B4CollisionMassCaption {
  idle:{x:number;y:number};
  hover:{left:number;centerY:number;width:number;height:number;textX:number};
  obstacles:readonly B4LabelBox[];
}

/** Use both actual font metrics and both projected spheres. The only
 * coordinates this function changes are the caption or tooltip ink. The
 * real point, hit radius and drag mapping stay on the mass anchor. */
export function layoutB4CollisionMassCaption(
  lane:B4CollisionReadoutLane,x:number,y:number,height:number,idleInk:CaptionInk,hoverInk:CaptionInk,
  bodyBoxes:readonly B4LabelBox[],preferredSide:"left"|"right"="right"
):B4CollisionMassCaption|null {
  if(![x,y,height,lane.left,lane.right,lane.top,idleInk.width,hoverInk.width].every(Number.isFinite))return null;
  const positive=(n:number,fallback=0)=>Number.isFinite(n)?Math.max(0,n):fallback;
  const ink=(m:CaptionInk,ascent:number,descent:number)=>({
    left:positive(m.actualBoundingBoxLeft),right:Math.max(m.width,positive(m.actualBoundingBoxRight)),
    ascent:positive(m.actualBoundingBoxAscent,ascent),descent:positive(m.actualBoundingBoxDescent,descent)
  });
  const a=ink(idleInk,10,3),b=ink(hoverInk,9,9);
  const idleW=a.left+a.right+4,idleH=a.ascent+a.descent+4;
  const hoverW=b.left+b.right+14,hoverH=Math.max(22,2*Math.max(b.ascent,b.descent)+6);
  const widest=Math.max(idleW,hoverW),anchorGap=19,boxGap=3;
  // Pick a single side for both states, so toggling hover never flips sides.
  // A near-left point reads to its right; a near-right point mirrors inward.
  const rightFits=x+anchorGap+widest<=lane.right,leftFits=x-anchorGap-widest>=lane.left;
  const side=preferredSide==="left" ? leftFits?-1:rightFits?1:0 : rightFits?1:leftFits?-1:0;
  if(!side)return null;
  const marker={left:x-16,right:x+16,top:y-16,bottom:y+16};
  const solids=[...bodyBoxes,marker];
  const place=(w:number,h:number,preferredTop:number):B4LabelBox|null=>{
    const left=side>0?x+anchorGap:x-anchorGap-w,right=left+w;
    const bottomLimit=height-8,maxTop=bottomLimit-h;
    if(left<lane.left||right>lane.right||maxTop<lane.top)return null;
    const horizontallyNear=solids.filter(b=>left<b.right+boxGap&&right>b.left-boxGap);
    const target=clamp(preferredTop,lane.top,maxTop);
    const tops=[target,lane.top,maxTop,...horizontallyNear.flatMap(b=>[b.top-boxGap-h,b.bottom+boxGap])];
    let best:number|undefined;
    for(const top of tops){
      if(top<lane.top||top>maxTop||horizontallyNear.some(b=>top<b.bottom+boxGap&&top+h>b.top-boxGap))continue;
      if(best===undefined||Math.abs(top-target)<Math.abs(best-target))best=top;
    }
    return best===undefined?null:{left,right,top:best,bottom:best+h};
  };
  const idle=place(idleW,idleH,y+4-a.ascent-2),hover=place(hoverW,hoverH,y-18-hoverH/2);
  if(!idle||!hover)return null;
  return {
    idle:{x:idle.left+2+a.left,y:idle.top+2+a.ascent},
    hover:{left:hover.left,centerY:hover.top+hoverH/2,width:hoverW,height:hoverH,textX:hover.left+7+b.left},
    obstacles:[marker,idle,hover]
  };
}

/** Prefer each body's own local above lane, moving only enough to clear the
 * actual ink of its neighbor and painted obstacles. No world-space camera or
 * body coordinates are changed. The status banner retains its top margin. */
export function layoutB4ClassroomSpeeds(labels:readonly B4SpeedLabel[],width:number,height:number,
    captionBounds:readonly B4LabelBox[],inboard?:B4CollisionReadoutLane):Array<B4SpeedLabel & { x:number; y:number }> {
  const obstacles:B4LabelBox[]=[...labels.map(l=>l.body),...captionBounds];
  const placed:Array<B4SpeedLabel & {x:number;y:number}>=[];
  for(const label of labels){
    const minX=(inboard?.left??6)+label.left,maxX=(inboard?.right??width-6)-label.right;
    const minY=(inboard?.top??45)+label.ascent,maxY=height-8-label.descent;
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
