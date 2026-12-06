import { describe, expect, it } from 'vitest';
import plugin from './plugin.js';
import { customOdePresets } from './presets.js';

describe('C02 numeric control representability', () => {
  it('preserves every authored preset/default value in actual range inputs', () => {
    for (const field of plugin.paramSchema) {
      if (field.kind !== 'number') continue;
      const values = [field.defaultValue, ...customOdePresets.map(p => p.params[field.key as keyof typeof p.params])];
      for (const value of values) {
        if (typeof value !== 'number') continue;
        expect(value, field.key).toBeGreaterThanOrEqual(field.min);
        expect(value, field.key).toBeLessThanOrEqual(field.max);
        const q = (value - field.min) / field.step;
        expect(Math.abs(q - Math.round(q)), field.key + ':' + value).toBeLessThan(1e-8);
      }
    }
  });
});
