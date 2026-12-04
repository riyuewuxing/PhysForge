import { classroomMarkScale } from '@physforge/sim-sdk';
import type { WaveOpticsParams } from './engine.js';

export const GRATING_APERTURE_HEADING = '狭缝开口平面 · 比例示意';
export const GRATING_SCREEN_HEADING = '远场图样 · sin θ · 非屏上距离';

/** Visual policy for the six-slit classroom example, independent of wavelength,
 * preset-ID lifecycle and any host/global mode. Other diagrams opt out. */
export function isMissingThirdTeachingGeometry(
  p: Pick<WaveOpticsParams, 'mode' | 'slitCountN' | 'slitWidthMicron' | 'gratingPitchMicron'>,
): boolean {
  return p.mode === 'single-slit-grating' && p.slitCountN === 6 &&
    p.slitWidthMicron === 4 && p.gratingPitchMicron === 12;
}

/** Apply the same annotation lanes to the two staged 633 nm comparisons of
 * the 4 µm classroom aperture, without opting other grating presets in.
 * N=1 has no grating pitch; its dormant d value is intentionally ignored. */
export function usesClassroomGratingLabels(
  p: Pick<WaveOpticsParams, 'mode' | 'slitCountN' | 'slitWidthMicron' | 'gratingPitchMicron' | 'wavelengthNm'>,
): boolean {
  if (isMissingThirdTeachingGeometry(p)) return true;
  // Keep the two exact factory diffraction variants legible in a short lecture canvas.
  if(p.mode==='single-slit-grating'&&((p.slitCountN===6&&p.slitWidthMicron===2&&p.gratingPitchMicron===5&&p.wavelengthNm===500)||
    (p.slitCountN===1&&p.slitWidthMicron===4&&p.wavelengthNm===589)))return true;
  return p.mode === 'single-slit-grating' && p.slitWidthMicron === 4 && p.wavelengthNm === 633 &&
    (p.slitCountN === 1 || (p.slitCountN === 6 && p.gratingPitchMicron === 10));
}

export function gratingTeachingLabelFont(width: number, height: number): number {
  return 12 + Math.round(24 * (classroomMarkScale(width, height) - 1));
}

/** A compact aperture heading gets its own real slot between the N/a caption
 * and upper edge of the opaque bars. No guess about host title coordinates. */
export function gratingApertureHeadingY(
  oldY: number, dimensionsY: number, barTop: number, labelHeight: number,
): number {
  const first = dimensionsY + labelHeight + 4;
  const last = barTop - labelHeight / 2 - 4;
  return dimensionsY - oldY < labelHeight * 2 + 9 && first <= last ? (first + last) / 2 : oldY;
}

export function gratingPatternHeadingY(rasterTop: number, labelHeight: number): number {
  return rasterTop - labelHeight / 2 - 4;
}

/** Keep the horizontal axis title between its common tick row and the native
 * wavelength handle's hover lane, with the original anchor preferred. */
export function gratingAxisTitleY(
  preferredY: number, tickY: number, railY: number, labelHeight: number,
): number {
  const first = tickY + labelHeight + 3, last = railY - 9 - labelHeight / 2 - 3;
  return first <= last ? Math.max(first, Math.min(last, preferredY)) : preferredY;
}
