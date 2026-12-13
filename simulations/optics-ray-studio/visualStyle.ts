import { opticalScene } from './sceneGeometry.js';
import { createInitialState, type OpticsParams } from './engine.js';

type Point = { x: number; y: number };
export const TIR_WINDOW = { halfWidth: 2.55, halfHeight: 2.42 };

/** CSS-pixel teaching ink follows the actual visible optical lane, not DPR
 * or user zoom. Preserve the compact minimum without the old UHD ceiling. */
export function resolveTirInkScale(width:number,height:number,usableWidth=width){
  if(![width,height,usableWidth].every(Number.isFinite))return {beam:.76,font:.82,detail:1};
  const beam=Math.max(.76,Math.min(width,height,usableWidth)/650);
  return {beam,font:Math.max(.82,beam),detail:Math.max(1,beam)};
}

/** The standalone canvas is already to the left of its inspector. Do not
 * reserve the floating workbench inspector a second time. Keep an isotropic
 * world-to-screen scale; no model coordinates or physical angles change. */
export function resolveOpticsSliceCamera(params: OpticsParams, width: number, height: number, usableWidth=width) {
  const w=Math.max(1,width),h=Math.max(1,height),base=Math.min(w,h)*.24,lane=Math.max(1,Math.min(w,usableWidth));
  const isInterface=params.sceneMode==='tir-interface';
  const bounds=isInterface
    ? {minX:-TIR_WINDOW.halfWidth,maxX:TIR_WINDOW.halfWidth,minY:-TIR_WINDOW.halfHeight,maxY:TIR_WINDOW.halfHeight}
    : opticalScene(createInitialState(params),params).bounds;
  // The reference interface is right-biased within the measured unobscured
  // workbench lane. Preserve the standalone/portrait/other-scene camera.
  const hero=isInterface&&lane<w&&w>=900&&h>=440&&w>h;
  const scale=Math.max(.1,Math.min(1.3,(lane-36)/((bounds.maxX-bounds.minX)*base),(h-(hero?56:isInterface?84:70))/((bounds.maxY-bounds.minY)*base)));
  const bias=hero?Math.max(0,Math.min(lane*.105,(lane-(bounds.maxX-bounds.minX)*base*scale)/2-18)):0;
  return {scale,offsetX:lane*.5+bias-w*.45-(bounds.minX+bounds.maxX)*.5*base*scale,
    offsetY:isInterface?-.025*h:(bounds.minY+bounds.maxY)*.5*base*scale};
}

/** Perceptual compression for display, not linear radiometry. Zero power
 * has no drawable beam. Every visible width and alpha is monotonic in power. */
export function heroBeamStyle(power:number,scale:number,paper:boolean) {
  if(!Number.isFinite(power)||power<=1e-12||!Number.isFinite(scale)||scale<=0)return null;
  const strength=Math.sqrt(Math.min(1,power));
  return {outerWidth:(26+15*strength)*scale,outerAlpha:.012+.030*strength,
    transitionWidth:(17+12*strength)*scale,transitionAlpha:.020+.044*strength,
    middleWidth:(11+7*strength)*scale,middleAlpha:.028+.061*strength,
    innerWidth:(7+5*strength)*scale,innerAlpha:.045+.085*strength,
    coreWidth:((paper?3.3:3.6)+2*strength)*scale,coreAlpha:paper?.55+.45*strength:.30+.70*strength,
    highlightWidth:(.8+1.2*strength)*scale,highlightAlpha:.19+.62*strength};
}

/** A finite viewing window on two half spaces. Feathered decorative tint
 * never adds top/side refracting interfaces or clips the true optical rays. */
