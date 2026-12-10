import { resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { emEddyVortexFieldPlugin, eddyDisplayBob, eddyPivot } from './plugin.js';
import { createInitialState, stepEddyVortex, type EddyVortexParams } from './engine.js';

function params(overrides: Partial<EddyVortexParams> = {}): EddyVortexParams {
  return resolvePluginParams(emEddyVortexFieldPlugin.paramSchema, overrides) as EddyVortexParams;
}

describe('E06 direct classroom apparatus controls', () => {
  it('binds magnetic-radius and initial-particle-radius handles to real painted geometry with finite bounds', () => {
    const p = params({ mode: 'betatron-vortex', cylinderRadiusR: 1.2, particleInitRadius: 0.9 });
    const s = createInitialState(p);
    const handles = emEddyVortexFieldPlugin.getControlHandles!(s, p);
    const cylinder = handles.find(h => h.id === 'cyl-radius')!;
    const particle = handles.find(h => h.id === 'particle-initial-radius')!;

    expect(cylinder.position).toEqual({ x: 0, y: 1.2 });
    expect(cylinder.requiredLayer).toBe('vortexRings');
    expect(cylinder.onDrag({ x: 0, y: 1.26 }).cylinderRadiusR).toBe(1.3);
    expect(cylinder.onDrag({ x: 0, y: 99 }).cylinderRadiusR).toBe(1.8);
    expect(cylinder.onDrag({ x: Number.NaN, y: 0 })).toEqual({});

    expect(particle.position).toEqual({ x: 0.9, y: 0 });
    expect(particle.requiredLayer).toBe('particle');
    expect(particle.onDrag({ x: 1.26, y: 0 }).particleInitRadius).toBe(1.25);
    expect(particle.onDrag({ x: 1.29, y: 0 }).particleInitRadius).toBe(1.30);
    expect(particle.onDrag({ x: 0, y: 0 }).particleInitRadius).toBe(0.3);
    expect(particle.onDrag({ x: 0, y: Number.POSITIVE_INFINITY })).toEqual({});

    const advanced = stepEddyVortex(s, p, 0.01).nextState;
    expect(emEddyVortexFieldPlugin.getControlHandles!(advanced, p)).toEqual([]);
  });

  it('exposes field inputs only where the field/glyph is actually painted', () => {
    const p = params({ mode: 'betatron-vortex', cylinderRadiusR: 1.2, particleInitRadius: 0.9, bField0: 1, bDotRate: 1.5 });
    const group = emEddyVortexFieldPlugin.getDirectScalarGroups!(p).find(g => g.id === 'vortex-field-inputs')!;
    expect(group.keys).toEqual(['bField0', 'bDotRate']);
    expect(group.position).toEqual({ x: 0, y: 0.42 * p.cylinderRadiusR });
    expect(group.requiredLayer).toBe('vortexRings');

    const rampOnly = params({ mode: 'betatron-vortex', bField0: 0, bDotRate: 1 });
    const ringGroup = emEddyVortexFieldPlugin.getDirectScalarGroups!(rampOnly).find(g => g.id === 'vortex-field-inputs')!;
    expect(ringGroup.position.x).toBeCloseTo(0.48 * p.cylinderRadiusR * Math.cos(Math.PI / 5), 12);
    expect(ringGroup.position.y).toBeCloseTo(0.48 * p.cylinderRadiusR * Math.sin(Math.PI / 5), 12);

    const noVisibleField = params({ mode: 'betatron-vortex', bField0: 0, bDotRate: 0 });
    expect(emEddyVortexFieldPlugin.getDirectScalarGroups!(noVisibleField)).toEqual([]);

    const followed = params({ mode: 'betatron-vortex', cylinderRadiusR: 0.4, particleInitRadius: 1.8, bField0: 1, bDotRate: 1 });
    expect(emEddyVortexFieldPlugin.getDirectScalarGroups!(followed)).toEqual([]);
  });

  it('maps damping pendulum length and release-angle handles independently, only before time advances', () => {
    const p = params({ mode: 'eddy-damping-compare', pendulumLengthL: 1.0, initialAngleDeg: 25 });
    const s = createInitialState(p);
    const handles = emEddyVortexFieldPlugin.getControlHandles!(s, p);
    const length = handles.find(h => h.id === 'pendulum-length')!;
    const angle = handles.find(h => h.id === 'pendulum-angle')!;
    const pivot = eddyPivot(-1, p.pendulumLengthL);
    const endpoint = eddyDisplayBob(-1, p.initialAngleDeg * Math.PI / 180, p.pendulumLengthL);
    const midpoint = { x: (pivot.x + endpoint.x) / 2, y: (pivot.y + endpoint.y) / 2 };
    expect(length.position).toEqual(midpoint);
    expect(angle.position).toEqual(endpoint);
    expect(length.requiredLayer).toBe('particle');
    expect(angle.requiredLayer).toBe('particle');

    // The comparison layout is linear in L: drag maps by projection onto the actual midpoint ray.
    const targetLength = 1.4, scale = targetLength / p.pendulumLengthL;
    expect(length.onDrag({ x: midpoint.x * scale, y: midpoint.y * scale }).pendulumLengthL).toBe(targetLength);
    const rayScale = 5 / p.pendulumLengthL;
    expect(length.onDrag({ x: midpoint.x * rayScale, y: midpoint.y * rayScale }).pendulumLengthL).toBe(1.6);
    expect(length.onDrag({ x: -midpoint.x, y: -midpoint.y }).pendulumLengthL).toBe(0.5);
    const targetAngle = eddyDisplayBob(-1, -20 * Math.PI / 180, p.pendulumLengthL);
    expect(angle.onDrag(targetAngle).initialAngleDeg).toBe(-20);
    const clampAngle = eddyDisplayBob(-1, 90 * Math.PI / 180, p.pendulumLengthL);
    expect(angle.onDrag(clampAngle).initialAngleDeg).toBe(60);
    expect(length.onDrag({ x: Number.NaN, y: 0 })).toEqual({});
    expect(angle.onDrag({ x: 0, y: Number.POSITIVE_INFINITY })).toEqual({});

    const advanced = stepEddyVortex(s, p, 0.01).nextState;
    expect(emEddyVortexFieldPlugin.getControlHandles!(advanced, p)).toEqual([]);
  });

  it('attaches equivalent damping-rate scalar groups to the actual plate bodies', () => {
    const p = params({ mode: 'eddy-damping-compare', pendulumLengthL: 1.1, initialAngleDeg: 30 });
    const groups = emEddyVortexFieldPlugin.getDirectScalarGroups!(p);
    expect(groups.map(g => g.id)).toEqual(['solid-board-damping', 'slotted-board-damping']);
    expect(groups[0]!.keys).toEqual(['solidDampingGamma']);
    expect(groups[1]!.keys).toEqual(['slottedDampingGamma']);
    expect(groups.every(g => g.requiredLayer === 'particle')).toBe(true);
    expect(groups.every(g => Number.isFinite(g.position.x) && Number.isFinite(g.position.y))).toBe(true);

    const nonFinite = { ...p, solidDampingGamma: Number.NaN };
    expect(emEddyVortexFieldPlugin.getDirectScalarGroups!(nonFinite).map(g => g.id))
      .toEqual(['slotted-board-damping']);
  });
});
