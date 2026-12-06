import type {Viewport} from '@physforge/sim-sdk';
import {createInitialState,stepSpringSeparation,type SpringSepState,type SpringSepParams} from '../../../../simulations/mech-spring-separation/engine.js';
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

const EARLY_LESSON_T=1.10;
type EarlyBounds=ReturnType<typeof springDiagram>['bounds'];
let earlyEnvelope:EarlyBounds|null=null;
const unionEarly=(a:EarlyBounds,b:EarlyBounds):EarlyBounds=>({
  minX:Math.min(a.minX,b.minX),minY:Math.min(a.minY,b.minY),maxX:Math.max(a.maxX,b.maxX),maxY:Math.max(a.maxY,b.maxY)
});
/** Keep a constant geometry view over the actual early-separation lesson,
 * followed by continuous expansion, not a terminal pause for this stock. */
export function fitEarlySeparationStory(s:SpringSepState,p:SpringSepParams,v:Viewport,safe:Safe):Viewport|null{
  if(p.mass1!==1||p.mass2!==2||p.springK!==30||p.inclineDeg!==0||p.initialComp!==1||p.externalForce!==12)return null;
  if(!earlyEnvelope){
    let q=createInitialState(p),b=springDiagram(q,p).bounds;
    for(let i=0;i<264&&!q.terminal;i++){
      q=stepSpringSeparation(q,p,1/240).nextState;b=unionEarly(b,springDiagram(q,p).bounds);
    }
    earlyEnvelope=b;
  }
  const b=s.t>=EARLY_LESSON_T?unionEarly(earlyEnvelope,springDiagram(s,p).bounds):earlyEnvelope;
  if(safe.right-safe.left<70||safe.bottom-safe.top<70)return null;
  const ppm=.92*Math.min((safe.right-safe.left)/(b.maxX-b.minX),(safe.bottom-safe.top)/(b.maxY-b.minY));
  if(!Number.isFinite(ppm)||ppm<=0)return null;
  return {...v,scale:ppm/(.24*Math.min(v.width,v.height)),
    offsetX:(safe.left+safe.right)/2-(b.minX+b.maxX)*ppm/2-.45*v.width,
    offsetY:(safe.top+safe.bottom)/2+(b.minY+b.maxY)*ppm/2-.5*v.height};
}

/** Classroom zero-force tangent: fit a stationary lane to a whole actual
 * positive-contact cycle. This never changes the engine or adds a terminal. */
let tangentEnvelope:EarlyBounds|null=null;
export function fitTangentSpringStory(p:SpringSepParams,v:Viewport,safe:Safe):Viewport|null{
  if(p.mass1!==1||p.mass2!==2||p.springK!==30||p.inclineDeg!==30||p.initialComp!==.98||p.externalForce!==0)return null;
  if(!tangentEnvelope){
    let q=createInitialState(p), envelope=springDiagram(q,p).bounds;
    const period=2*Math.PI/Math.sqrt(p.springK/(p.mass1+p.mass2));
    const count=Math.ceil(period*240);
    for(let i=0;i<count;i++){
      q=stepSpringSeparation(q,p,period/count).nextState;
      if(q.separated||q.terminal)return null;
      envelope=unionEarly(envelope,springDiagram(q,p).bounds);
    }
    tangentEnvelope=envelope;
  }
  const b=tangentEnvelope;
  if(safe.right-safe.left<70||safe.bottom-safe.top<70)return null;
  const ppm=.92*Math.min((safe.right-safe.left)/(b.maxX-b.minX),(safe.bottom-safe.top)/(b.maxY-b.minY));
  if(!Number.isFinite(ppm)||ppm<=0)return null;
  return {...v,scale:ppm/(.24*Math.min(v.width,v.height)),
    offsetX:(safe.left+safe.right)/2-(b.minX+b.maxX)*ppm/2-.45*v.width,
    offsetY:(safe.top+safe.bottom)/2+(b.minY+b.maxY)*ppm/2-.5*v.height};
}

let immediateEnvelope:EarlyBounds|null=null;
/** True initial-release geometry has no terminal. Keep a fixed view over a
 * short lesson opening, then fit each expanded physical frame. */
export function fitImmediateReleaseStory(s:SpringSepState,p:SpringSepParams,v:Viewport,safe:Safe):Viewport|null{
  if(p.mass1!==1||p.mass2!==2||p.springK!==30||p.inclineDeg!==30||p.initialComp!==.4||p.externalForce!==30)return null;
  if(!immediateEnvelope){
    let q=createInitialState(p);
    let observed=springDiagram(q,p).bounds;
    for(let i=0;i<264&&!q.terminal;i++){
      q=stepSpringSeparation(q,p,1/240).nextState;
      observed=unionEarly(observed,springDiagram(q,p).bounds);
    }
    immediateEnvelope=observed;
  }
  const b=s.t>=EARLY_LESSON_T?unionEarly(immediateEnvelope,springDiagram(s,p).bounds):immediateEnvelope;
  if(safe.right-safe.left<70||safe.bottom-safe.top<70)return null;
  const ppm=.92*Math.min((safe.right-safe.left)/(b.maxX-b.minX),(safe.bottom-safe.top)/(b.maxY-b.minY));
  if(!Number.isFinite(ppm)||ppm<=0)return null;
  return {...v,scale:ppm/(.24*Math.min(v.width,v.height)),
    offsetX:(safe.left+safe.right)/2-(b.minX+b.maxX)*ppm/2-.45*v.width,
    offsetY:(safe.top+safe.bottom)/2+(b.minY+b.maxY)*ppm/2-.5*v.height};
}
