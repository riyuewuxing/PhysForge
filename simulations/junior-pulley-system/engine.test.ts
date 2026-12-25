import { describe, expect, it } from 'vitest';
import { pulleySystemEngine } from './engine.js';
import { juniorPulleySystemPlugin } from './plugin.js';

describe('junior-pulley-system engine (J02)', () => {
  it('computes 50 N pull and 0.40 m rope distance for ideal 2-strand 100 N lift by 0.20 m', () => {
    const s = pulleySystemEngine.createInitialState({ supportingStrands: 2, loadWeightN: 100, movablePulleyWeightN: 0, liftHeightM: 0.2 });
    expect(s.pullForceN).toBeCloseTo(50, 10);
    expect(s.ropePullDistanceM).toBeCloseTo(0.4, 10);
    expect(s.efficiency).toBeCloseTo(1, 10);
  });

  it('accounts for movable pulley weight and efficiency loss', () => {
    const s = pulleySystemEngine.createInitialState({ supportingStrands: 2, loadWeightN: 100, movablePulleyWeightN: 20, liftHeightM: 0.2 });
    expect(s.pullForceN).toBeCloseTo(60, 10);
    expect(s.ropePullDistanceM).toBeCloseTo(0.4, 10);
    expect(s.efficiency).toBeCloseTo(100 / 120, 10);
  });

  it('ignores movable pulley weight for single fixed pulley (n=1)', () => {
    const s = pulleySystemEngine.createInitialState({ supportingStrands: 1, loadWeightN: 100, movablePulleyWeightN: 20, liftHeightM: 0.3 });
    expect(s.pullForceN).toBeCloseTo(100, 10);
    expect(s.ropePullDistanceM).toBeCloseTo(0.3, 10);
  });

  it('matches free-end rope handle displacement ratio s = n * h across strands', () => {
    for (const n of [1, 2, 3, 4]) {
      const p0 = { supportingStrands: n, loadWeightN: 100, movablePulleyWeightN: 0, liftHeightM: 0 };
      const p1 = { ...p0, liftHeightM: 0.2 };
      const h0 = juniorPulleySystemPlugin.getControlHandles!(pulleySystemEngine.createInitialState(p0), p0)[0]!;
      const h1 = juniorPulleySystemPlugin.getControlHandles!(pulleySystemEngine.createInitialState(p1), p1)[0]!;
      const drop = h0.position.y - h1.position.y;
      const hSingle = juniorPulleySystemPlugin.getControlHandles!(pulleySystemEngine.createInitialState({ ...p0, supportingStrands: 1 }), { ...p0, supportingStrands: 1 })[0]!;
      const hSingle1 = juniorPulleySystemPlugin.getControlHandles!(pulleySystemEngine.createInitialState({ ...p1, supportingStrands: 1 }), { ...p1, supportingStrands: 1 })[0]!;
      const drop1 = hSingle.position.y - hSingle1.position.y;
      expect(drop / drop1).toBeCloseTo(n, 10);
      expect(h1.onDrag!(h1.position).liftHeightM).toBeCloseTo(0.2, 10);
    }
  });
});
