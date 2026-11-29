import { describe, expect, it } from 'vitest';
import { backgroundSymbolVisible, electricMarkBounds, magneticMarkBounds } from './backgroundSymbolOcclusion.js';

describe('B1 background-only occlusion', () => {
  const panel = {left: 100, right: 200, top: 100, bottom: 300};
  it('preserves the legacy behavior without host rectangles', () => {
    expect(backgroundSymbolVisible(magneticMarkBounds(150,150))).toBe(true);
    expect(backgroundSymbolVisible(electricMarkBounds(150,190,120),[])).toBe(true);
  });
  it('omits the whole magnetic mark even when its center is outside the panel', () => {
    expect(backgroundSymbolVisible(magneticMarkBounds(93,150),[panel])).toBe(false);
    expect(backgroundSymbolVisible(magneticMarkBounds(91,150),[panel])).toBe(true);
  });
  it('covers the entire E arrow and label for both field directions', () => {
    expect(backgroundSymbolVisible(electricMarkBounds(90,180,120),[panel])).toBe(false);
    expect(backgroundSymbolVisible(electricMarkBounds(90,120,180),[panel])).toBe(false);
    expect(backgroundSymbolVisible(electricMarkBounds(150,60,95),[panel])).toBe(true);
    expect(backgroundSymbolVisible(electricMarkBounds(150,60,98),[panel])).toBe(false);
    expect(backgroundSymbolVisible(electricMarkBounds(150,335,315),[panel])).toBe(false);
  });
  it('tests each actual control rectangle rather than their enclosing union', () => {
    const dock = {left:0,right:80,top:350,bottom:400};
    expect(backgroundSymbolVisible(magneticMarkBounds(75,250),[panel,dock])).toBe(true);
    expect(backgroundSymbolVisible(magneticMarkBounds(75,345),[panel,dock])).toBe(false);
  });
});
