import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CSV_LIMITS, parsePhysicsCsv } from '@physforge/analysis-lab/csv';

const fixture = (name: string) => readFileSync(new URL(`../../tests/parallel-luna/fixtures/${name}`, import.meta.url), 'utf8');

describe('L2 independent CSV parser dialect, unit, and bad-row references', () => {
  it('parses standard CSV with a BOM while preserving declared non-SI units and source row order', () => {
    const parsed = parsePhysicsCsv(`\uFEFF${fixture('standard-mechanics.csv')}`);

    expect(parsed.detectedDialect).toBe('standard-csv');
    expect(parsed.headers).toEqual(['Time (s)', 'Position (cm)', 'Speed (m/s)']);
    expect(parsed.columns.map(column => column.unit)).toEqual(['s', 'cm', 'm/s']);
    expect(parsed.rows.map(row => row['Time (s)'])).toEqual([0.2, 0.1, 0.1, undefined]);
    expect(parsed.rows[0]!['Position (cm)']).toBe(1.5); // Unit is metadata; values are not converted to metres.
    expect(parsed.rowRecords).toEqual([2, 3, 4, 5]);
    expect(parsed.rawRowCount).toBe(4);
    expect(parsed.issues).toContainEqual({ record: 3, column: 'Speed (m/s)', reason: 'invalid' });
    expect(parsed.issues).toContainEqual({ record: 5, column: 'Time (s)', reason: 'missing' });
  });

  it('decodes Phyphox semicolon and tab dialects with comma decimals', () => {
    const semicolon = parsePhysicsCsv(fixture('phyphox-semicolon.csv'));
    const tab = parsePhysicsCsv(fixture('phyphox-tab.csv'));

    expect(semicolon.detectedDialect).toBe('phyphox-semicolon');
    expect(semicolon.rows[0]!['Acceleration x (m/s^2)']).toBeCloseTo(0.125, 14);
    expect(semicolon.rows[0]!['Temperature (°C)']).toBeCloseTo(20.5, 14);
    expect(semicolon.columns[1]!.unit).toBe('m/s^2');
    expect(tab.detectedDialect).toBe('phyphox-tab');
    expect(tab.rows[1]!['Position (mm)']).toBeCloseTo(12.5, 14);
  });

  it('recognizes Tracker multi-row preambles without losing header and data record positions', () => {
    const parsed = parsePhysicsCsv(fixture('tracker-multirow.csv'));

    expect(parsed.detectedDialect).toBe('tracker-multirow');
    expect(parsed.headerRecord).toBe(2);
    expect(parsed.headers).toEqual(['Time (s)', 'Position X (cm)', 'Position Y (cm)']);
    expect(parsed.columns.map(column => column.unit)).toEqual(['s', 'cm', 'cm']);
    expect(parsed.rows).toHaveLength(3);
    expect(parsed.rowRecords).toEqual([3, 4, 5]);
  });

  it('preserves fully invalid rows for audit and rejects malformed or oversized inputs', () => {
    const parsed = parsePhysicsCsv('Time (s),Position (m)\n,not-a-number\n0.1,2.5');
    const replacementCharacter = parsePhysicsCsv('Time (s),Position (m)\n0.1,\uFFFD');

    expect(parsed.rows[0]).toEqual({});
    expect(parsed.rowRecords).toEqual([2, 3]);
    expect(parsed.issues.filter(issue => issue.record === 2)).toHaveLength(2);
    expect(replacementCharacter.rows[0]!['Position (m)']).toBeUndefined();
    expect(replacementCharacter.issues).toContainEqual({ record: 2, column: 'Position (m)', reason: 'invalid' });
    expect(() => parsePhysicsCsv('Time (s),Position (m)\n"0,1\n0.2,0.3')).toThrow('Malformed CSV');
    expect(() => parsePhysicsCsv('x'.repeat(CSV_LIMITS.characters + 1))).toThrow('size limit');
    expect(() => parsePhysicsCsv('Time (s),Time (s)\n0,1')).toThrow('Duplicate');
  });
});
