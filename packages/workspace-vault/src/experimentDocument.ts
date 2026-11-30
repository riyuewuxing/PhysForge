import {parseIntentEvidenceDocument,readIntentEvidenceDocument,type IntentEvidenceDocumentV1,type IntentEvidenceValidator} from './intentEvidenceDocument.js';

/**
 * Immutable evidence envelope. This package owns storage/integrity only.
 * Model/algorithm replay is performed on explicit open at the application boundary.
 * A valid digest is NOT evidence of measurement authenticity or physical correctness.
 */
export const EXPERIMENT_EVIDENCE_MAX_BYTES = 2 * 1024 * 1024;
export const CSV_EXPERIMENT_MODEL_ID = 'experiment:csv';

export type ExperimentEvidenceKind = 'csv-fit' | 'parameter-sweep' | 'fft-spectrum';
export interface ExperimentDocumentV1 {
  readonly schemaVersion: '1.0'|'1.1';
  /** Historical input provenance only, never inherited validation of sweep results. */
  readonly sourceIntent?:IntentEvidenceDocumentV1;
  readonly id: string;
  readonly title: string;
  readonly createdAt: string;
  readonly evidenceKind: ExperimentEvidenceKind;
  readonly modelId: string;
  readonly evidenceJson: string;
  readonly evidenceSha256: string;
  readonly inputSha256: string;
}
const fields = ['schemaVersion','id','title','createdAt','evidenceKind','modelId','evidenceJson','evidenceSha256','inputSha256'];
function plain(value:unknown): value is Record<string,unknown> {
  return value!==null&&typeof value==='object'&&!Array.isArray(value)&&
    (Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);
}
function validText(value:unknown,max:number):value is string {
  return typeof value==='string'&&value.length<=max&&!!value.trim();
}
function validId(value:unknown):value is string {
  return typeof value==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(value);
}
function validHash(value:unknown):value is string {
  return typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
}
function boundedEvidence(text:unknown):text is string {
  return typeof text==='string'&&text.length<=EXPERIMENT_EVIDENCE_MAX_BYTES&&
    new TextEncoder().encode(text).byteLength<=EXPERIMENT_EVIDENCE_MAX_BYTES;
}
export function parseExperimentDocument(raw:unknown):ExperimentDocumentV1 {
  if(!plain(raw)||!fields.every(key=>Object.hasOwn(raw,key))||
    (raw.schemaVersion!=='1.0'&&raw.schemaVersion!=='1.1')||
    Object.keys(raw).length!==fields.length+(raw.schemaVersion==='1.1'?1:0)||
    (raw.schemaVersion==='1.1'?!Object.hasOwn(raw,'sourceIntent')||raw.evidenceKind!=='parameter-sweep':Object.hasOwn(raw,'sourceIntent'))||!validId(raw.id)||!validText(raw.title,160)||!validText(raw.createdAt,40)||
    !Number.isFinite(Date.parse(raw.createdAt))||new Date(raw.createdAt).toISOString()!==raw.createdAt||
    (raw.evidenceKind!=='csv-fit'&&raw.evidenceKind!=='parameter-sweep'&&raw.evidenceKind!=='fft-spectrum')||!validText(raw.modelId,128)||
    (raw.evidenceKind==='csv-fit'?raw.modelId!==CSV_EXPERIMENT_MODEL_ID:!validId(raw.modelId))||
    !boundedEvidence(raw.evidenceJson)||!validHash(raw.evidenceSha256)||!validHash(raw.inputSha256))
    throw new Error('Invalid or oversized experiment document.');
  const sourceIntent=raw.schemaVersion==='1.1'?parseIntentEvidenceDocument(raw.sourceIntent):undefined;
  if(sourceIntent&&sourceIntent.modelId!==raw.modelId)throw Error('AI source model identity mismatch.');
  return {schemaVersion:raw.schemaVersion,id:raw.id,title:raw.title,createdAt:raw.createdAt,
    evidenceKind:raw.evidenceKind,modelId:raw.modelId,evidenceJson:raw.evidenceJson,
    evidenceSha256:raw.evidenceSha256,inputSha256:raw.inputSha256,...(sourceIntent?{sourceIntent}:{})};
}

