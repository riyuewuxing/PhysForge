import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { getSimulationById } from '@physforge/simulations/registry';
import { RightControlPanel } from './RightControlPanel.js';

const opticsPlugin = getSimulationById('optics-wave-interference')!;

function renderWedgeAngleMarkup(wedgeAngleDeg: number, activePresetId: string | null = null): string {
  const preset = opticsPlugin.presets.find((p) => p.id === 'air-wedge-flat-fringes')!;
  const params = resolvePluginParams(opticsPlugin.paramSchema, {
    ...preset.params,
    wedgeAngleDeg,
  });
  return renderToStaticMarkup(
    React.createElement(RightControlPanel, {
      plugin: opticsPlugin,
      activePresetId,
      params,
      activeLayers: opticsPlugin.layers.map((l) => l.id),
      telemetry: {
        t: 0,
        observables: {},
        invariants: [],
        formulaItems: [],
        events: [],
      },
      onApplyPreset: () => {},
      onUpdateParam: () => {},
      onToggleLayer: () => {},
      onClose: () => {},
    })
  );
}

function renderWedgeAngleLabel(wedgeAngleDeg: number, activePresetId: string | null = null): string {
  const html = renderWedgeAngleMarkup(wedgeAngleDeg, activePresetId);
  const match = html.match(/data-testid="param-value-wedgeAngleDeg"[^>]*>([\s\S]*?)<\/span>/);
  if (!match) {
    throw new Error(`Missing param-value-wedgeAngleDeg in RightControlPanel markup for ${wedgeAngleDeg}`);
  }
  return match[1]!.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

function parseDisplayedAngle(label: string): number {
  const m = label.match(/^(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)\s*°$/i);
  if (!m) throw new Error(`Cannot parse angle label: "${label}"`);
  return Number(m[1]);
}

describe('RightControlPanel numeric parameter precision (wedgeAngleDeg)', () => {
  const angles = Array.from({ length: 16 }, (_, i) => Number((i * 0.002).toFixed(3)));

  it('preserves exact value and distinguishes all 16 adjacent steps from 0 to 0.030 deg', () => {
    const labels = angles.map((angle) => ({
      angle,
      label: renderWedgeAngleLabel(angle),
    }));

    // True zero boundary must remain explicitly zero and distinct from small non-zero angles.
    expect(parseDisplayedAngle(labels[0]!.label)).toBe(0);
    expect(labels[0]!.label).toBe('0.000 °');
    for (const row of labels) {
      const parsed = parseDisplayedAngle(row.label);
      expect(parsed, `angle=${row.angle} rendered as "${row.label}"`).toBeCloseTo(row.angle, 9);
      if (row.angle > 0) {
        expect(parsed, `non-zero angle=${row.angle} must not round to 0 ("${row.label}")`).toBeGreaterThan(0);
      }
    }
    for (let i = 1; i < labels.length; i++) {
      expect(
        labels[i]!.label,
        `adjacent steps ${labels[i - 1]!.angle} and ${labels[i]!.angle} must render differently`
      ).not.toBe(labels[i - 1]!.label);
    }
  });

  it('keeps secondary optics controls accessible in details and preserves preset zero angle', () => {
    const html = renderWedgeAngleMarkup(0, 'wedge-zero-angle');
    expect(html).toContain('id="param-wedgeAngleDeg"');
    expect(html).toContain('id="param-wavelengthNm"');
    expect(html).toContain('id="param-defectMode"');
    expect(html).toContain('两反射束相对相移 π');
    expect(renderWedgeAngleLabel(0, 'wedge-zero-angle')).toBe('0.000 °');
  });
});
