import { describe, expect, it } from 'vitest';
import { createWorldMapper, resolvePluginParams, type Viewport } from '@physforge/sim-sdk';
import { builderCustomOdeLabPlugin, b5BoundsFit, b5ChartOrdinateScale, b5ChartPoint, fitB5Viewport } from './plugin.js';
import { createInitialState, stepCustomOde, type CustomOdeParams } from './engine.js';
import { customOdePresets } from './presets.js';

const viewportCases: readonly Viewport[] = [
  { width: 1024, height: 571, dpr: 1, scale: 1, offsetX: 0, offsetY: 0 },
  { width: 1280, height: 720, dpr: 1, scale: 1, offsetX: 0, offsetY: 0 },
  { width: 390, height: 844, dpr: 2, scale: 1, offsetX: 0, offsetY: 0 }
];

describe('Q04 B5 initial-state and phase-chart visual contract', () => {
  const allowed = ['harmonic-undamped', 'nonlinear-duffing-expr', 'kepler-elliptical-orbit', 'lagrangian-driven-pendulum'];

  it('fits the true initial and early trajectory bounds on compact, landscape and portrait viewports', () => {
    expect(customOdePresets.map(p => p.id)).toEqual(allowed);
    for (const preset of customOdePresets) {
      const params = resolvePluginParams<CustomOdeParams>(builderCustomOdeLabPlugin.paramSchema, preset.params);
      let state = createInitialState(params);
      for (let i = 0; i < 24; i++) state = stepCustomOde(state, params, 1 / 120).nextState;
      for (const viewport of viewportCases) {
        const safe = { left: 18, right: viewport.width - 18, top: 18, bottom: viewport.height - 18 };
        const fitted = fitB5Viewport(params, state, viewport, safe);
        expect(fitted, preset.id + ' should have a valid fit for ' + viewport.width + 'x' + viewport.height).not.toBeNull();
        const mapper = createWorldMapper(fitted!);
        expect(b5BoundsFit(params, state, fitted!, safe), preset.id + ' physical phase bounds should remain in frame').toBe(true);
        const center = mapper.toScreen(state.x, params.template === 'kepler-2d' ? state.y : state.vx);
        expect(Number.isFinite(center.x) && Number.isFinite(center.y), preset.id + ' actual state point should map to finite screen coordinates').toBe(true);
      }
    }
  });

  it('keeps phase-plot velocity axes dimensionally distinct and Kepler space isotropic', () => {
    for (const preset of customOdePresets) {
      const params = resolvePluginParams<CustomOdeParams>(builderCustomOdeLabPlugin.paramSchema, preset.params);
      const state = createInitialState(params);
      const rawY = params.template === 'kepler-2d' ? state.y : state.vx;
      const point = b5ChartPoint(params, state.x, rawY);
      if (params.template === 'kepler-2d') {
        expect(point).toEqual({ x: state.x, y: state.y });
      } else {
        expect(point.x).toBe(state.x);
        expect(point.y * b5ChartOrdinateScale(params)).toBeCloseTo(state.vx, 12);
      }
      const diagram = builderCustomOdeLabPlugin.exportDiagramIR!(state, params);
      const labels = diagram.primitives.filter(p => p.kind === 'mathLabel').map(p => p.text);
      expect(labels).toContain(params.template === 'kepler-2d' ? 'x (m)' : params.template === 'lagrangian-pendulum' ? 'θ (rad)' : 'x (m)');
      expect(labels).toContain(params.template === 'kepler-2d' ? 'y (m)' : params.template === 'lagrangian-pendulum' ? 'ω (rad/s)' : 'v (m/s)');
      expect(diagram.primitives.some(p => p.kind === 'circle' && p.cx === point.x && p.cy === point.y)).toBe(true);
    }
  });
});
