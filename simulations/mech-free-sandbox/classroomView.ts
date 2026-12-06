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

/** Display rounding only; preserve sign wherever the two-decimal reading
 * resolves nonzero and do not change the simulated or plotted value. */
export function b4RoundedLargeClassroomVelocity(velocity:number):string {
  const text=velocity.toFixed(2);
  return text==='-0.00'?'0.00':text;
}

interface B4CollisionTypographyParams {
  scenario:string;restitution:number;massRatio:number;friction:number;
}

/** Scale the semantic ball readouts in the two stock collision lessons only.
 * Compact desktop/standalone ink stays byte-for-byte the legacy 13px role. */
export function b4StockCollisionVelocityPx(width:number,height:number,params:B4CollisionTypographyParams){
  const stock=params.scenario==='elastic-collision'&&params.friction===0&&
    ((params.restitution===1&&params.massRatio===1)||(params.restitution===0&&params.massRatio===2));
  return stock?b4AtwoodTypography(width,height).velocityPx:13;
}

const B4_ATWOOD_PULLEY_RADIUS = .28;
const B4_ATWOOD_PULLEY_Y = 1.4;
const B4_ATWOOD_START_Y = .10;
const B4_ATWOOD_LEFT_HALF_SIZE = .22;
const B4_ATWOOD_RIGHT_HALF_SIZE = .24;
const b4AtwoodContactCenter = (halfSize: number) => B4_ATWOOD_PULLEY_Y
  - Math.sqrt(B4_ATWOOD_PULLEY_RADIUS ** 2 - (B4_ATWOOD_PULLEY_RADIUS - halfSize) ** 2) - halfSize;
const atwoodLeftUpper = b4AtwoodContactCenter(B4_ATWOOD_LEFT_HALF_SIZE);
const atwoodRightUpper = b4AtwoodContactCenter(B4_ATWOOD_RIGHT_HALF_SIZE);
const atwoodLeftLower = 2 * B4_ATWOOD_START_Y - atwoodRightUpper;
const atwoodRightLower = 2 * B4_ATWOOD_START_Y - atwoodLeftUpper;

/** Both directions of the real first pulley contact. The hanging masses
 * exchange height under the light-rope constraint, not under a camera clamp. */
export const B4_ATWOOD_APPARATUS = Object.freeze({
  minX: -B4_ATWOOD_PULLEY_RADIUS - B4_ATWOOD_LEFT_HALF_SIZE,
  maxX: B4_ATWOOD_PULLEY_RADIUS + B4_ATWOOD_RIGHT_HALF_SIZE,
  minY: Math.min(atwoodLeftLower - B4_ATWOOD_LEFT_HALF_SIZE, atwoodRightLower - B4_ATWOOD_RIGHT_HALF_SIZE),
  maxY: B4_ATWOOD_PULLEY_Y + B4_ATWOOD_PULLEY_RADIUS
});

/**
 * Only the compact, docked presentation stage calls this fit (measured
 * 944×582, with title above, formula right and controls below). Respect the
 * narrow and wide fallbacks rather than applying a global B4 camera.
 */
export function b4AtwoodCompactPresentationLayout(width: number, height: number) {
  if (!(width >= 680 && width <= 1040 && height >= 430 && height <= 660)) return null;
  return b4AtwoodPresentationLayout(width, height, .76);
}

/** The docked preset-story stage has already reserved caption, formula and
 * control lanes. Use all of the remaining usable height, rather than dropping
 * to the studio camera at 405 CSS px. Both true first-contact endpoints and
 * the same fixed-pixel label/handle budgets stay in the fit. */
export function b4AtwoodNarrowStoryLayout(width: number, height: number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 48 || height <= 66) return null;
  return b4AtwoodPresentationLayout(width, height, .88);
}

function b4AtwoodPresentationLayout(width: number, height: number, apparatusFraction: number) {
  const safe = { left: 24, right: width - 24, top: 42, bottom: height - 24 };
  const text = b4AtwoodTypography(width, height);
  const apparatus = B4_ATWOOD_APPARATUS;
  const reserveSpeed = 146;
  const labels = [
    // Actual compact glyphs are about 111–116 px wide. Budget 146 px for
    // signed values, stroke, the font fallback and the two outward labels.
    ...[atwoodLeftLower, atwoodLeftUpper].map(y => ({
      x: apparatus.minX, y, leftPx: -text.speedGap - reserveSpeed, rightPx: 0,
      topPx: -text.velocityPx, bottomPx: text.speedBaseline + 4
    })),
    ...[atwoodRightLower, atwoodRightUpper].map(y => ({
      x: apparatus.maxX, y, leftPx: 0, rightPx: text.speedGap + reserveSpeed,
      topPx: -text.velocityPx, bottomPx: text.speedBaseline + 4
    })),
    // The real anchor remains above m₂ on the rope. Reserve its idle
    // caption, 15 px hover circle, and tooltip at (x+14, y−18).
    ...[atwoodRightLower, atwoodRightUpper].map(y => ({
      x: B4_ATWOOD_PULLEY_RADIUS, y: y + B4_ATWOOD_RIGHT_HALF_SIZE + .5,
      leftPx: -16, rightPx: 92,
      topPx: -18 - text.massHoverHeight / 2 - 3, bottomPx: 16
    }))
  ];
  const ppm = apparatusFraction * (safe.bottom - safe.top) / (apparatus.maxY - apparatus.minY);
  const nominal = { width, height, dpr: 1, scale: 1, offsetX: 0, offsetY: 0 };
  const scale = ppm / createWorldMapper(nominal).ppm;
  return { scale, apparatus, labels, safe };
}
