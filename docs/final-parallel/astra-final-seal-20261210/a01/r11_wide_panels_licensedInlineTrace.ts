import type uPlot from 'uplot';
import { licensedPupilOptions as baseOptions, licensedPupilSize as baseSize } from './licensedPupilProjection.js';
export { useLicensedProjection } from './licensedPupilProjection.js';

// On ultra-wide boards the horizontal plot has room for both channel
// controls side-by-side. Size the visible plot itself, not a cropped wrapper.
// Preserve the original responsive axes, labels, fonts and data stride.
export function licensedPupilSize(wrap: HTMLElement) {
  const box=baseSize(wrap);
  if(box.height===150 || wrap.clientWidth<3000 ||
     !matchMedia('(min-width:3000px) and (min-height:1600px)').matches)return box;
  return {...box,height:Math.max(226,Math.min(box.height,Math.round(innerHeight*.11)))};
}
export function licensedPupilOptions(opts:uPlot.Options,wrap:HTMLElement):uPlot.Options {
  const first=baseOptions(opts,wrap);
  return first===opts?first:{...first,...licensedPupilSize(wrap)};
}
