import { describe, expect, it } from 'vitest';
import { nextW01SlopeLineage as next } from './w01SlopeLineage.js';

type Context = Parameters<typeof next>[1];
const authorParams = { mode:'transverse', amplitude:.6, frequency:.8, wavelength:2.4,
  direction:'right', causalFront:false, probeX:1.5, probeY:1, sourceSeparation:4,
  phaseDiffDeg:0, sourceSpeedRatio:.45 };
const named: Context = {
  selectedPluginId:'wave-vibration-coupling', loadedPlugin:{ meta:{ id:'wave-vibration-coupling' } },
  activePresetId:'transverse-slope-rule', params:authorParams, appMode:'stage',
  isLoadingPlugin:false, isLessonTransitioning:false, paramContextEpoch:13,
};
const custom = (x: number, base = named): Context => ({
  ...base, activePresetId:null, params:{...base.params, probeX:x},
});

describe('W01 slope classroom paint lineage', () => {
  it('keeps the paint opt-in through the actual probe-only drag pattern and named restore', () => {
    let old = named, armed = next(false, named, named);
    expect(armed).toBe(true);
    for (const probe of [1.4, 1.3, 1.2, 1.1]) {
      const now = custom(probe, old);
      armed = next(armed, old, now);
      expect(armed).toBe(true);
      expect(now.activePresetId).toBe(null);
      old = now;
    }
    const studio = {...old, appMode:'studio', paramContextEpoch:14};
    const stage = {...studio, appMode:'stage', paramContextEpoch:15};
    expect(next(armed, old, studio)).toBe(true);
    expect(next(armed, studio, stage)).toBe(true);
    expect(next(false, stage, {...named, paramContextEpoch:16})).toBe(true);
  });

  it('does not infer lineage from matching custom numbers or an unrelated probe edit', () => {
    const standalone = custom(1.1);
    expect(next(false, standalone, custom(1.2, standalone))).toBe(false);
    expect(next(true, named, {...standalone, paramContextEpoch:14})).toBe(false);
    expect(next(true, named, {...standalone, params:{...standalone.params, amplitude:.7}})).toBe(false);
    expect(next(true, named, {...standalone, params:{...standalone.params, causalFront:true}})).toBe(false);
    expect(next(true, named, {...standalone, params:{...standalone.params, probeX:NaN}})).toBe(false);
    expect(next(true, named, {...standalone, params:{...standalone.params, foreign:1}})).toBe(false);
    expect(next(true, named, {...standalone, params:{...standalone.params, probeX:1.5}})).toBe(false);
  });

  it('disarms immediately at scope boundaries and does not re-arm on an unnamed return', () => {
    const drag = custom(1.1);
    const boundary: Context[] = [
      {...drag, selectedPluginId:'another-lesson'},
      {...drag, loadedPlugin:{meta:{id:'another-lesson'}}},
      {...drag, params:{...drag.params, mode:'standing'}},
      {...drag, activePresetId:'causal-wavefront-startup'},
      {...drag, activePresetId:'other-transverse-preset'},
      {...drag, appMode:'story'},
      {...drag, isLoadingPlugin:true},
      {...drag, isLessonTransitioning:true},
    ];
    for (const between of boundary) {
      const cleared = next(true, drag, between);
      expect(cleared).toBe(false);
      expect(next(cleared, between, drag)).toBe(false);
    }
  });
});
