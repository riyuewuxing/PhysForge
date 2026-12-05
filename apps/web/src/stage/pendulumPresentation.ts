import { classroomMarkScale, type Viewport } from '@physforge/sim-sdk';
import { PENDULUM_CARD, pendulumTeachingBounds } from '../../../../simulations/mech-shm-resonance/diagramGeometry.js';
import { fitAtomicCamera, type AtomicCameraSafeRect } from './atomicCamera.js';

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
