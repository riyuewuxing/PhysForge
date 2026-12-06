export type LaneRect={left:number;right:number;top:number;bottom:number};
export type LaneObstacle={role:'panel'|'dock'|'title';rect:LaneRect;docked?:boolean};
export function intersectingLaneObstacles(w:number,h:number,os:readonly LaneObstacle[]){
 return os.filter(({rect:r})=>r.right>0&&r.left<w&&r.bottom>0&&r.top<h&&r.right>r.left&&r.bottom>r.top);
}
/** Ignore docked siblings: only actual overlapping host rectangles reserve room. */
export function measuredDiagramLane(w:number,h:number,os:readonly LaneObstacle[]):LaneRect{
 const edge=Math.max(12,Math.min(w,h)*.035),safe={left:edge,right:w-edge,top:edge,bottom:h-edge};
 for(const {role,rect:r} of intersectingLaneObstacles(w,h,os)){
  if(role==='panel')safe.right=Math.min(safe.right,r.left-edge);
  else if(role==='dock')safe.bottom=Math.min(safe.bottom,r.top-edge);
  else safe.top=Math.max(safe.top,r.bottom+edge);
 }
 return safe;
}

/** A compact presentation header card is not a full-height inspector.
 * Only opt-in finite diagrams in portrait presentation may use the space
 * below it. Tall inspectors and every existing measured camera retain the
 * original lane contract. All bounds remain disjoint from real overlays. */
export function measuredFiniteDiagramLane(w:number,h:number,os:readonly LaneObstacle[],presentation:boolean):LaneRect{
  if(!presentation||w>=h)return measuredDiagramLane(w,h,os);
  const visible=intersectingLaneObstacles(w,h,os);
  const edge=Math.max(12,Math.min(w,h)*.035);
  const headerBottom=Math.max(edge,...visible.filter(o=>o.role==='title').map(o=>o.rect.bottom));
  return measuredDiagramLane(w,h,visible.map(o=>
    o.role==='panel'&&o.rect.top<=headerBottom+edge&&o.rect.bottom<=h*.4
      ?{...o,role:'title' as const}:o));
}

/** A live device formula card can grow after lazy KaTeX loads. In portrait,
 * reserve its entire real height if the remaining full-width diagram lane
 * accommodates the device and its two-line numerical readout. */
export function measuredDeviceLane(w:number,h:number,os:readonly LaneObstacle[],presentation:boolean):LaneRect{
 const ordinary=measuredFiniteDiagramLane(w,h,os,presentation);
 if(!presentation||w>=h)return ordinary;
 const visible=intersectingLaneObstacles(w,h,os),edge=Math.max(12,Math.min(w,h)*.035);
 const titleBottom=Math.max(edge,...visible.filter(o=>o.role==='title').map(o=>o.rect.bottom));
 const below=measuredDiagramLane(w,h,visible.map(o=>
   o.role==='panel'&&o.rect.top<=titleBottom+edge?{...o,role:'title' as const}:o));
 return below.right-below.left>=220&&below.bottom-below.top>=200?below:ordinary;
}

/** Q02 docked formulas at a portrait stage's lower edge reserve height only.
 * A real side inspector (even if wide) still reserves width. */
export function measuredInductionPortraitLane(w:number,h:number,os:readonly LaneObstacle[]):LaneRect{
 if(w>500)return measuredDiagramLane(w,h,os);
 return measuredDiagramLane(w,h,os.map(o=>o.role==='panel'&&o.docked&&o.rect.top>=h*.5&&o.rect.right-o.rect.left>=w*.5?{...o,role:'dock' as const}:o));
}
