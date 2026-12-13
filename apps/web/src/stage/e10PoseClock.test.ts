import { expect, describe, it } from 'vitest';
import { E10PoseClock } from './e10PoseClock.js';

describe('magnetic presentation clock, not the solver', () => {
  for (const frequency of [15, 30, 50, 59.94, 60, 90, 120, 144, 165, 240]) {
    it('caps ' + frequency + ' Hz without drifting or treating a rounded pulse as a duplicate', () => {
      const c = new E10PoseClock();
      let accepted = 0;
      const samples = Math.round(12 * frequency);
      for (let i = 0; i < samples; i++) {
        const t = Math.round((500 + 1000 * i / frequency) * 10) / 10;
        const ok = c.accept(t);
        if (ok) accepted++;
        if (frequency <= 60) expect(ok).toBe(true);
        expect(c.accept(t)).toBe(false);
        expect(accepted).toBeLessThanOrEqual(1 + Math.floor((t - 500 + .5) * .06));
      }
      expect(accepted).toBe(Math.min(samples, 720));
    });
  }
  it('does not pay back idle time with repeat paints', () => {
    const c = new E10PoseClock();
    expect([0,16.6,33.3,50,10000,10001,10008.3,10016.6,10033.3].map(t=>c.accept(t)))
      .toEqual([true,true,true,true,true,false,false,true,true]);
  });
  it('rejects invalid and out-of-order stamps', () => {
    const c = new E10PoseClock();
    expect([2,1,NaN,Infinity,18.6].map(t=>c.accept(t))).toEqual([true,false,false,false,true]);
  });
});
