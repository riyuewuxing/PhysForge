import type { Viewport } from '@physforge/sim-sdk';
import { PENDULUM_CARD, pendulumCardWorld } from './diagramGeometry.js';

export type BobRect = { left:number; right:number; top:number; bottom:number };
export type BobObstruction = BobRect & { id:string };
export interface BobStudioHost {
  visible: BobRect;
  obstacles: readonly BobObstruction[];
}
export interface BobStudioInput {
  host: BobStudioHost;
  /** Ground camera probe before subtraction of the engine's actual frame origin. */
  base: { x:number; y:number; ppm:number };
  length:number;
  release:number;
  ink: { left:number; right:number; above:number; lockRight:number };
}
export interface BobCardSlot {
  rect:BobRect;
  lane:'left'|'below'|'hold';
  clearance:number;
}
export interface BobStudioLayout {
  status:'FIT'|'HOLD_NO_RIG_AND_CARD_LANE';
  x:number;
  y:number;
  ppm:number;
  rig:BobRect|null;
  card:BobCardSlot|null;
}
export type BobStudioViewport = Viewport & { m11BobStudioLayout?:BobStudioLayout };

const EDGE=12; // also keep this classroom gap between the normalized card and the whole rig
const PAD=2; // stroke/antialias envelope, in CSS px
const BADGE_EDGE=8;
const CARD_TOP=72; // below the existing reserved reference badge band
// Keep the measured compact secondary type near the known readable reference:
// 12 logical font px × cardWidth / logical width must be >= 9.3 CSS px.
export const LEGIBLE_CARD_WIDTH=PENDULUM_CARD.width*9.3/12;
const MIN_RIG_LENGTH_CSS=100;
const clamp=(v:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,v));
const gap=(a:BobRect,b:BobRect)=>Math.max(b.left-a.right,a.left-b.right,b.top-a.bottom,a.top-b.bottom);
const inside=(r:BobRect,b:BobRect)=>r.left>=b.left-1e-7&&r.right<=b.right+1e-7&&r.top>=b.top-1e-7&&r.bottom<=b.bottom+1e-7;
const sane=(r:BobRect)=>[r.left,r.right,r.top,r.bottom].every(Number.isFinite)&&r.left<r.right&&r.top<r.bottom;

