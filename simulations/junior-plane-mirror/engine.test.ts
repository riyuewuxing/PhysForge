import { describe, expect, it } from 'vitest';
import { planeMirrorEngine, type PlaneMirrorParams } from './engine.js';

describe('junior-plane-mirror engine (J09)', () => {
  const vertical030: PlaneMirrorParams = {
    objectX: -0.3,
    objectY: 0,
    mirrorAngleDeg: 0,
    mirrorHalfLength: 0.4,
    eyeX: -0.45,
    eyeY: 0.3,
  };

  it('produces symmetric virtual image at 0.30 m behind mirror (0.60 m separation)', () => {
    const s = planeMirrorEngine.createInitialState(vertical030);
    expect(s.objectDistM).toBeCloseTo(0.3, 10);
    expect(s.imageDistM).toBeCloseTo(0.3, 10);
    expect(s.objectImageDistM).toBeCloseTo(0.6, 10);
    expect(s.imageX).toBeCloseTo(0.3, 10);
    expect(s.imageY).toBeCloseTo(0, 10);
    expect(s.imageVisibleFromEye).toBe(true);
    expect(s.incidenceDeg).toBeCloseTo(s.reflectionDeg, 6);
  });

  it('preserves mirror symmetry and perpendicularity after rotating mirror', () => {
    const rotated = planeMirrorEngine.createInitialState({
      ...vertical030,
      mirrorAngleDeg: 35,
      objectX: -0.32,
      objectY: 0.14,
    });
    expect(rotated.objectDistM).toBeCloseTo(rotated.imageDistM, 10);
    expect(rotated.objectImageDistM).toBeCloseTo(rotated.objectDistM * 2, 10);
    expect(rotated.perpResidualM).toBeLessThan(1e-10);
  });

  it('distinguishes existing virtual image from finite-mirror visible range', () => {
    const outside = planeMirrorEngine.createInitialState({
      ...vertical030,
      mirrorHalfLength: 0.12,
      eyeX: -0.4,
      eyeY: 0.55,
    });
    expect(outside.imageDistM).toBeCloseTo(0.3, 10);
    expect(outside.imageVisibleFromEye).toBe(false);
  });

  it('handles object on mirror and opposite-side eye without NaN', () => {
    const onMirror = planeMirrorEngine.createInitialState({ ...vertical030, objectX: 0, objectY: 0 });
    expect(Number.isFinite(onMirror.imageDistM)).toBe(true);
    expect(onMirror.objectImageDistM).toBe(0);
    const backSide = planeMirrorEngine.createInitialState({ ...vertical030, eyeX: 0.35 });
    expect(backSide.imageVisibleFromEye).toBe(false);
  });
});
