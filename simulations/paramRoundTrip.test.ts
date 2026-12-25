import { describe, expect, it } from 'vitest';
import { resolveParamControl, resolvePluginParams, type ParamRecord } from '@physforge/sim-sdk';
import { classroomCompressionStep } from './mech-spring-separation/classroomCompression.js';
import { simulationPlugins } from './registry.js';

function isOnGrid(value: number, min: number, step: number): boolean {
  if (!Number.isFinite(step) || step <= 0) return true;
  const k = (value - min) / step;
  const nearest = Math.round(k);
  const snapped = min + nearest * step;
  return Math.abs(snapped - value) <= 1e-9 * Math.max(1, Math.abs(value), Math.abs(step));
}

describe('full catalog parameter round-trip grid contract', () => {
  it('keeps every visible preset numeric parameter on its control step grid (or explicit exact constant)', () => {
    const mismatches: string[] = [];
    for (const plugin of simulationPlugins) {
      for (const preset of plugin.presets) {
        const resolved = resolvePluginParams(plugin.paramSchema, preset.params) as ParamRecord;
        const fields = plugin.getParamFields ? plugin.getParamFields(resolved) : plugin.paramSchema;
        for (const field of fields) {
          if (field.kind !== 'number') continue;
          const raw = resolved[field.key];
          if (typeof raw !== 'number' || !Number.isFinite(raw)) continue;
          const stepOverride = classroomCompressionStep(
            plugin.meta.id === 'mech-spring-separation',
            field.key,
            resolved,
            raw,
            field.step
          );
          const control = resolveParamControl(field, resolved, raw, { stepOverride });
          if (control.step === 'any') continue;
          if (control.criticalStatus?.kind === 'exact') continue;
          if (!isOnGrid(raw, control.min, control.step)) {
            mismatches.push(
              `${plugin.meta.id}/${preset.id}/${field.key}: value=${raw}, min=${control.min}, step=${control.step}`
            );
          }
        }
      }
    }
    expect(mismatches).toEqual([]);
  });
});
