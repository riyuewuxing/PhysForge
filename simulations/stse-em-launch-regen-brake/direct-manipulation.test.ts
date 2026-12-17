import { resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { createInitialState, type EmLaunchRegenParams } from './engine.js';
import { stseEmLaunchRegenBrakePlugin } from './plugin.js';

function params(overrides: Partial<EmLaunchRegenParams> = {}): EmLaunchRegenParams {
  return resolvePluginParams(stseEmLaunchRegenBrakePlugin.paramSchema, overrides) as EmLaunchRegenParams;
}

describe('S03 direct apparatus manipulation (hitSegment + DirectScalarGroups)', () => {
  it('exposes hitSegment handles in constant-current and regen-brake modes while keeping capacitor-pulse scalar-only', () => {
    const capP = params({ mode: 'railgun', driveMode: 'capacitor-pulse', capVoltageV: 800 });
    expect(stseEmLaunchRegenBrakePlugin.getControlHandles!(createInitialState(capP), capP)).toEqual([]);

    const curP = params({ mode: 'railgun', driveMode: 'constant-current', driveCurrentA: 400 });
    const curHandles = stseEmLaunchRegenBrakePlugin.getControlHandles!(createInitialState(curP), curP);
    expect(curHandles[0]!.id).toBe('railgun-drive-current');
    expect(curHandles[0]!.hitSegment).toBeDefined();

    const regenP = params({ mode: 'regen-brake', v0Mps: 25 });
    const regenHandles = stseEmLaunchRegenBrakePlugin.getControlHandles!(createInitialState(regenP), regenP);
    expect(regenHandles[0]!.id).toBe('regen-v0');
    expect(regenHandles[0]!.hitSegment).toBeDefined();
  });

  it('exposes valid DirectScalarGroups for both railgun and regen-brake modes', () => {
    const schemaKeys = new Set<string>(stseEmLaunchRegenBrakePlugin.paramSchema.map((f) => f.key));
    for (const p of [
      params({ mode: 'railgun', driveMode: 'capacitor-pulse' }),
      params({ mode: 'railgun', driveMode: 'constant-current' }),
      params({ mode: 'regen-brake' }),
    ]) {
      const groups = stseEmLaunchRegenBrakePlugin.getDirectScalarGroups!(p);
      expect(groups.length).toBeGreaterThanOrEqual(2);
      for (const g of groups) {
        expect(g.requiredLayer).toBe('track');
        expect(g.keys.every((k) => schemaKeys.has(k))).toBe(true);
      }
    }
  });
});
