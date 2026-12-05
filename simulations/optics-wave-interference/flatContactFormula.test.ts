import { describe, expect, it } from 'vitest';
import { resolvePluginParams, selectLiveFormulas } from '@physforge/sim-sdk';
import { createInitialState, type WaveOpticsParams } from './engine.js';
import { opticsWaveInterferencePlugin as plugin } from './plugin.js';

const preset = (id:string) => {
  const found = plugin.presets.find(x => x.id === id)!;
  return resolvePluginParams<WaveOpticsParams>(plugin.paramSchema, found.params);
};
const row = (p: WaveOpticsParams) => plugin.formatFormulas!(createInitialState(p), p)[0]!;

describe('flat-contact teaching readout', () => {
  it('reports the actual dark and bright normalized intensities, not a spacing value', () => {
    const dark = preset('wedge-zero-angle'), bright = { ...dark, halfWaveLoss: false };
    expect(dark.wedgeAngleDeg).toBe(0);
    expect(selectLiveFormulas(plugin.liveFormulas, dark)).toEqual([]);
    expect(selectLiveFormulas(plugin.liveFormulas, bright)).toEqual([]);
    expect(row(dark).latex).toContain('h(x)\\equiv0');
    for (const [p,phase] of [[dark,'\\pi'],[bright,'0']] as const) {
      const state = createInitialState(p), item = row(p);
      expect(item.substitutedLatex).toContain('\\delta='+phase);
      expect(item.substitutedLatex).toContain('I/I_0='+state.centerIntensity!.toFixed(2));
      expect(item.substitutedLatex).toContain('无有限条纹间距');
      expect(item.substitutedLatex).not.toMatch(/undefined|Infinity|NaN|\\mathrm\{mm\}/);
    }
  });
  it('does not apply a uniform contact law to a zero nominal angle with a local defect', () => {
    const p = { ...preset('wedge-zero-angle'), defectMode:'bump' as const };
    expect(selectLiveFormulas(plugin.liveFormulas, p)).toEqual([]);
    expect(row(p).latex).toBe('I/I_0=\\cos^2(2\\pi nh/\\lambda+\\delta/2)');
    expect(row(p).substitutedLatex).not.toContain('无有限条纹间距');
  });
  it('retains the positive-angle conditional teaching formula and other mode readouts', () => {
    const wedge = preset('air-wedge-flat-fringes');
    for (const wedgeAngleDeg of [Number.MIN_VALUE, .002, .0065, .03]) {
      expect(selectLiveFormulas(plugin.liveFormulas, {...wedge,wedgeAngleDeg}).map(x=>x.id)).toEqual(['wedge-fringe']);
    }
    for (const wedgeAngleDeg of [0,-.002,Number.NaN,Number.POSITIVE_INFINITY]) {
      expect(selectLiveFormulas(plugin.liveFormulas, {...wedge,wedgeAngleDeg})).toEqual([]);
    }
    expect(selectLiveFormulas(plugin.liveFormulas,preset('newton-dense-outer-rings')).map(x=>x.id)).toEqual(['newton-ring-spacing']);
    expect(row(wedge).substitutedLatex).toMatch(/\\Delta x=.*\\mathrm\{mm\}/);
    expect(selectLiveFormulas(plugin.liveFormulas, wedge).find(x=>x.id==='wedge-fringe')?.title).toContain('α>0');
    expect(row(preset('newton-dense-outer-rings')).latex).toContain('r_1=');
    expect(row(preset('grating-missing-order-3')).substitutedLatex).toContain('d/a=3.000');
  });
});
