import type { TelemetryChannelSpec } from '@physforge/sim-sdk';

export interface ScopeToggleResult {
  readonly nextKeys: string[];
  readonly blockedReason: string | null;
}

export function normalizeChannelUnit(unit?: string): string {
  const trimmed = unit?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : '1';
}

export function formatScopeUnitLabel(unit: string): string {
  return unit === '1' ? '无量纲' : unit;
}

export function getActiveScopeUnits(
  channels: readonly TelemetryChannelSpec[],
  selectedKeys: readonly string[]
): string[] {
  const selected = new Set(selectedKeys);
  const units: string[] = [];
  for (const ch of channels) {
    if (!selected.has(ch.key)) continue;
    const u = normalizeChannelUnit(ch.unit);
    if (!units.includes(u)) units.push(u);
  }
  return units;
}

/**
 * Default up to 3 channels while strictly obeying the dual-axis (max 2 distinct units) rule.
 */
export function pickDefaultScopeKeys(channels: readonly TelemetryChannelSpec[]): string[] {
  const picked: string[] = [];
  const units: string[] = [];
  for (const ch of channels) {
    if (picked.length >= 3) break;
    const u = normalizeChannelUnit(ch.unit);
    if (!units.includes(u)) {
      if (units.length >= 2) continue;
      units.push(u);
    }
    picked.push(ch.key);
  }
  return picked;
}

/**
 * Enforce dual-axis dimensional integrity:
 * - Multiple channels sharing an already active unit are always allowed.
 * - Up to 2 distinct physical units may occupy left & right axes simultaneously.
 * - Attempting to add a 3rd distinct unit is blocked with an explicit reason so no curve is mis-scaled.
 */
export function toggleScopeChannel(
  channels: readonly TelemetryChannelSpec[],
  selectedKeys: readonly string[],
  targetKey: string
): ScopeToggleResult {
  if (selectedKeys.includes(targetKey)) {
    if (selectedKeys.length <= 1) {
      return { nextKeys: [...selectedKeys], blockedReason: null };
    }
    return {
      nextKeys: selectedKeys.filter((k) => k !== targetKey),
      blockedReason: null,
    };
  }

  const target = channels.find((c) => c.key === targetKey);
  if (!target) {
    return { nextKeys: [...selectedKeys], blockedReason: null };
  }

  const activeUnits = getActiveScopeUnits(channels, selectedKeys);
  const targetUnit = normalizeChannelUnit(target.unit);

  if (!activeUnits.includes(targetUnit) && activeUnits.length >= 2) {
    const leftLabel = formatScopeUnitLabel(activeUnits[0]!);
    const rightLabel = formatScopeUnitLabel(activeUnits[1]!);
    const targetLabel = formatScopeUnitLabel(targetUnit);
    return {
      nextKeys: [...selectedKeys],
      blockedReason: `双轴最多同时显示 2 种量纲（当前：${leftLabel}、${rightLabel}），请先取消其中一个量纲后再选「${target.label}」(${targetLabel})。`,
    };
  }

  return {
    nextKeys: [...selectedKeys, targetKey],
    blockedReason: null,
  };
}

/**
 * Filters a restored selection list so at most 2 distinct units remain active.
 */
export function sanitizeSelectedScopeKeys(
  channels: readonly TelemetryChannelSpec[],
  prevKeys: readonly string[]
): string[] {
  const byKey = new Map(channels.map((c) => [c.key, c]));
  const kept: string[] = [];
  const units: string[] = [];
  for (const key of prevKeys) {
    const ch = byKey.get(key);
    if (!ch) continue;
    const u = normalizeChannelUnit(ch.unit);
    if (!units.includes(u)) {
      if (units.length >= 2) continue;
      units.push(u);
    }
    kept.push(key);
  }
  return kept.length > 0 ? kept : pickDefaultScopeKeys(channels);
}

/**
 * Maps a channel's unit strictly onto the left or right axis of the active dual-axis group.
 */
export function resolveScopeAxis(
  unit: string | undefined,
  activeUnits: readonly string[]
): 'left' | 'right' {
  const normalized = normalizeChannelUnit(unit);
  if (activeUnits.length >= 2 && normalized === activeUnits[1]) {
    return 'right';
  }
  return 'left';
}
