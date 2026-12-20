import { describe, expect, it } from 'vitest';
import { validateCustomSimUrl } from './customSimStore.js';

describe('customSimStore URL validation', () => {
  it('accepts valid HTTPS links and normalizes GeoGebra material links', () => {
    const ok = validateCustomSimUrl('https://phet.colorado.edu/sims/html/hookes-law/latest/hookes-law_zh_CN.html');
    expect(ok.ok).toBe(true);

    const ggb = validateCustomSimUrl('https://www.geogebra.org/m/abc12345');
    expect(ggb.ok).toBe(true);
    if (ggb.ok) {
      expect(ggb.url).toContain('/material/iframe/id/abc12345');
    }
  });

  it('rejects non-HTTPS and Java Applet links', () => {
    expect(validateCustomSimUrl('http://example.com/sim.html').ok).toBe(false);
    expect(validateCustomSimUrl('https://example.com/legacy.jar').ok).toBe(false);
    expect(validateCustomSimUrl('not-a-url').ok).toBe(false);
    expect(validateCustomSimUrl('   ').ok).toBe(false);
  });
});
