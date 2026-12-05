import { describe, expect, it } from 'vitest';
import { avoidNativeFbdLabels } from './autoFbdLabelAvoidance.js';

const bounds = { left: 8, top: 8, right: 1250, bottom: 680 };
const speed = { left: 634, top: 312, right: 725, bottom: 341 };

describe('opt-in Auto-FBD backing plate avoidance', () => {
  it('moves only the overlapping label baseline above the measured velocity text', () => {
    expect(avoidNativeFbdLabels(638, 328, 91, bounds, [speed])).toEqual({ x: 638, y: 304 });
  });
  it('does not change a legacy anchor that is clear', () => {
    expect(avoidNativeFbdLabels(638, 290, 91, bounds, [speed])).toEqual({ x: 638, y: 290 });
  });
  it('uses a horizontal escape when both vertical choices leave the lane', () => {
    expect(avoidNativeFbdLabels(648, 328, 90, { ...bounds, top: 312, bottom: 340 }, [speed]))
      .toEqual({ x: 732, y: 328 });
  });
  it('does not hide the label when there is no legal space', () => {
    expect(avoidNativeFbdLabels(638, 328, 91, { left: 633, right: 725, top: 312, bottom: 341 }, [speed]))
      .toEqual({ x: 638, y: 328 });
  });
});