export function fitPendulumBobStudio(i:BobStudioInput):BobStudioLayout {
  const {host:{visible,obstacles},base,length,release,ink}=i;
  const failed=(card:BobCardSlot|null=null):BobStudioLayout=>({status:'HOLD_NO_RIG_AND_CARD_LANE',...base,rig:null,card});
  if(!sane(visible)||!obstacles.every(sane)||![base.x,base.y,base.ppm,length,release,ink.left,ink.right,ink.above,ink.lockRight].every(Number.isFinite)||
    base.ppm<=0||length<.4||length>3||Math.abs(release)>Math.PI/2||ink.above<0||ink.left<0||ink.right<0||ink.lockRight<12)return failed();
  const box={left:visible.left+EDGE,right:visible.right-EDGE,top:visible.top+EDGE,bottom:visible.bottom-EDGE};
  const scopeIds=new Set(['floating-scope-dock','btn-expand-oscilloscope']);
  for(const r of obstacles){
    if(r.id==='left-catalog-sidebar')box.left=Math.max(box.left,r.right+EDGE);
    if(r.id==='right-control-panel')box.right=Math.min(box.right,r.left-EDGE);
    if(scopeIds.has(r.id))box.bottom=Math.min(box.bottom,r.top-EDGE);
  }
  const lock={left:12,right:ink.lockRight,top:10,bottom:32};
  const q=Math.abs(release),sin=Math.sin(q),cos=Math.cos(q);
  const safeCard=(w:number,top:number):BobRect|null=>{
    const rect={left:box.left,right:box.left+w,top,bottom:top+w*PENDULUM_CARD.height/PENDULUM_CARD.width};
    const hard={left:box.left,right:box.right,top:visible.top+EDGE,bottom:visible.bottom-EDGE};
    return inside(rect,hard)&&gap(rect,lock)>=BADGE_EDGE&&obstacles.every(o=>gap(rect,o)>=EDGE)?rect:null;
  };
  const tryAt=(ppm:number):BobStudioLayout|null=>{
    if(!sane(box))return null;
    const R=length*ppm,A=R*sin,ghost=Math.max(4,.08*ppm);
    const extent=Math.max(2*A+ghost,A+.324*ppm,A+ink.left,A+ink.right,Math.max(4,.06*ppm)+12)+PAD;
    const above=R+Math.max(ink.above,4+PAD),below=R*(1-cos)+Math.max(.18*ppm,ghost)+PAD;
    const lo=box.left+extent,hi=box.right-extent;
    if(lo>hi)return null;
    const width=Math.max(LEGIBLE_CARD_WIDTH,pendulumCardWorld(length).width*ppm);
    // The pivot label moves along a circle, not a bounding-box diagonal. Check
    // the smallest |sin theta| that can put its ink over the fixed lock badge.
    const minY=(x:number)=>{
      const y=box.top+above;
      const l=(x-lock.right-Math.max(ink.left,.324*ppm)-BADGE_EDGE)/R;
      const r=(x-lock.left+Math.max(ink.right,.324*ppm)+BADGE_EDGE)/R;
      const low=Math.max(-sin,l),high=Math.min(sin,r);
      if(low>high)return y;
      const s=clamp(0,low,high);
      return Math.max(y,lock.bottom+BADGE_EDGE+R*Math.sqrt(Math.max(0,1-s*s))+Math.max(ink.above,4+PAD));
    };
    const at=(x:number)=>{
      const top=minY(x),bottom=box.bottom-below;
      if(top>bottom)return null;
      const y=clamp(base.y,top,bottom);
      const rig={left:x-extent,right:x+extent,top:y-above,bottom:y+below};
      if(!inside(rig,box)||obstacles.some(o=>gap(rig,o)<EDGE-1e-7))return null;
      return {x,y,rig};
    };
    const side=safeCard(width,Math.max(CARD_TOP,visible.top+EDGE));
    if(side){
      const minX=Math.max(lo,side.right+PAD+EDGE+extent);
      if(minX<=hi){
        const v=at(clamp(base.x,minX,hi));
        if(v)return {status:'FIT',...v,ppm,card:{rect:side,lane:'left',clearance:v.rig.left-side.right-PAD}};
      }
    }
    const v=at(clamp(base.x,lo,hi));
    if(!v)return null;
    // A narrow, tall studio can have enough room below the entire physical
    // sweep even while the full ghost + an equally legible left card cannot fit.
    const lower=safeCard(width,Math.max(CARD_TOP,v.rig.bottom+EDGE));
    return lower?{status:'FIT',...v,ppm,card:{rect:lower,lane:'below',clearance:lower.top-v.rig.bottom}}:null;
  };
  const existing=tryAt(base.ppm);
  if(existing)return existing;
  // Never shrink world lengths independently, never zoom past the ground basis.
  // A tiny unrecognizable rig is not a qualification pass.
  let low=Math.min(base.ppm,MIN_RIG_LENGTH_CSS/length), high=base.ppm;
  let best=tryAt(low);
  if(best){
    for(let n=0;n<26;n++){
      const mid=(low+high)/2, fit=tryAt(mid);
      if(fit){low=mid;best=fit;}else{high=mid;}
    }
    return best;
  }
  // Preserve a real, full-size readable normalized readout if the host can
  // accommodate it, even if the physical rig itself has no available lane.
  const card=safeCard(LEGIBLE_CARD_WIDTH,Math.max(CARD_TOP,visible.top+EDGE));
  return failed(card?{rect:card,lane:'hold',clearance:0}:null);
}
