import { describe, expect, it } from 'vitest';
import { turntableHandleScale, turntableLengthCaption } from './turntableHandleLayout.js';
describe('M07 classroom drag marks', () => {
  it('preserves the compact scale and is orientation bounded, not DPR scaled', () => {
    expect(turntableHandleScale(1024,576)).toBe(1);
    expect(turntableHandleScale(1280,720)).toBe(1);
    expect(turntableHandleScale(720,1280)).toBe(1);
    expect(turntableHandleScale(3840,720)).toBe(1);
    expect(turntableHandleScale(Infinity,2160)).toBe(1);
  });
  it('scales marker and hit unit at teaching sizes while capping large displays', () => {
    expect(turntableHandleScale(1920,1080)).toBe(1.5);
    expect(turntableHandleScale(2560,1440)).toBe(2);
    expect(turntableHandleScale(3840,2160)).toBe(2);
    expect(turntableHandleScale(7680,4320)).toBe(2);
    expect(14*turntableHandleScale(3840,2160)).toBeGreaterThan(20);
  });
  it('retains the prior compact length label and keeps large marks clear of the edge', () => {
    expect(turntableLengthCaption(500,300,1280,720,52,100,1)).toEqual({x:520,y:304});
    expect(turntableLengthCaption(500,300,3840,2160,78,100,2)).toEqual({x:540,y:308});
    expect(turntableLengthCaption(3834,2154,3840,2160,80,160,2)).toEqual({x:3748,y:2148});
  });
});
