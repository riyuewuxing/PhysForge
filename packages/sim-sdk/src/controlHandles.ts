import type { ControlHandle, Viewport } from './index.js';
import { worldToScreen } from './visualKit.js';

type Point = { x: number; y: number };

/** Hit testing is in CSS pixels, independent of Canvas DPR and world zoom. */
export function distanceToControlSegment(p: Point, a: Point, b: Point): number {
  const dx=b.x-a.x,dy=b.y-a.y,len2=dx*dx+dy*dy;
  if(len2<1e-12)return Math.hypot(p.x-a.x,p.y-a.y);
  const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/len2));
  return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);
}

export function visibleControlHandles(handles: readonly ControlHandle[], layers: ReadonlySet<string>): ControlHandle[] {
  return handles.filter(h=>!h.requiredLayer||layers.has(h.requiredLayer));
}

/** Preserve legacy point-first order; only opt-in physical segments add a new hit area. */
export function pickControlHandle(handles: readonly ControlHandle[], viewport: Viewport, point: Point,
  layers: ReadonlySet<string>, radius: (handle: ControlHandle)=>number): ControlHandle|undefined {
  const visible=visibleControlHandles(handles,layers);
  const anchor=visible.find(h=>{
    const a=worldToScreen(h.position.x,h.position.y,viewport);
    return Math.hypot(point.x-a.x,point.y-a.y)<=radius(h);
  });
  if(anchor)return anchor;
  let nearest: ControlHandle|undefined, best=Infinity;
  for(const h of visible){
    if(!h.hitSegment)continue;
    const {from,to}=h.hitSegment;
    const a=worldToScreen(from.x,from.y,viewport), b=worldToScreen(to.x,to.y,viewport);
    const d=distanceToControlSegment(point,a,b);
    if(d<=radius(h)&&d<best){nearest=h;best=d;}
  }
  return nearest;
}
