import type { SymbolRect } from './backgroundSymbolOcclusion.js';

export type ScreenPoint = { x:number; y:number };
type Segment = readonly [ScreenPoint,ScreenPoint];
type EventLabel = { text:string; anchor:ScreenPoint; width:number };
type PlacedCallout = EventLabel & { box:SymbolRect; stemEnd:ScreenPoint; trackHits:number };

const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,x));
const overlaps=(a:SymbolRect,b:SymbolRect,pad=0)=>
  a.left<b.right+pad&&a.right>b.left-pad&&a.top<b.bottom+pad&&a.bottom>b.top-pad;
const pointBox=(p:ScreenPoint,r:number):SymbolRect=>({left:p.x-r,right:p.x+r,top:p.y-r,bottom:p.y+r});

// Clip a line segment to a padded axis-aligned label box. A bounding-box
// intersection alone would incorrectly reject the empty corners of diagonal arcs.
export function b1SegmentIntersectsRect(a:ScreenPoint,b:ScreenPoint,r:SymbolRect){
  let lo=0,hi=1;
  const dx=b.x-a.x,dy=b.y-a.y;
  for(const [p,q] of [[-dx,a.x-r.left],[dx,r.right-a.x],[-dy,a.y-r.top],[dy,r.bottom-a.y]] as const){
    if(p===0){if(q<0)return false;continue;}
    const v=q/p;
    if(p<0)lo=Math.max(lo,v);else hi=Math.min(hi,v);
    if(lo>hi)return false;
  }
  return true;
}

export function layoutB1EventCallouts(
  labels:readonly EventLabel[], trails:readonly (readonly ScreenPoint[])[], pins:readonly ScreenPoint[],
  reserved:readonly SymbolRect[], width:number,height:number,labelHeight:number
):PlacedCallout[]{
  const margin=8, pad=4, out:PlacedCallout[]=[];
  if(width<=2*margin||height<labelHeight+2*margin)return out;
  const segments:Segment[]=[];
  for(const trail of trails)for(let i=1;i<trail.length;i++)segments.push([trail[i-1]!,trail[i]!]);
  const blocked=[...reserved,...pins.map(p=>pointBox(p,9))];
  for(const label of labels){
    const {anchor,text}=label,w=label.width,h=labelHeight;
    if(w>width-2*margin||anchor.x<0||anchor.x>width||anchor.y<0||anchor.y>height)continue;
    if(out.some(q=>q.text===text&&Math.hypot(q.anchor.x-anchor.x,q.anchor.y-anchor.y)<1))continue;
    let best:PlacedCallout|undefined,cost=Infinity;
    // Prefer the original upper-right area when it is actually clear. Explore
    // the other quadrants at the same distance before increasing leader length.
    for(const gap of [13,26,43,65,91,124,165]){
      for(const [sx,sy] of [[1,-1],[-1,-1],[1,1],[-1,1],[0,-1],[0,1],[1,0],[-1,0]] as const){
        const left=clamp(anchor.x+sx*gap+(sx===1?0:sx===-1?-w:-w/2), margin,width-margin-w);
        const top=clamp(anchor.y+sy*gap+(sy===1?0:sy===-1?-h:-h/2), margin,height-margin-h);
        const box={left,right:left+w,top,bottom:top+h};
        if(blocked.some(r=>overlaps(box,r,4))||out.some(q=>overlaps(box,q.box,6)))continue;
        const padded={left:left-pad,right:left+w+pad,top:top-pad,bottom:top+h+pad};
        let trackHits=0;
        for(const [a,b] of segments){
          if(Math.max(a.x,b.x)<padded.left||Math.min(a.x,b.x)>padded.right
            ||Math.max(a.y,b.y)<padded.top||Math.min(a.y,b.y)>padded.bottom)continue;
          if(b1SegmentIntersectsRect(a,b,padded))trackHits++;
        }
        const stemEnd={x:clamp(anchor.x,left,left+w),y:clamp(anchor.y,top,top+h)};
        const score=200*(trackHits>0?1:0)+5*trackHits+Math.hypot(stemEnd.x-anchor.x,stemEnd.y-anchor.y);
        if(score<cost){best={...label,box,stemEnd,trackHits};cost=score;}
      }
      if(best?.trackHits===0)break;
    }
    if(best)out.push(best);
  }
  return out;
}
