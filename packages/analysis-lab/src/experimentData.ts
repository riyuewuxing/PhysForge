import { fitDampedHarmonic, fitExponential, fitLinear, fitPolynomial, parsePhysicsCsv, type CsvColumn, type CsvDialect, type CsvIssue, type CurveFitResult, type ParsedPhysicsCsv } from './csvFitting.js';

export type CsvSource =
  | { readonly kind: 'synthetic'; readonly generator: 'damped-oscillator-v1' }
  | { readonly kind: 'imported'; readonly filename: string }
  | { readonly kind: 'manual'; readonly editedFrom: 'synthetic' | 'imported' | 'manual' };

export const SYNTHETIC_DAMPED_CSV = [
  'Time (s);Velocity x (m/s)',
  ...Array.from({length:80}, (_, i) => {
    const t = i * 0.05;
    const v = 2.4 * Math.exp(-0.18*t) * Math.cos(3.8*t+0.25);
    return t.toFixed(3).replace('.', ',') + ';' + v.toFixed(4).replace('.', ',');
  })
].join('\n');

export function csvSourceLabel(source: CsvSource): string {
  if (source.kind === 'synthetic') return '合成演示数据（非实测）';
  if (source.kind === 'imported') return '本地导入 · ' + source.filename + '（测量来源未核实）';
  return source.editedFrom === 'synthetic' ? '手动编辑 · 源自合成数据（非实测）'
    : '手动编辑数据（测量来源未核实）';
}

export interface FitSample {
  readonly record: number;
  readonly x: number;
  readonly y: number;
  readonly predicted: number;
  readonly residual: number;
}

/** JSON-serializable experiment evidence, distinct from runtime evaluator functions. */
export interface CsvExperimentRecord {
  readonly schemaVersion: '1.0';
  readonly kind: 'csv-fit';
  readonly source: CsvSource;
  readonly rawCsv: string;
  readonly detectedDialect: CsvDialect;
  readonly headerRecord: number;
  readonly columns: readonly CsvColumn[];
  readonly rawRowCount: number;
  readonly issues: readonly CsvIssue[];
  readonly selection: { readonly x: CsvColumn; readonly y: CsvColumn };
  readonly excludedRecords: readonly number[];
  readonly fit: {
    readonly kind: CurveFitResult['kind'];
    readonly algorithmVersion: 'analysis-lab-1';
    readonly params: readonly number[];
    readonly paramLabels: readonly string[];
    readonly rSquared: number;
    readonly rmse: number;
    readonly formulaLatex: string;
    readonly samples: readonly FitSample[];
  };
}

/** Fit in the explicitly declared input units. Unknown units stay unknown. */
export function buildCsvExperiment(rawCsv: string, source: CsvSource, selection: { x: string; y: string },
  kind: CurveFitResult['kind'], parsed: ParsedPhysicsCsv = parsePhysicsCsv(rawCsv)): { record: CsvExperimentRecord; result: CurveFitResult } {
  const x = parsed.columns.find(c => c.header === selection.x), y = parsed.columns.find(c => c.header === selection.y);
  if (!x || !y || x.header === y.header) throw new Error('Choose two distinct CSV columns.');
  const rows: { record: number; x: number; y: number }[] = [];
  const excludedRecords: number[] = [];
  parsed.rows.forEach((row, i) => {
    const xv = row[x.header], yv = row[y.header], record = parsed.rowRecords[i]!;
    if (typeof xv === 'number' && typeof yv === 'number' && Number.isFinite(xv) && Number.isFinite(yv))
      rows.push({record, x:xv, y:yv});
    else excludedRecords.push(record);
  });
  const xs = rows.map(r => r.x), ys = rows.map(r => r.y);
  const minimum = kind === 'linear' ? 2 : kind === 'damped-harmonic' ? 5 : 3;
  if (rows.length < minimum || new Set(xs).size < minimum) throw new Error('Insufficient distinct finite X values for the selected fit.');
  if (kind === 'damped-harmonic') requireUniformSampleInterval(xs);
  const result = kind === 'linear' ? fitLinear(xs,ys) : kind === 'polynomial' ? fitPolynomial(xs,ys,2)
    : kind === 'exponential' ? fitExponential(xs,ys) : fitDampedHarmonic(xs,ys);
  const samples = rows.map(row => {
    const predicted = result.evaluate(row.x);
    return {...row, predicted, residual: row.y-predicted};
  });
  if (![...result.params, result.rSquared, result.rmse].every(Number.isFinite) ||
      samples.some(s => !Number.isFinite(s.predicted) || !Number.isFinite(s.residual)))
    throw new Error('Fit produced a non-finite result.');
  const record: CsvExperimentRecord = {schemaVersion:'1.0', kind:'csv-fit', source:{...source}, rawCsv,
    detectedDialect:parsed.detectedDialect, headerRecord:parsed.headerRecord, columns:parsed.columns,
    rawRowCount:parsed.rawRowCount, issues:parsed.issues, selection:{x,y}, excludedRecords,
    fit:{kind, algorithmVersion:'analysis-lab-1', params:result.params, paramLabels:result.paramLabels,
      rSquared:result.rSquared, rmse:result.rmse, formulaLatex:result.formulaLatex, samples}};
  return {record,result};
}

/** An FFT requires strictly increasing, approximately uniform sampling.
 * 1% maximum relative interval deviation is an explicit input policy, not a resampling algorithm. */
export function requireUniformSampleInterval(times: readonly number[], maxRelativeDeviation = 0.01): number {
  if (times.length < 2 || times.some(t=>!Number.isFinite(t)) ||
    !Number.isFinite(maxRelativeDeviation) || maxRelativeDeviation < 0)
    throw new Error('Invalid sample timestamps.');
  const dt = (times[times.length-1]! - times[0]!) / (times.length-1);
  if (!Number.isFinite(dt) || dt <= 0) throw new Error('Sample times must strictly increase.');
  for (let i=1;i<times.length;i++) {
    const interval = times[i]! - times[i-1]!;
    if (interval <= 0 || Math.abs(interval-dt) > maxRelativeDeviation*dt)
      throw new Error('Nonuniform sampling: explicit resampling is required before FFT or damped harmonic initialization.');
  }
  return dt;
}
