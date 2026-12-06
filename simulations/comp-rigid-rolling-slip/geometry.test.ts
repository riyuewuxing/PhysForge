import { resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { compRigidRollingSlipPlugin } from './plugin.js';
import { rigidRollingPresets } from './presets.js';
import { createInitialState, stepRigidRollingSlip } from './engine.js';
import { rollingItems, rollingScene, rollingWorldBounds } from './geometry.js';

const race = rigidRollingPresets.find(p => p.id === 'four-rigid-bodies-incline-race')!;
const coeffs = { 'solid-sphere': 0.4, 'solid-cylinder': 0.5, 'hollow-sphere': 2 / 3, 'thin-ring': 1 } as const;

describe('C01 race presentation geometry', () => {
  it('keeps one equal schematic body scale while making the four bodies legible', () => {
    const p = resolvePluginParams(compRigidRollingSlipPlugin.paramSchema, race.params);
    const initial = createInitialState(p);
    const state = stepRigidRollingSlip(initial, p, 1.25).nextState;
    const before = JSON.stringify(state);
    const scene = rollingScene(state, p);

    expect(scene.bodies).toHaveLength(4);
    const expectedRadius = Math.min(0.30, Math.max(0.25, p.radiusM * 1.67));
    for (const body of scene.bodies) {
      expect(body.radius).toBeCloseTo(expectedRadius, 12);
      expect(body.shape).toBeDefined();
      expect(body.velocity).toBeGreaterThanOrEqual(0);
      expect(body.distance).toBeGreaterThanOrEqual(0);
      expect(body.angle).toBeCloseTo(-body.distance / p.radiusM, 12);
      const radial = Math.hypot(body.center.x - body.contact.x, body.center.y - body.contact.y);
      expect(radial).toBeCloseTo(body.radius, 12);
      const bounds = rollingWorldBounds(p);
      for (const point of [body.center, body.contact, body.trackStart, body.trackEnd]) {
        expect(point.x).toBeGreaterThan(bounds.minX);
        expect(point.x).toBeLessThan(bounds.maxX);
        expect(point.y).toBeGreaterThan(bounds.minY);
        expect(point.y).toBeLessThan(bounds.maxY);
      }
    }
    expect(JSON.stringify(state)).toBe(before);

    const labels = rollingItems(state, p).flatMap(({ primitive }) =>
      primitive.kind === 'text' ? [primitive.text] : []
    );
    expect(labels).toContain('实心球');
    expect(labels).toContain('c=0.4 · 选中');
    expect(labels.some(text => text.startsWith('s=') && text.includes('v='))).toBe(true);
    expect(labels.some(text => text.startsWith('a=') && text.includes('μₛ≥'))).toBe(true);
    expect(labels.some(text => text.includes('图标半径示意'))).toBe(true);
  });

  it('preserves equal rail lengths, common angle, and symmetric lane columns', () => {
    const p = resolvePluginParams(compRigidRollingSlipPlugin.paramSchema, race.params);
    const state = createInitialState(p);
    const scene = rollingScene(state, p);
    const lengths = scene.bodies.map(body =>
      Math.hypot(body.trackEnd.x - body.trackStart.x, body.trackEnd.y - body.trackStart.y)
    );
    for (const length of lengths) expect(length).toBeCloseTo(1.56, 12);
    const angles = scene.bodies.map(body => Math.atan2(
      body.trackEnd.y - body.trackStart.y, body.trackEnd.x - body.trackStart.x
    ));
    for (const angle of angles) expect(angle).toBeCloseTo(angles[0]!, 12);
    const columns = scene.bodies.map(body => (body.trackStart.x + body.trackEnd.x) / 2).sort((a, b) => a - b);
    for (const column of columns.slice(0, 2)) expect(column).toBeCloseTo(-1.35, 12);
    for (const column of columns.slice(2)) expect(column).toBeCloseTo(1.35, 12);
    expect(new Set(scene.bodies.map(body => body.radius)).size).toBe(1);
    for (const body of scene.bodies) expect(body.radius / p.radiusM).toBeGreaterThan(1);
  });


  it('separates each lane’s name, inertia, motion, and friction glyph rows on phone canvas', () => {
    const p = resolvePluginParams(compRigidRollingSlipPlugin.paramSchema, race.params);
    const state = createInitialState(p);
    const textRows = rollingItems(state, p).flatMap(({ primitive }) =>
      primitive.kind === 'text' ? [primitive] : []
    );
    const names = new Set(['实心球', '实心圆柱', '空心薄球壳', '薄圆环']);
    const ys = (pick: (text: string) => boolean) =>
      textRows.filter(row => pick(row.text)).map(row => row.y).sort((a, b) => b - a);
    const nameYs = ys(text => names.has(text));
    const inertiaYs = ys(text => text.startsWith('c='));
    const motionYs = ys(text => text.startsWith('s='));
    const frictionYs = ys(text => text.startsWith('a='));
    expect(nameYs).toHaveLength(4);
    expect(inertiaYs).toHaveLength(4);
    expect(motionYs).toHaveLength(4);
    expect(frictionYs).toHaveLength(4);
    for (let i = 0; i < 4; i++) {
      expect(nameYs[i]! - inertiaYs[i]!).toBeGreaterThan(0.3);
      expect(motionYs[i]! - frictionYs[i]!).toBeGreaterThan(0.3);
    }
  });

  it('retains the independent rigid-body race oracle and signed contact kinematics at real samples', () => {
    const p = resolvePluginParams(compRigidRollingSlipPlugin.paramSchema, race.params);
    let state = createInitialState(p);
    for (const dt of [0.5, 0.75, 1.0]) state = stepRigidRollingSlip(state, p, dt).nextState;
    const scene = rollingScene(state, p);
    const g = 9.8, sin = Math.sin(p.inclineDeg * Math.PI / 180);
    expect(scene.bodies).toHaveLength(4);
    for (const body of scene.bodies) {
      const c = coeffs[body.shape];
      const acceleration = g * sin / (1 + c);
      expect(body.distance).toBeCloseTo(0.5 * acceleration * state.t ** 2, 10);
      expect(body.velocity).toBeCloseTo(acceleration * state.t, 10);
      expect(body.angle).toBeCloseTo(-body.distance / p.radiusM, 10);
    }
    expect(state.mode).toBe('pure-rolling');
    expect(state.v).toBeCloseTo(state.omega * p.radiusM, 10);
  });

  it('opens the model-owned race composition slightly while leaving the horizontal rolling frame unchanged', () => {
    const p = resolvePluginParams(compRigidRollingSlipPlugin.paramSchema, race.params);
    const oldRaceScale = (width: number, height: number) => {
      const base = Math.max(1, Math.min(width, height) * 0.24);
      const usable = width - (width >= 900 ? 300 : 0);
      return Math.max(0.1, Math.min(1.18, (usable - 28) / (4.8 * base), (height - 94) / (4.98 * base)));
    };
    for (const [width, height] of [[390, 844], [1280, 720], [3840, 2160]] as const) {
      const view = { width, height, dpr: 1, scale: 1, offsetX: 0, offsetY: 0 };
      const scale = compRigidRollingSlipPlugin.defaultView?.scale;
      if (typeof scale !== 'function') throw Error('race camera must be a parameter-aware function');
      const current = scale(p, view);
      expect(current).toBeGreaterThan(oldRaceScale(width, height));
      expect(current).toBeLessThanOrEqual(1.18);
      expect(current).toBeGreaterThan(0);
    }
    const horizontal = resolvePluginParams(compRigidRollingSlipPlugin.paramSchema, rigidRollingPresets[0]!.params);
    const view = { width: 1280, height: 720, dpr: 1, scale: 1, offsetX: 0, offsetY: 0 };
    const scale = compRigidRollingSlipPlugin.defaultView?.scale;
    if (typeof scale !== 'function') throw Error('horizontal camera must retain its parameter-aware function');
    const horizontalScale = scale(horizontal, view);
    const base = Math.max(1, Math.min(view.width, view.height) * 0.24);
    const usable = view.width - 300;
    expect(horizontalScale).toBeCloseTo(Math.max(0.1, Math.min(1.18,
      (usable - 28) / (4.8 * base), (view.height - 94) / (3.8 * base))), 12);
  });
});
