import { createWorldMapper } from '@physforge/sim-sdk';

/**
 * Measured from the B4 analytic spring geometry: fixed post including its
 * thickness, coil attachments, and the entire oscillator travel plus its
 * half-width. The ideal rail is support, not a pair of physical stops;
 * decorative extensions of that rail are deliberately not used as fit bounds.
 */
export const B4_SPRING_APPARATUS = Object.freeze({minX:-3.35,maxX:1.08,minY:-1.56,maxY:-.36});
const springCenterX=(B4_SPRING_APPARATUS.minX+B4_SPRING_APPARATUS.maxX)/2;
const springCenterY=(B4_SPRING_APPARATUS.minY+B4_SPRING_APPARATUS.maxY)/2;
const springFitHalfWidth=(B4_SPRING_APPARATUS.maxX-B4_SPRING_APPARATUS.minX)/(2*.72);
const springFitHalfHeight=(B4_SPRING_APPARATUS.maxY-B4_SPRING_APPARATUS.minY)/(2*.70);

/** Reserve stable space for the moving readout without fitting its current pose. */
export const B4_SPRING_CLASSROOM_ENVELOPE=Object.freeze({
  minX:springCenterX-springFitHalfWidth,maxX:springCenterX+springFitHalfWidth,
  minY:springCenterY-springFitHalfHeight,maxY:springCenterY+springFitHalfHeight
});

/** A viewport-only initial/standalone fit; the host can shrink it further
 * against its actual floating inspector. It cannot change while the mass moves. */
export function b4SpringNaturalCamera(width:number,height:number){
  const w=Number.isFinite(width)?Math.max(1,width):944;
  const h=Number.isFinite(height)?Math.max(1,height):582;
  const unit={width:w,height:h,dpr:1,scale:1,offsetX:0,offsetY:0};
  const marginX=Math.min(24,w/8),marginY=Math.min(24,h/8);
  const target=Math.min((w-2*marginX)/(2*springFitHalfWidth),(h-2*marginY)/(2*springFitHalfHeight));
  const scale=Math.min(20,Math.max(.1,target/createWorldMapper(unit).ppm));
  const center=createWorldMapper({...unit,scale}).toScreen(springCenterX,springCenterY);
  return {scale,offsetX:w/2-center.x,offsetY:h/2-center.y};
}

export const B4_ATWOOD_MASS_PAPER_INK='#9d174d';

/** Screen typography, deliberately independent of zoom and device pixel ratio. */
export function b4AtwoodTypography(width:number,height:number){
  const d=Math.min(width,height);
  const mix=Number.isFinite(d)?Math.min(1,Math.max(0,(d-680)/1250)):0;
  const velocityPx=Math.round(13+9*mix),statusPx=Math.round(13+7*mix);
  const massIdlePx=Math.round(11+7*mix),massHoverPx=massIdlePx+1;
  return {velocityPx,statusPx,massIdlePx,massHoverPx,
    speedGap:Math.max(9,Math.round(.68*velocityPx)),
    speedBaseline:Math.max(5,Math.round(.35*velocityPx)),
    statusBaseline:Math.max(26,statusPx+10),
    massBaseline:Math.max(4,Math.round(.30*massIdlePx)),
    massHoverHeight:massHoverPx+10
  };
}
