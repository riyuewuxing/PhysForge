export type LaneRect={left:number;right:number;top:number;bottom:number};
export type LaneObstacle={role:'panel'|'dock'|'title';rect:LaneRect};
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
