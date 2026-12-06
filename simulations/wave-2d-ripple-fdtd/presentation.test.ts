import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { wave2dRippleFdtdPlugin } from './plugin.js';
import { waveFdtdPresets } from './presets.js';
import { createInitialState, type WaveFdtdParams } from './engine.js';

function getPreset(idx: number): WaveFdtdParams {
  return resolvePluginParams(wave2dRippleFdtdPlugin.paramSchema, waveFdtdPresets[idx]!.params);
}

describe('W02 equation presentation', () => {
  it('retains the full sampled screen mean-square equation across short lines', () => {
    for (let idx = 0; idx < waveFdtdPresets.length - 1; idx += 1) {
      const params = getPreset(idx);
      const state = createInitialState(params);
      const formulas = wave2dRippleFdtdPlugin.formatFormulas!(state, params);
      const cfl = formulas.find((item) => item.id === 'fdtd-cfl');
      expect(cfl?.latex).toContain('r=\\frac{c_0\\Delta t}{\\Delta x}');
      expect(cfl?.latex).toContain('r<\\frac{1}{\\sqrt2}');
      if(!cfl)throw Error('missing CFL formula');
      expect(cfl.latex.split('\\\\').length - 1).toBeGreaterThanOrEqual(1);
      const screen = formulas.find((item) => item.id === 'fdtd-screen');
      expect(screen).toBeDefined();
      expect(screen!.latex).toContain('\\langle u^2\\rangle_j');
      expect(screen!.latex).toContain('\\frac{1}{N}');
      expect(screen!.latex).toContain('\\sum_{k=1}^{N}');
      expect(screen!.latex).toContain('u^2(x_S,y_j,t_k)');
      expect(screen!.latex.split('\\\\').length - 1).toBeGreaterThanOrEqual(2);
    }
  });

  it('keeps Snell ratio and wave-speed ratio explicit on separate KaTeX rows', () => {
    const params = getPreset(3);
    const formula = wave2dRippleFdtdPlugin.formatFormulas!(createInitialState(params), params)
      .find((item) => item.id === 'refraction');
    expect(formula?.latex).toContain('\\frac{\\sin\\theta_1}{\\sin\\theta_2}=n');
    expect(formula?.latex).toContain('\\frac{c_1}{c_2}=n');
  });
});