async function sha256(text:string):Promise<string> {
  if(!globalThis.crypto?.subtle)throw new Error('SHA-256 requires a secure browser context.');
  const bytes=new TextEncoder().encode(text);
  const digest=await globalThis.crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),value=>value.toString(16).padStart(2,'0')).join('');
}

/** Hash exact raw CSV characters as UTF-8. For a simulation, hash its explicit
 * input configuration with sorted parameter keys; runtime duration is excluded. */
function evidenceIdentity(evidence:unknown):{kind:ExperimentEvidenceKind;modelId:string;input:string} {
  if(!plain(evidence)||evidence.schemaVersion!=='1.0')throw new Error('Unsupported experiment evidence.');
  if(evidence.kind==='csv-fit'){
    if(typeof evidence.rawCsv!=='string'||evidence.rawCsv.length>1_000_000||!plain(evidence.source)||
      !plain(evidence.selection)||!plain(evidence.fit))throw new Error('Invalid CSV evidence envelope.');
    return {kind:'csv-fit',modelId:CSV_EXPERIMENT_MODEL_ID,input:evidence.rawCsv};
  }
  if(evidence.kind==='fft-spectrum'){
    const input=evidence.input;
    if(evidence.source!=='simulation-telemetry'||evidence.algorithmVersion!=='calibrated-fft-1'||!plain(input)||
      !validId(input.modelId)||!validText(input.modelVersion,128)||!validText(input.channel,128)||
      !Array.isArray(input.samples)||input.samples.length<8||input.samples.length>8192||
      !input.samples.every(s=>plain(s)&&Object.keys(s).length===2&&typeof s.t==='number'&&Number.isFinite(s.t)&&s.t>=0&&typeof s.value==='number'&&Number.isFinite(s.value))||
      !Array.isArray(input.parameterRuns)||input.parameterRuns.length>input.samples.length||
      !input.parameterRuns.every(run=>plain(run)&&Number.isSafeInteger(run.startIndex)&&plain(run.params))||
      !plain(evidence.spectrum))throw new Error('Invalid FFT evidence envelope.');
    // Canonical input field order, including the original sequence and settings.
    return {kind:'fft-spectrum',modelId:input.modelId,input:JSON.stringify({
      modelId:input.modelId,modelVersion:input.modelVersion,channel:input.channel,unit:input.unit,
      samples:input.samples.map(s=>({t:s.t,value:s.value})),window:input.window,removeDc:input.removeDc,configuration:input.configuration,
      parameterRuns:input.parameterRuns.map(run=>({startIndex:run.startIndex,params:Object.fromEntries(Object.entries(run.params).sort(([a],[b])=>a<b?-1:a>b?1:0))}))})};
  }
  if(evidence.source==='simulation'&&validId(evidence.modelId)&&validText(evidence.modelVersion,128)&&
    validText(evidence.paramKey,128)&&plain(evidence.baseParams)&&Array.isArray(evidence.requestedValues)&&
    evidence.requestedValues.length>=1&&evidence.requestedValues.length<=100&&
    evidence.requestedValues.every(value=>typeof value==='number'&&Number.isFinite(value))&&
    typeof evidence.requestedSteps==='number'&&Number.isSafeInteger(evidence.requestedSteps)&&
    evidence.requestedSteps>=1&&evidence.requestedSteps<=10000&&evidence.requestedSteps*evidence.requestedValues.length<=100000&&
    typeof evidence.dtSeconds==='number'&&Number.isFinite(evidence.dtSeconds)&&evidence.dtSeconds>0&&
    (evidence.metricKeys===null||(Array.isArray(evidence.metricKeys)&&evidence.metricKeys.length<=512&&evidence.metricKeys.every(key=>validText(key,128))))&&
    Array.isArray(evidence.points)&&evidence.points.length===evidence.requestedValues.length){
    const entries=Object.entries(evidence.baseParams);
    if(entries.length>512||entries.some(([key,value])=>!validText(key,128)||['__proto__','prototype','constructor'].includes(key)||
      !(typeof value==='boolean'||typeof value==='string'||(typeof value==='number'&&Number.isFinite(value)))))
      throw new Error('Invalid experiment input parameters.');
    const baseParams=Object.fromEntries(entries.sort(([a],[b])=>a<b?-1:a>b?1:0));
    return {kind:'parameter-sweep',modelId:evidence.modelId,input:JSON.stringify({
      modelId:evidence.modelId,modelVersion:evidence.modelVersion,paramKey:evidence.paramKey,
      baseParams,requestedValues:evidence.requestedValues,requestedSteps:evidence.requestedSteps,
      dtSeconds:evidence.dtSeconds,metricKeys:evidence.metricKeys})};
  }
  throw new Error('Invalid parameter sweep evidence envelope.');
}

