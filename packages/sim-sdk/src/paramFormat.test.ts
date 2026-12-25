import { describe, expect, it } from 'vitest';
import {
  decimalPlacesOf,
  formatNumericParamValue,
  formatNumericParamWithUnit,
  inferNumericParamDecimals,
} from './paramFormat.js';

describe('paramFormat shared numeric parameter formatting', () => {
  it('computes decimal places for regular, integer, zero, and scientific notation values', () => {
    expect(decimalPlacesOf(0)).toBe(0);
    expect(decimalPlacesOf(-0)).toBe(0);
    expect(decimalPlacesOf(1)).toBe(0);
    expect(decimalPlacesOf(0.5)).toBe(1);
    expect(decimalPlacesOf(0.05)).toBe(2);
    expect(decimalPlacesOf(0.002)).toBe(3);
    expect(decimalPlacesOf(1e-4)).toBe(4);
    expect(decimalPlacesOf(2.5e-6)).toBe(7);
    expect(decimalPlacesOf(1.2e3)).toBe(0);
    expect(decimalPlacesOf(Number.NaN)).toBe(0);
    expect(decimalPlacesOf(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('uses both step and min to derive required decimals', () => {
    expect(inferNumericParamDecimals(0.002, 0)).toBe(3);
    expect(inferNumericParamDecimals(0.05, 0.001)).toBe(3);
    expect(inferNumericParamDecimals(1, 0)).toBe(1);
    expect(inferNumericParamDecimals(1e-5, 0)).toBe(5);
    expect(inferNumericParamDecimals(0.1, 2.5e-4)).toBe(5);
  });

  it('formats all 16 wedge angles distinctly and preserves true zero boundary', () => {
    const angles = Array.from({ length: 16 }, (_, i) => Number((i * 0.002).toFixed(3)));
    const formatted = angles.map((v) => formatNumericParamWithUnit(v, { step: 0.002, min: 0, unit: '°' }));
    expect(formatted[0]).toBe('0.000 °');
    expect(formatted[1]).toBe('0.002 °');
    expect(formatted[2]).toBe('0.004 °');
    expect(formatted[6]).toBe('0.012 °');
    expect(formatted[7]).toBe('0.014 °');
    expect(formatted[15]).toBe('0.030 °');
    expect(new Set(formatted).size).toBe(16);
    expect(formatNumericParamWithUnit(-0, { step: 0.002, min: 0, unit: '°' })).toBe('0.000 °');
  });

  it('preserves unit conversion, scientific digits, and required high-precision overrides', () => {
    expect(
      formatNumericParamWithUnit(0.0005, {
        step: 0.0001,
        min: 0.0001,
        unit: 'm',
        transform: (m) => m * 1000,
        displayUnit: 'mm',
        fixedDecimals: 2,
      })
    ).toBe('0.50 mm');
    expect(
      formatNumericParamWithUnit(1.602176634e-19, {
        scientificDigits: 12,
        unit: 'C',
      })
    ).toBe('1.60217663400e-19 C');
    expect(
      formatNumericParamValue(0.0042, {
        step: 0.001,
        min: 0,
        requiredDecimals: 6,
      })
    ).toBe('0.004200');
    expect(
      formatNumericParamWithUnit(2.5e-5, {
        step: 5e-6,
        min: 0,
        unit: 'm',
      })
    ).toBe('0.000025 m');
  });
});
