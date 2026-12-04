import type {Viewport} from '@physforge/sim-sdk';
import {createInitialState,stepSpringSeparation,type SpringSepParams} from '../../../../simulations/mech-spring-separation/engine.js';
import {springDiagram} from '../../../../simulations/mech-spring-separation/diagram.js';
type Safe={left:number;right:number;top:number;bottom:number};
/** Fixed physical envelope of only the finite 30° stock classroom event.
 * Fit actual rotated scene geometry over its exact solver steps through the
 * modeled first recontact; no render interpolation or hidden live state. */
export function fitInclineSpringStory(p:SpringSepParams,v:Viewport,safe:Safe):Viewport|null{
  let q=createInitialState(p);
  const b={...springDiagram(q,p).bounds};
  const include=()=>{
    const a=springDiagram(q,p).bounds;
    b.minX=Math.min(b.minX,a.minX);b.minY=Math.min(b.minY,a.minY);
    b.maxX=Math.max(b.maxX,a.maxX);b.maxY=Math.max(b.maxY,a.maxY);
  };
  for(let k=0;k<420&&!q.terminal;k++){q=stepSpringSeparation(q,p,1/240).nextState;include();}
  if(!q.terminal||safe.right-safe.left<70||safe.bottom-safe.top<70)return null;
  const ppm=.92*Math.min((safe.right-safe.left)/(b.maxX-b.minX),(safe.bottom-safe.top)/(b.maxY-b.minY));
  if(!Number.isFinite(ppm)||ppm<=0)return null;
  return {...v,scale:ppm/(.24*Math.min(v.width,v.height)),
    offsetX:(safe.left+safe.right)/2-(b.minX+b.maxX)*ppm/2-.45*v.width,
    offsetY:(safe.top+safe.bottom)/2+(b.minY+b.maxY)*ppm/2-.5*v.height};
}
