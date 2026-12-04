import { describe, expect, it } from 'vitest';
import {
  GRATING_APERTURE_HEADING, GRATING_SCREEN_HEADING, gratingApertureHeadingY,
  gratingAxisTitleY, gratingPatternHeadingY, gratingTeachingLabelFont, isMissingThirdTeachingGeometry,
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
      'grating-rational-missing', 'grating-single-slit', 'grating-overlap-invalid']) {
      expect(isMissingThirdTeachingGeometry(p(id))).toBe(false);
    }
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