export function drawTirMediumWindow(ctx:CanvasRenderingContext2D,left:number,right:number,top:number,bottom:number,hit:Point,paper:boolean,detail=1,dpr=1){
  if(![left,right,top,bottom,hit.x,hit.y].every(Number.isFinite)||right<=left||top>=hit.y||bottom<=hit.y)return;
  const w=right-left;
  // The reference glass tint is a shallow viewing band. Leave the physical
  // half spaces, ray endpoints, camera bounds and the sole interface unchanged.
  const tintTop=hit.y+(top-hit.y)*.56,tintBottom=hit.y+(bottom-hit.y)*(paper?.56:.68);
  ctx.save();
  const upper=ctx.createLinearGradient(0,tintTop,0,hit.y);
  // A short feather at the top keeps this a viewing window, not a
  // second optical interface. The rest reads as continuous glass rather
  // than a dark empty half-plane; projector contrast remains unchanged.
  upper.addColorStop(0,paper?'rgba(56,189,248,.035)':'rgba(120,182,231,.31)');
  upper.addColorStop(.09,paper?'rgba(56,189,248,.05)':'rgba(99,159,205,.36)');
  upper.addColorStop(.42,paper?'rgba(56,189,248,.10)':'rgba(112,178,220,.42)');
  upper.addColorStop(.77,paper?'rgba(56,189,248,.16)':'rgba(108,181,229,.43)');
  upper.addColorStop(1,paper?'rgba(56,189,248,.20)':'rgba(104,179,223,.43)');
  ctx.fillStyle=upper;
  ctx.beginPath();ctx.moveTo(left,tintTop);ctx.lineTo(right,tintTop);ctx.lineTo(right,hit.y);ctx.lineTo(left,hit.y);ctx.closePath();ctx.fill();
  // A soft local specular wash provides glass-like depth without extra walls.
  if(!paper){
    // Reuse the exact same world-space polygon for the second material layer.
    const wash=ctx.createRadialGradient(hit.x,hit.y,0,hit.x,hit.y,Math.max(w*.54,hit.y-tintTop));
    wash.addColorStop(0,'rgba(151,213,245,.23)');
    wash.addColorStop(.48,'rgba(106,176,221,.075)');wash.addColorStop(1,'rgba(72,139,184,0)');
    ctx.fillStyle=wash;ctx.fill();
    const sheen=ctx.createLinearGradient(left,tintTop,right,hit.y);
    for(const [z,a] of [[0,.12],[.30,.015],[.51,.08],[.68,.14],[.78,0],[1,0]] as const)
      sheen.addColorStop(z,'rgba(200,228,255,'+a+')');
    ctx.fillStyle=sheen;ctx.fill();
  }
  const lower=ctx.createLinearGradient(0,hit.y,0,tintBottom);
  lower.addColorStop(0,paper?'rgba(100,116,139,.07)':'rgba(112,138,167,.13)');
  lower.addColorStop(.24,paper?'rgba(100,116,139,.035)':'rgba(112,138,167,.075)');
  lower.addColorStop(.85,paper?'rgba(100,116,139,.01)':'rgba(112,138,167,.045)');
  lower.addColorStop(1,'rgba(100,116,139,0)');
  ctx.fillStyle=lower;
  ctx.beginPath();ctx.moveTo(left,hit.y);ctx.lineTo(right,hit.y);ctx.lineTo(right,tintBottom);ctx.lineTo(left,tintBottom);ctx.closePath();ctx.fill();
  // Only this horizontal line is the actual material interface.
  ctx.strokeStyle=paper?'#64748b':'rgba(143,212,250,.72)';ctx.lineWidth=1.5*detail;
  if(!paper){ctx.shadowColor='#78c9ec';ctx.shadowBlur=9*detail*dpr;}
  ctx.beginPath();ctx.moveTo(left,hit.y);ctx.lineTo(right,hit.y);ctx.stroke();
  if(!paper){
    ctx.shadowBlur=0;ctx.strokeStyle='rgba(206,236,255,.36)';ctx.lineWidth=.8*detail;
    ctx.stroke();
  }
  ctx.restore();
}

/** Decorative arrow geometry on the exact physical ray centerline.
 * Outgoing shafts stop within the arrow head, so their bright round caps
 * cannot extend beyond the true endpoint. Incident rays reach the interface. */
export function heroRayPaintGeometry(from:Point,to:Point,incident:boolean,scale:number){
  const dx=to.x-from.x,dy=to.y-from.y,len=Math.hypot(dx,dy);
  if(!Number.isFinite(len)||len<1e-6||!Number.isFinite(scale)||scale<=0)return null;
  const ux=dx/len,uy=dy/len,offset=incident?Math.min(15*scale,len*.20):0;
  const head=Math.min(20*scale,len*.22),half=head*.46;
  const tip={x:to.x-ux*offset,y:to.y-uy*offset};
  const shaft=incident?to:{x:tip.x-ux*head*.72,y:tip.y-uy*head*.72};
  return {tip,shaft,corner1:{x:tip.x-ux*head-uy*half,y:tip.y-uy*head+ux*half},
    corner2:{x:tip.x-ux*head+uy*half,y:tip.y-uy*head-ux*half}};
}

