import { resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { emCapacitorMillikanPlugin } from './plugin.js';
import { capacitorMillikanPresets } from './presets.js';

function formulasForPreset(index: number) {
  const params = resolvePluginParams(emCapacitorMillikanPlugin.paramSchema, capacitorMillikanPresets[index]!.params);
  return emCapacitorMillikanPlugin.formatFormulas!(emCapacitorMillikanPlugin.engine.createInitialState(params), params);
}

describe('E02 formula readability', () => {
  it('stacks paired capacitor relationships into separate readable lines', () => {
    const formulas = formulasForPreset(1);
    const byId = new Map(formulas.map(formula => [formula.id, formula]));

    for (const id of ['cap-mode', 'cap-field']) {
      const formula = byId.get(id);
      expect(formula, `missing ${id} formula`).toBeDefined();
      expect(formula!.latex).toContain('\\begin{aligned}');
      expect(formula!.latex).toContain('\\\\');
      expect(formula!.substitutedLatex).toContain('\\begin{aligned}');
      expect(formula!.substitutedLatex).toContain('\\\\');
    }

    expect(byId.get('cap-mode')!.latex).toContain('Q&=CU_0');
    expect(byId.get('cap-mode')!.latex).toContain('U&=U_0');
    expect(byId.get('cap-field')!.latex).toContain('E_y&=-\\frac{U}{d}');
    expect(byId.get('cap-field')!.latex).toContain('\\varphi_P&=\\varphi_{\\rm bot}+Uf_P');
  });

  it('stacks the oil-drop numerical readouts while retaining the stable quantum equation ID', () => {
    const formulas = formulasForPreset(2);
    const byId = new Map(formulas.map(formula => [formula.id, formula]));
    const quantum = byId.get('drop-quantum');
    const dynamics = byId.get('drop-dynamics');

    expect(quantum).toBeDefined();
    expect(quantum!.latex).toContain('q&=-ne');
    expect(quantum!.latex).toContain('e&=1.602176634');
    expect(dynamics).toBeDefined();
    expect(dynamics!.substitutedLatex).toContain('\\begin{aligned}');
    expect(dynamics!.substitutedLatex).toContain('v&=');
    expect(dynamics!.substitutedLatex).toContain('a&=');
  });
});
