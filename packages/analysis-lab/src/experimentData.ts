import { requireUniformSampleInterval } from './fftAnalyzer.js';
import { fitDampedHarmonic, fitExponential, fitLinear, fitPolynomial, parsePhysicsCsv, type CsvColumn, type CsvDialect, type CsvIssue, type CurveFitResult } from './csvFitting.js';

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
    readonly rSquared: number | null;
    readonly rmse: number;
    readonly parameterUnits: readonly (string | null)[];
    readonly xOrigin: number;
    readonly linearStandardErrors: { readonly slope: number; readonly intercept: number; readonly residualDegreesOfFreedom: number } | null;
    readonly formulaLatex: string;
    readonly samples: readonly FitSample[];
  };
}

/** Fit in the explicitly declared input units. Unknown units stay unknown. */
export function buildCsvExperiment(rawCsv: string, source: CsvSource, selection: { x: string; y: string },
  kind: CurveFitResult['kind']): { record: CsvExperimentRecord; result: CurveFitResult } {
  if(source.kind==='synthetic' && (source.generator!=='damped-oscillator-v1'||rawCsv!==SYNTHETIC_DAMPED_CSV))
    throw new Error('Synthetic generator does not match raw input.');
  if(source.kind==='imported'&&!source.filename.trim())throw new Error('Imported source needs a filename.');
  const parsed=parsePhysicsCsv(rawCsv);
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
  const minimum = kind === 'linear' ? 2 : kind === 'damped-harmonic' ? 6 : 3;
  if((kind==='exponential'||kind==='damped-harmonic')&&rows.length>2000)throw new Error('Nonlinear interactive fits are limited to 2000 rows; preserve the full raw file and choose a documented subset before fitting.');
  if (rows.length < minimum || new Set(xs).size < minimum) throw new Error('Insufficient distinct finite X values for the selected fit.');
  if (kind === 'damped-harmonic') requireUniformSampleInterval(xs);
  const result = kind === 'linear' ? fitLinear(xs,ys) : kind === 'polynomial' ? fitPolynomial(xs,ys,2)
    : kind === 'exponential' ? fitExponential(xs,ys) : fitDampedHarmonic(xs,ys);
  const xOrigin=kind==='damped-harmonic'?xs[0]!:0;
  if(kind==='exponential'&&xs.some(v=>Math.abs(result.params[1]!*v)>50)||
     kind==='damped-harmonic'&&xs.some(v=>Math.abs(result.params[1]!*(v-xOrigin))>30))
    throw new Error('Fit exceeded the analytic exponent domain; clipped numerical values cannot be reported as an analytic fit.');
  const samples = rows.map(row => {
    const predicted = result.evaluate(row.x);
    return {...row, predicted, residual: row.y-predicted};
  });
  if (![...result.params, result.rSquared, result.rmse].every(Number.isFinite) ||
      samples.some(s => !Number.isFinite(s.predicted) || !Number.isFinite(s.residual)))
    throw new Error('Fit produced a non-finite result.');
  const ratio=(numerator:string|null,denominator:string|null,power=1):string|null=>
    numerator===null||denominator===null?null:numerator+'/('+denominator+')'+(power===1?'':'^'+power);
  const parameterUnits=kind==='linear'?[ratio(y.unit,x.unit),y.unit]:kind==='polynomial'?[y.unit,ratio(y.unit,x.unit),ratio(y.unit,x.unit,2)]
    :kind==='exponential'?[y.unit,ratio('1',x.unit),y.unit]:[y.unit,ratio('1',x.unit),ratio('rad',x.unit),'rad',y.unit];
  // These are ordinary least-squares conditional standard errors, not
  // instrument uncertainties or confidence intervals; n>2 is required.
  let linearStandardErrors:CsvExperimentRecord['fit']['linearStandardErrors']=null;
  if(kind==='linear'&&samples.length>2){
    const n=samples.length,mean=xs[0]!+xs.reduce((sum,v)=>sum+(v-xs[0]!)/n,0);
    let scale=0;for(const v of xs)scale=Math.max(scale,Math.abs(v-mean));
    const variance=xs.reduce((sum,v)=>sum+((v-mean)/scale)**2,0);
    const sigma=result.rmse*Math.sqrt(n/(n-2));
    const slope=(sigma/scale)/Math.sqrt(variance);
    const intercept=Math.hypot(sigma/Math.sqrt(n),mean*slope);
    if(Number.isFinite(slope)&&Number.isFinite(intercept))linearStandardErrors={slope,intercept,residualDegreesOfFreedom:n-2};
  }
  const record: CsvExperimentRecord = {schemaVersion:'1.0', kind:'csv-fit', source:{...source}, rawCsv,
    detectedDialect:parsed.detectedDialect, headerRecord:parsed.headerRecord, columns:parsed.columns,
    rawRowCount:parsed.rawRowCount, issues:parsed.issues, selection:{x,y}, excludedRecords,
    fit:{kind, algorithmVersion:'analysis-lab-1', params:result.params, paramLabels:result.paramLabels,
      rSquared:ys.every(value=>value===ys[0])?null:result.rSquared, rmse:result.rmse, parameterUnits, xOrigin, linearStandardErrors, formulaLatex:result.formulaLatex, samples}};
  return {record,result};
}


