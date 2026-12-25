import { describe, expect, it, vi } from 'vitest';
import {
  computeChangedParamKeys,
  dispatchParamEdit,
  isEditableParamSource,
  type ParamRecord,
  type SimulationPlugin,
} from './index.js';

interface SampleParams extends ParamRecord {
  u: number;
  r: number;
  init: 'blank' | 'seeded';
}

interface SampleState {
  t: number;
  samples: number[];
}

function makePlugin(applyParamEdit?: SimulationPlugin<SampleParams, SampleState>['applyParamEdit']): SimulationPlugin<SampleParams, SampleState> {
  return {
    meta: {
      id: 'test-measurement',
      title: 'Test Measurement',
      textbookRef: 'test',
      curriculumTags: ['科学探究'],
      difficulty: '基础新授',
      version: '1.0.0',
    },
    paramSchema: [
      { key: 'u', kind: 'number', label: 'U', min: 0, max: 12, step: 0.5, defaultValue: 3 },
      { key: 'r', kind: 'number', label: 'R', min: 1, max: 50, step: 1, defaultValue: 10 },
      {
        key: 'init',
        kind: 'select',
        label: 'Init',
        defaultValue: 'blank',
        options: [
          { label: 'blank', value: 'blank' },
          { label: 'seeded', value: 'seeded' },
        ],
      },
    ],
    presets: [],
    engine: {
      createInitialState: (p) => ({ t: 0, samples: p.init === 'seeded' ? [1, 2] : [] }),
      step: (s, _p, dt) => ({ nextState: { ...s, t: s.t + dt }, events: [] }),
      computeObservables: (s) => ({ n: s.samples.length }),
    },
    applyParamEdit,
    layers: [],
    telemetryChannels: [],
    renderCanvas: () => {},
  };
}

describe('SDK param-edit hook & provenance contract', () => {
  it('distinguishes editable sources from reset/preset/load/story sources', () => {
    expect(isEditableParamSource('edit')).toBe(true);
    expect(isEditableParamSource('undo')).toBe(true);
    expect(isEditableParamSource('redo')).toBe(true);
    expect(isEditableParamSource('live-formula')).toBe(true);
    expect(isEditableParamSource('preset')).toBe(false);
    expect(isEditableParamSource('load')).toBe(false);
    expect(isEditableParamSource('reset')).toBe(false);
    expect(isEditableParamSource('story')).toBe(false);
  });

  it('computes exact changed parameter keys from schema', () => {
    const plugin = makePlugin();
    const prev: SampleParams = { u: 3, r: 10, init: 'blank' };
    const next: SampleParams = { u: 3.5, r: 10, init: 'blank' };
    expect(computeChangedParamKeys(prev, next, plugin.paramSchema)).toEqual(['u']);
    expect(computeChangedParamKeys(prev, prev, plugin.paramSchema)).toEqual([]);
  });

  it('defaults to reset when plugin does not opt into applyParamEdit', () => {
    const plugin = makePlugin();
    const prev: SampleParams = { u: 3, r: 10, init: 'blank' };
    const next: SampleParams = { u: 3.5, r: 10, init: 'blank' };
    const res = dispatchParamEdit(
      plugin,
      { t: 0, samples: [3] },
      prev,
      next,
      ['u'],
      'edit'
    );
    expect(res).toEqual({ mode: 'reset' });
  });

  it('reuses state only for editable sources and never calls hook on preset/load/reset/story', () => {
    const spy = vi.fn<NonNullable<SimulationPlugin<SampleParams, SampleState>['applyParamEdit']>>(
      (state, _prev, next, keys) =>
        keys.includes('init') ? { mode: 'reset' } : { mode: 'reuse', nextState: { ...state, samples: [...state.samples, next.u] } }
    );
    const plugin = makePlugin(spy);
    const prev: SampleParams = { u: 3, r: 10, init: 'blank' };
    const next: SampleParams = { u: 3.5, r: 10, init: 'blank' };
    const st: SampleState = { t: 0, samples: [3] };

    for (const nonEditable of ['preset', 'load', 'reset', 'story'] as const) {
      expect(dispatchParamEdit(plugin, st, prev, next, ['u'], nonEditable)).toEqual({ mode: 'reset' });
    }
    expect(spy).not.toHaveBeenCalled();

    const reused = dispatchParamEdit(plugin, st, prev, next, ['u'], 'edit');
    expect(reused).toEqual({ mode: 'reuse', nextState: { t: 0, samples: [3, 3.5] } });
    expect(spy).toHaveBeenCalledTimes(1);

    const initSeeded: SampleParams = { ...next, init: 'seeded' };
    expect(dispatchParamEdit(plugin, st, prev, initSeeded, ['init'], 'edit')).toEqual({ mode: 'reset' });
  });
});
