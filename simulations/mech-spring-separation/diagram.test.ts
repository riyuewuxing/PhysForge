import { describe, expect, it } from 'vitest';
import { BLOCK_HEIGHT, BLOCK_WIDTH, springCoordinates, springForceVectors } from './diagram.js';
import { createInitialState, type SpringSepParams } from './engine.js';

describe('M08 force-vector drawing geometry', () => {
  it('keeps force vectors at their application points and parks labels outside the blocks', () => {
    const params: SpringSepParams = {
      mass1: 1,
      mass2: 2,
      springK: 30,
      inclineDeg: 30,
      initialComp: 1.2,
      externalForce: 12
    };
    const state = createInitialState(params);
    const vectors = springForceVectors(state, params);
    const byId = new Map(vectors.map((vector) => [vector.id, vector]));
    const { point, t, n } = springCoordinates(params);
    const center1 = point(state.s1, BLOCK_HEIGHT / 2);
    const center2 = point(state.s2 + BLOCK_WIDTH, BLOCK_HEIGHT / 2);
    const interfacePoint = point((state.s1 + state.s2 + BLOCK_WIDTH) / 2, BLOCK_HEIGHT / 2);
    const expectPoint = (actual: { x: number; y: number } | undefined, expected: { x: number; y: number }) => {
      expect(actual?.x).toBeCloseTo(expected.x, 12);
      expect(actual?.y).toBeCloseTo(expected.y, 12);
    };

    expectPoint(byId.get('gravity-1')?.origin, center1);
    expectPoint(byId.get('normal-1')?.origin, point(state.s1, 0));
    expectPoint(byId.get('spring-1')?.origin, point(state.s1 - BLOCK_WIDTH / 2, BLOCK_HEIGHT / 2));
    expectPoint(byId.get('contact-21')?.origin, interfacePoint);
    expectPoint(byId.get('contact-12')?.origin, interfacePoint);
    expectPoint(byId.get('normal-2')?.origin, point(state.s2 + BLOCK_WIDTH, 0));
    expectPoint(byId.get('external-2')?.origin, point(state.s2 + BLOCK_WIDTH + BLOCK_WIDTH / 2, BLOCK_HEIGHT / 2));
    expectPoint(byId.get('gravity-2')?.origin, center2);
    expect(byId.get('contact-21')?.force.x).toBeCloseTo(-byId.get('contact-12')!.force.x, 12);
    expect(byId.get('contact-21')?.force.y).toBeCloseTo(-byId.get('contact-12')!.force.y, 12);

    for (const vector of vectors) {
      expect(vector.labelPosition).toBeDefined();
      const center = vector.id === 'gravity-1' || vector.id === 'normal-1' ||
        vector.id === 'spring-1' || vector.id === 'contact-21' ? center1 : center2;
      const deltaX = vector.labelPosition!.x - center.x;
      const deltaY = vector.labelPosition!.y - center.y;
      const along = deltaX * t.x + deltaY * t.y;
      const normal = deltaX * n.x + deltaY * n.y;
      expect(Math.hypot(along, normal)).toBeGreaterThan(0.36);
    }
  });
});