export const EXPERIMENT_JSON_MAX_BYTES = 16 * 1024 * 1024;

function objectRecord(value:unknown):value is Record<string,unknown>{
  return value!==null&&typeof value==='object'&&!Array.isArray(value)&&
    (Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);
}
function readSource(raw:unknown):CsvSource{
  if(!objectRecord(raw))throw new Error('Missing experiment source.');
  if(raw.kind==='synthetic'&&raw.generator==='damped-oscillator-v1')return {kind:'synthetic',generator:raw.generator};
  if(raw.kind==='imported'&&typeof raw.filename==='string'&&raw.filename.trim()&&raw.filename.length<=1024)
    return {kind:'imported',filename:raw.filename};
  if(raw.kind==='manual'&&(raw.editedFrom==='manual'||raw.editedFrom==='imported'||raw.editedFrom==='synthetic'))
    return {kind:'manual',editedFrom:raw.editedFrom};
  throw new Error('Invalid experiment source.');
}
/** Compare expected shape only, so unknown nested payloads are never traversed.
 * Exact nonnumeric fields and raw CSV; explicit small tolerance only for
 * recalculated floating-point outputs, never for original samples. */
function sameEvidence(expected:unknown,provided:unknown,derived=false):boolean{
  if(typeof expected==='number'){
    if(typeof provided!=='number'||!Number.isFinite(provided))return false;
    return derived?Math.abs(expected-provided)<=1e-12+1e-10*Math.max(Math.abs(expected),Math.abs(provided)):expected===provided;
  }
  if(Array.isArray(expected))return Array.isArray(provided)&&expected.length===provided.length&&expected.every((v,i)=>sameEvidence(v,provided[i],derived));
  if(objectRecord(expected)){
    if(!objectRecord(provided)||Object.keys(expected).length!==Object.keys(provided).length)return false;
    return Object.keys(expected).every(key=>Object.hasOwn(provided,key)&&sameEvidence(expected[key],provided[key],
      derived||['params','rSquared','rmse','predicted','residual','linearStandardErrors'].includes(key)));
  }
  return expected===provided;
}

/** Import is a replay, never a trust-on-first-use of stored derived values.
 * Returns freshly computed evidence; integrity is consistency, not proof of measurement origin. */
export function replayCsvExperiment(raw:unknown):CsvExperimentRecord{
  if(!objectRecord(raw)||raw.schemaVersion!=='1.0'||raw.kind!=='csv-fit'||typeof raw.rawCsv!=='string'||
     !objectRecord(raw.selection)||!objectRecord(raw.selection.x)||!objectRecord(raw.selection.y)||
     typeof raw.selection.x.header!=='string'||typeof raw.selection.y.header!=='string'||!objectRecord(raw.fit))
    throw new Error('Invalid or unsupported CSV experiment evidence.');
  if(raw.fit.algorithmVersion!=='analysis-lab-1')throw new Error('Unsupported experiment algorithm version.');
  const kind=raw.fit.kind;
  if(kind!=='linear'&&kind!=='polynomial'&&kind!=='exponential'&&kind!=='damped-harmonic')throw new Error('Unsupported fit model.');
  const expected=buildCsvExperiment(raw.rawCsv,readSource(raw.source),{x:raw.selection.x.header,y:raw.selection.y.header},kind).record;
  if(!sameEvidence(expected,raw))throw new Error('Stored experiment evidence does not match recomputation.');
  return expected;
}