/** Bind the entire historical source envelope to the input digest. A linked
 * asset is self-contained; no second record or current scene is needed on restore.
 * The app validator checks strict historical intent structure, not physics replay. */
async function linkedInput(input:string,evidence:unknown,source:IntentEvidenceDocumentV1|undefined,validate?:IntentEvidenceValidator):Promise<string>{
  if(!source)return input;
  if(!validate)throw Error('AI source validator is required.');
  const doc=await readIntentEvidenceDocument(source,validate);
  const raw:unknown=JSON.parse(doc.evidenceJson);
  if(!plain(raw)||!plain(raw.record)||!plain(raw.record.scene)||!plain(raw.record.scene.params)||
    !plain(evidence)||!plain(evidence.baseParams)||evidence.modelId!==doc.modelId||
    evidence.modelVersion!==doc.modelVersion||raw.record.scene.modelId!==doc.modelId||
    raw.record.modelVersion!==doc.modelVersion||
    Object.keys(raw.record.scene.params).length!==Object.keys(evidence.baseParams).length)
    throw Error('AI source and sweep input identity mismatch.');
  const base=evidence.baseParams;
  if(Object.entries(raw.record.scene.params).some(([key,value])=>!Object.hasOwn(base,key)||base[key]!==value))
    throw Error('AI source and sweep baseline parameters mismatch.');
  return JSON.stringify({input,sourceIntent:doc});
}
export async function createExperimentDocument(identity:{id:string;title:string;createdAt:string},evidence:unknown,
  sourceIntent?:IntentEvidenceDocumentV1,validate?:IntentEvidenceValidator):Promise<ExperimentDocumentV1>{
  const evidenceJson=JSON.stringify(evidence);
  if(!boundedEvidence(evidenceJson))throw new Error('Experiment evidence exceeds 2 MiB storage limit.');
  const parsed:unknown=JSON.parse(evidenceJson),meta=evidenceIdentity(parsed);
  const source=sourceIntent?parseIntentEvidenceDocument(sourceIntent):undefined;
  if(source&&meta.kind!=='parameter-sweep')throw Error('AI source only applies to parameter sweeps.');
  const input=await linkedInput(meta.input,parsed,source,validate);
  return parseExperimentDocument({schemaVersion:source?'1.1':'1.0',...identity,evidenceKind:meta.kind,modelId:meta.modelId,
    evidenceJson,evidenceSha256:await sha256(evidenceJson),inputSha256:await sha256(input),...(source?{sourceIntent:source}:{})});
}

export async function readExperimentEvidence(raw:unknown,validate?:IntentEvidenceValidator):Promise<unknown>{
  const doc=parseExperimentDocument(raw);
  if(await sha256(doc.evidenceJson)!==doc.evidenceSha256)throw new Error('Experiment evidence SHA-256 mismatch.');
  const evidence:unknown=JSON.parse(doc.evidenceJson);
  const meta=evidenceIdentity(evidence);
  if(meta.kind!==doc.evidenceKind||meta.modelId!==doc.modelId||await sha256(await linkedInput(meta.input,evidence,doc.sourceIntent,validate))!==doc.inputSha256)
    throw new Error('Experiment input identity or SHA-256 mismatch.');
  return evidence;
}
