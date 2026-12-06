import { describe, expect, it } from 'vitest';
import {
  GRATING_APERTURE_HEADING, GRATING_SCREEN_HEADING, gratingApertureHeadingY,
  gratingAxisTitleY, gratingPatternHeadingY, gratingTeachingLabelFont, isMissingThirdTeachingGeometry, usesClassroomGratingLabels,
} from './gratingClassroomLayout.js';
import { waveOpticsPresets } from './presets.js';
import type { WaveOpticsParams } from './engine.js';

const p = (id: string) => waveOpticsPresets.find(x => x.id === id)!.params as WaveOpticsParams;

describe('one classroom grating layout', () => {
  it('accepts the existing six-slit third-order geometry and real wavelength edits', () => {
    const target = p('grating-missing-order-3');
    expect(isMissingThirdTeachingGeometry(target)).toBe(true);
    const changed = { ...target, wavelengthNm: 520 };
    expect(isMissingThirdTeachingGeometry(changed)).toBe(true);
    expect(isMissingThirdTeachingGeometry({ ...changed, slitCountN: 5 })).toBe(false);
  });
  it('does not alter the exact Newton, flat-contact or other grating routes', () => {
    for (const id of ['newtons-rings-standard', 'newton-dense-outer-rings', 'wedge-zero-angle',
      'grating-overlap-invalid']) {
      expect(isMissingThirdTeachingGeometry(p(id))).toBe(false);
      expect(usesClassroomGratingLabels(p(id))).toBe(false);
    }
  });
  it('reuses the lanes on the actual six-slit 12→10 µm comparison', () => {
    const stock = p('grating-missing-order-3');
    expect(usesClassroomGratingLabels(stock)).toBe(true);
    const rational = { ...stock, gratingPitchMicron: 10 };
    expect(usesClassroomGratingLabels(rational)).toBe(true);
    expect(usesClassroomGratingLabels({ ...rational, gratingPitchMicron: 11 })).toBe(false);
    expect(usesClassroomGratingLabels({ ...rational, wavelengthNm: 500 })).toBe(false);
    expect(usesClassroomGratingLabels({ ...rational, slitWidthMicron: 12 })).toBe(false);
  });
  it('accepts the actual single-slit comparison regardless of its dormant pitch, preserving other geometries', () => {
    const single = { ...p('grating-missing-order-3'), slitCountN: 1 };
    for (const d of [4, 10, 12])
      expect(usesClassroomGratingLabels({ ...single, gratingPitchMicron: d })).toBe(true);
    for (const mode of ['thin-film-wedge', 'newtons-rings'] as const)
      expect(usesClassroomGratingLabels({ ...single, mode })).toBe(false);
    expect(usesClassroomGratingLabels({ ...single, wavelengthNm: 589 })).toBe(true);
    expect(usesClassroomGratingLabels({ ...single, wavelengthNm: 590 })).toBe(false);
    expect(usesClassroomGratingLabels({ ...single, slitCountN: 2 })).toBe(false);
  });
  it('accepts exact stock 2.5 ratio but not a nearby different geometry or wavelength',()=>{
    const q=p('grating-rational-missing');
    expect(usesClassroomGratingLabels(q)).toBe(true);
    expect(usesClassroomGratingLabels({...q,wavelengthNm:505})).toBe(false);
    expect(usesClassroomGratingLabels({...q,slitWidthMicron:2.1})).toBe(false);
  });
  it('keeps compact typography and scales the measured wide Canvas but not DPR', () => {
    expect(gratingTeachingLabelFont(690, 514)).toBe(12);
    expect(gratingTeachingLabelFont(976, 528)).toBe(12);
    expect(gratingTeachingLabelFont(2979, 2059)).toBeGreaterThanOrEqual(20);
  });
  it('places the compact heading in the live aperture slot and preserves a clear wide anchor', () => {
    const y = gratingApertureHeadingY(65.11352, 102.86, 147.4, 15);
    expect(y - 7.5).toBeGreaterThan(102.86 + 7.5);
    expect(y + 7.5).toBeLessThan(147.4);
    expect(gratingApertureHeadingY(260.83, 412.05, 600, 23)).toBe(260.83);
    expect(GRATING_APERTURE_HEADING).toMatch(/比例示意/);
  });
  it('keeps the angular disclaimer above lit pixels and its axis title off the physical rail', () => {
    const top = 99.716;
    expect(gratingPatternHeadingY(top, 15) + 7.5).toBeCloseTo(top - 4);
    expect(GRATING_SCREEN_HEADING).toMatch(/sin θ.*非屏上距离/);
    const y = gratingAxisTitleY(365, 349.27328, 391.21568, 15);
    expect(y - 7.5).toBeGreaterThan(349.27328 + 7.5);
    expect(y + 7.5).toBeLessThan(391.21568 - 9);
  });
});
