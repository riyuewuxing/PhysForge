import { describe, expect, it } from 'vitest';
import type { TelemetryChannelSpec } from '@physforge/sim-sdk';
import {
  getActiveScopeUnits,
  pickDefaultScopeKeys,
  resolveScopeAxis,
  sanitizeSelectedScopeKeys,
  toggleScopeChannel,
} from './scopeModel.js';

const CONVEYOR_CHANNELS: readonly TelemetryChannelSpec[] = [
  { key: 'vBlock', label: '物块速度 v物', unit: 'm/s', color: '#38bdf8' },
  { key: 'vCarrier', label: '带/板速度 v带', unit: 'm/s', color: '#fbbf24' },
  { key: 'relativeScratch', label: '相对路程 s_rel', unit: 'm', color: '#f472b6' },
  { key: 'frictionHeat', label: '摩擦生热 Q', unit: 'J', color: '#fb7185' },
  { key: 'kineticEnergy', label: '总动能 Ek', unit: 'J', color: '#34d399' },
  { key: 'frictionOnBlockN', label: '有向摩擦力 f₁', unit: 'N', color: '#a78bfa' },
];

describe('scopeModel dual-axis unit guard (Review 02)', () => {
  it('picks default channels across at most 2 distinct physical units', () => {
    const keys = pickDefaultScopeKeys(CONVEYOR_CHANNELS);
    expect(keys).toEqual(['vBlock', 'vCarrier', 'relativeScratch']);
    expect(getActiveScopeUnits(CONVEYOR_CHANNELS, keys)).toEqual(['m/s', 'm']);
  });

  it('blocks selecting a 3rd distinct unit when both axes are occupied and explains why', () => {
    const start = ['vBlock', 'vCarrier', 'relativeScratch']; // m/s + m
    const blocked = toggleScopeChannel(CONVEYOR_CHANNELS, start, 'frictionHeat'); // J
    expect(blocked.nextKeys).toEqual(start);
    expect(blocked.blockedReason).toContain('2 种量纲');
    expect(blocked.blockedReason).toContain('m/s');
    expect(blocked.blockedReason).toContain('m');
    expect(blocked.blockedReason).toContain('J');
  });

  it('unlocks the 3rd unit immediately after deselecting all channels of one axis, and allows multiple same-unit channels', () => {
    const start = ['vBlock', 'vCarrier', 'relativeScratch'];
    const withoutM = toggleScopeChannel(CONVEYOR_CHANNELS, start, 'relativeScratch');
    expect(withoutM.blockedReason).toBeNull();
    expect(getActiveScopeUnits(CONVEYOR_CHANNELS, withoutM.nextKeys)).toEqual(['m/s']);

    const withHeat = toggleScopeChannel(CONVEYOR_CHANNELS, withoutM.nextKeys, 'frictionHeat');
    expect(withHeat.blockedReason).toBeNull();
    expect(withHeat.nextKeys).toEqual(['vBlock', 'vCarrier', 'frictionHeat']);

    const withEk = toggleScopeChannel(CONVEYOR_CHANNELS, withHeat.nextKeys, 'kineticEnergy');
    expect(withEk.blockedReason).toBeNull();
    expect(withEk.nextKeys).toEqual(['vBlock', 'vCarrier', 'frictionHeat', 'kineticEnergy']);

    const units = getActiveScopeUnits(CONVEYOR_CHANNELS, withEk.nextKeys);
    expect(units).toEqual(['m/s', 'J']);
    expect(resolveScopeAxis('m/s', units)).toBe('left');
    expect(resolveScopeAxis('J', units)).toBe('right');
  });

  it('never drops the last selected channel and sanitizes invalid/excess-unit selections', () => {
    expect(toggleScopeChannel(CONVEYOR_CHANNELS, ['vBlock'], 'vBlock')).toEqual({
      nextKeys: ['vBlock'],
      blockedReason: null,
    });
    expect(
      sanitizeSelectedScopeKeys(CONVEYOR_CHANNELS, ['vBlock', 'relativeScratch', 'frictionHeat', 'unknown'])
    ).toEqual(['vBlock', 'relativeScratch']);
  });
});