/** Real ray centerline and direction, with a soft multiscale warm/cool halo.
 * The tip stays on the ray and the incidence arrow leaves the handle clear. */
export function drawTirHeroRay(ctx:CanvasRenderingContext2D,from:Point,to:Point,color:string,power:number,incident:boolean,transmitted:boolean,paper:boolean,scale:number,dpr=1){
  const style=heroBeamStyle(power,scale,paper),g=heroRayPaintGeometry(from,to,incident,scale);
  if(!style||!g)return;
  ctx.save();ctx.lineCap='round';ctx.strokeStyle=color;ctx.fillStyle=color;
  ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.lineTo(g.shaft.x,g.shaft.y);
  if(!paper){
    // Keep each broad halo faint: the bright, softly blurred core supplies
    // the light, rather than an opaque-looking wide rectangular stripe.
    ctx.globalAlpha=style.outerAlpha;ctx.lineWidth=style.outerWidth;ctx.shadowColor=color;ctx.shadowBlur=25*scale*dpr;ctx.stroke();
    ctx.shadowBlur=12*scale*dpr;ctx.globalAlpha=style.transitionAlpha;ctx.lineWidth=style.transitionWidth;ctx.stroke();
    ctx.shadowBlur=8*scale*dpr;ctx.globalAlpha=style.middleAlpha;ctx.lineWidth=style.middleWidth;ctx.stroke();
    ctx.shadowBlur=4*scale*dpr;ctx.globalAlpha=style.innerAlpha;ctx.lineWidth=style.innerWidth;ctx.stroke();
    ctx.shadowBlur=13*scale*dpr;
  }
  ctx.lineCap=incident?'round':'butt';
  ctx.globalAlpha=style.coreAlpha;ctx.lineWidth=style.coreWidth;ctx.stroke();
  ctx.shadowBlur=0;
  if(!paper){
    ctx.strokeStyle=transmitted?'#e0fdff':'#fff6db';
    ctx.globalAlpha=style.highlightAlpha;ctx.lineWidth=style.highlightWidth;ctx.stroke();
  }
  ctx.globalAlpha=style.coreAlpha;ctx.fillStyle=color;
  ctx.beginPath();ctx.moveTo(g.tip.x,g.tip.y);ctx.lineTo(g.corner1.x,g.corner1.y);ctx.lineTo(g.corner2.x,g.corner2.y);ctx.closePath();ctx.fill();ctx.restore();
}

export function drawTirHitRing(ctx:CanvasRenderingContext2D,p:Point,warm:string,paper:boolean,scale:number,dpr=1){
  ctx.save();
  if(!paper){
    const g=ctx.createRadialGradient(p.x,p.y,3*scale,p.x,p.y,27*scale);
    g.addColorStop(0,'rgba(255,221,151,.38)');g.addColorStop(.40,'rgba(255,205,125,.16)');g.addColorStop(1,'rgba(255,205,125,0)');
    ctx.fillStyle=g;ctx.fillRect(p.x-27*scale,p.y-27*scale,54*scale,54*scale);
  }
  ctx.strokeStyle=warm;ctx.lineWidth=(paper?2.5:3)*scale;ctx.fillStyle=paper?'#fff':'rgba(253,210,133,.16)';
  if(!paper){ctx.shadowColor=warm;ctx.shadowBlur=13*scale*dpr;}
  ctx.beginPath();ctx.arc(p.x,p.y,(paper?10:16.5)*scale,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.shadowBlur=0;
  ctx.restore();
}

/** Present the actual solver critical angle in the collapsed formula card.
 * Undefined is not zero; no critical angle exists for n1 <= n2. */
export function tirCriticalEquation(criticalAngleDeg:number|null):string{
  return criticalAngleDeg===null?'n_1\\le n_2:\\ \\text{无临界角}':`C=\\arcsin\\frac{n_2}{n_1}=${criticalAngleDeg.toFixed(1)}^\\circ`;
}
