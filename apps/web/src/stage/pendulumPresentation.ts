import { classroomMarkScale, type Viewport } from '@physforge/sim-sdk';
import { PENDULUM_CARD, pendulumTeachingBounds, pendulumCardWorld } from '../../../../simulations/mech-shm-resonance/diagramGeometry.js';
import { fitAtomicCamera, type AtomicCameraSafeRect } from './atomicCamera.js';
import { measuredDiagramLane, measuredFiniteDiagramLane, intersectingLaneObstacles, type LaneObstacle } from './measuredDiagramLane.js';

export function fitPendulumPresentation(viewport:Viewport,length:number,mode:string,safe:AtomicCameraSafeRect) {
  if(!Number.isFinite(length)||length<.4||length>3||safe.right-safe.left<280||safe.bottom-safe.top<240)return null;
  const mark=classroomMarkScale(viewport.width,viewport.height);
  const bounds=pendulumTeachingBounds(length,mode);
  // Start above natural zoom, then let the entire envelope and pixel-size
  // labels decide the fit. No state dependence, so points cannot cause jitter.
  return fitAtomicCamera({...viewport,scale:Math.min(3.4,2.5/length)},bounds,
    [{x:0,y:0,leftPx:-117*mark,rightPx:117*mark,topPx:-40*mark,bottomPx:10*mark}],safe);
}

/** Fit both independent pieces without shrinking the normalized chart with the physical rod. */
export function fitForcedPendulumStory(viewport:Viewport,length:number,safe:AtomicCameraSafeRect){
  if(!Number.isFinite(length)||length<.4||length>3)return null;
  const scale=Math.max(1,Math.min(2.5,viewport.width/1400));
  const cardW=PENDULUM_CARD.width*scale,cardH=PENDULUM_CARD.height*scale;
  const gap=18*scale,rightStart=safe.left+cardW+gap;
  if(safe.right-rightStart<280||safe.bottom-safe.top<cardH+16)return null;
  const camera=fitAtomicCamera({...viewport,scale:Math.min(3.4,2.5/length)},
    {minX:-length-.14,maxX:length+.14,minY:-length-.22,maxY:length+.15},
    [{x:0,y:0,leftPx:-117*scale,rightPx:117*scale,topPx:-40*scale,bottomPx:10*scale}],
    {...safe,left:rightStart});
  if(!camera)return null;
  return {camera:camera.camera,theoryCard:{x:safe.left,y:(safe.top+safe.bottom-cardH)/2,scale}};
}

/** In free modes the initial release is from rest and mechanical energy is
 * constant or decreasing. Both actual and linear comparison angles stay
 * inside +/- release. Driven motion retains the entire rotation envelope.
 * Keep the separate normalized card's actual world rectangle. */
export function pendulumDirectBounds(length:number,mode:string,angleDeg:number){
  if(mode==='forced-resonance')return pendulumTeachingBounds(length,mode);
  const amplitude=length*Math.sin(Math.min(90,Math.abs(angleDeg))*Math.PI/180);
  const card=pendulumCardWorld(length),rig=Math.max(.37,amplitude+.14);
  return {minX:Math.min(-rig,mode==='damped-free'?Infinity:card.x-.04),maxX:rig,
    minY:Math.min(-length-.22,mode==='damped-free'?Infinity:card.y-card.height-.04),
    maxY:Math.max(.22,mode==='damped-free'?0:card.y+.04)};
}
export function fitPendulumDirect(viewport:Viewport,length:number,mode:string,angleDeg:number,safe:AtomicCameraSafeRect){
  if(!Number.isFinite(length)||length<.4||length>3||!Number.isFinite(angleDeg)||Math.abs(angleDeg)>90||
     safe.right-safe.left<220||safe.bottom-safe.top<160)return null;
  const mark=classroomMarkScale(viewport.width,viewport.height);
  const bounds=pendulumDirectBounds(length,mode,angleDeg);
  return fitAtomicCamera({...viewport,scale:Math.min(5,4/length)},bounds,
    [{x:0,y:0,leftPx:-117*mark,rightPx:117*mark,topPx:-40*mark,bottomPx:10*mark},
     {x:Math.max(0,length*Math.sin(Math.abs(angleDeg)*Math.PI/180)),y:-length*Math.cos(angleDeg*Math.PI/180),
       leftPx:-18*mark,rightPx:72*mark,topPx:-18*mark,bottomPx:18*mark}],safe);
}

/** A tall top-right card in portrait can leave a wider, usable rectangle
 * below it. Choose that real lane only if the ordinary side lane cannot fit
 * the M11 minimum. All other models and authored cameras stay unchanged. */
export function measuredPendulumLane(w:number,h:number,os:readonly LaneObstacle[],presentation:boolean){
  const side=measuredFiniteDiagramLane(w,h,os,presentation);
  if(!presentation||w>=h||side.right-side.left>=220)return side;
  const visible=intersectingLaneObstacles(w,h,os),edge=Math.max(12,Math.min(w,h)*.035);
  const headerBottom=Math.max(edge,...visible.filter(o=>o.role==='title').map(o=>o.rect.bottom));
  const below=measuredDiagramLane(w,h,visible.map(o=>o.role==='panel'&&o.rect.top<=headerBottom+edge?{...o,role:'title' as const}:o));
  return below.right-below.left>=220&&below.bottom-below.top>=160?below:side;
}
