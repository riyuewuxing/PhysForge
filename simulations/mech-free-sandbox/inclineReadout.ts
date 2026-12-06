import type {DiagramPrimitive} from '@physforge/sim-sdk';
import {b4AtwoodTypography} from './classroomView.js';
import type {SandboxParams, SandboxBodySnapshot} from './engine.js';

/** Only the resolved stock incline lesson, never the other B4 scenes or changed angles/masses. */
export function b4StockInclineSlide(params:SandboxParams):boolean {
  return params.scenario==='incline-slide'&&params.gravity===9.8&&params.inclineDeg===30&&
    params.restitution===.9&&params.friction===.05&&params.massRatio===1.5&&params.springK===20;
}

export function b4StockInclineTypography(width:number,height:number,params:SandboxParams) {
  return b4StockInclineSlide(params)?b4AtwoodTypography(width,height):null;
}

const blockTop=(b:SandboxBodySnapshot)=>b.y+Math.abs(Math.sin(b.angle))*b.halfW+Math.abs(Math.cos(b.angle))*b.halfH;

/** Keep vector outlines as authored. These three horizontal text labels are
 * moved off the unusually thin/rotated pieces, with space for both moving
 * blocks even at genuine near-contact. Positions are world metres in the
 * existing fixed print view; there is no camera or dynamics dependency. */
export function b4InclinePrintLabels(bodies:readonly SandboxBodySnapshot[]):DiagramPrimitive[] {
  const ramp=bodies.find(b=>b.id==='ramp'),slider=bodies.find(b=>b.id==='slider'),target=bodies.find(b=>b.id==='target');
  if(!ramp||!slider||!target)return [];
  const normalClear=.48,labelClear=.22,contactPitch=.34,near=Math.abs(slider.x-target.x)<.78;
  const pairTop=Math.max(blockTop(slider),blockTop(target));
  return [
    {kind:'text',align:'middle',text:ramp.label,x:ramp.x+normalClear*Math.sin(ramp.angle),y:ramp.y-normalClear*Math.cos(ramp.angle)},
    {kind:'text',align:'middle',text:slider.label,x:slider.x,y:(near?pairTop:blockTop(slider))+labelClear},
    {kind:'text',align:'middle',text:target.label,x:target.x,y:(near?pairTop+contactPitch:blockTop(target))+labelClear}
  ];
}
