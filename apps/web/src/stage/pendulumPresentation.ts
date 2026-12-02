import { classroomMarkScale, type Viewport } from '@physforge/sim-sdk';
import { pendulumTeachingBounds } from '../../../../simulations/mech-shm-resonance/diagramGeometry.js';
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
