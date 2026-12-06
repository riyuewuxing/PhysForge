import { describe, expect, it } from 'vitest';
import { wideFlatContactCaptionFont } from './flatContactCaptions.js';

describe('flat-contact direct fullscreen caption size uses CSS viewport', () => {
  it('preserves the verified compact layouts, independently of output DPR', () => {
    expect(wideFlatContactCaptionFont(1024,576)).toBeUndefined();
    expect(wideFlatContactCaptionFont(1280,720)).toBeUndefined();
    expect(wideFlatContactCaptionFont(1440,900)).toBeUndefined();
  });
  it('uses bounded typography for classroom stages', () => {
    expect(wideFlatContactCaptionFont(1920,1080)).toBe(16);
    expect(wideFlatContactCaptionFont(2560,1440)).toBe(19);
    expect(wideFlatContactCaptionFont(3840,2160)).toBe(24);
    expect(wideFlatContactCaptionFont(5120,2880)).toBe(24);
  });
  it('does not apply the wide font to portraits or ultrawide short windows', () => {
    expect(wideFlatContactCaptionFont(1920,2160)).toBeUndefined();
    expect(wideFlatContactCaptionFont(3440,900)).toBeUndefined();
  });
});
