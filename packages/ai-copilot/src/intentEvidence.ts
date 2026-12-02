import {compileModelIntent,type ModelIntent} from './modelIntent.js';
import type {IntentVerificationResult} from './intentVerifier.js';
import {parseUniqueJson} from './uniqueJson.js';

export const MAX_INTENT_EVIDENCE_BYTES=256*1024;
export interface ImportedIntentEvidence{
  readonly intent:ModelIntent;
  readonly modelVersion:string;
  readonly modelId:string;
  /** Opaque untrusted historical snapshot; never treated as a new verification. */
  readonly canonicalRecord:string;
}
function canonical(value:unknown):string{
  let nodes=0;
  const visit=(v:unknown,depth:number):string=>{
    if(++nodes>20000||depth>32)throw Error('证据结构超出预算。');
    if(v===null||typeof v==='string'||typeof v==='boolean')return JSON.stringify(v);
    if(typeof v==='number'&&Number.isFinite(v))return JSON.stringify(v);
    if(Array.isArray(v))return '['+v.map(x=>visit(x,depth+1)).join(',')+']';
    if(v&&typeof v==='object'){
      const r=v as Record<string,unknown>;
      return '{'+Object.keys(r).sort().map(k=>JSON.stringify(k)+':'+visit(r[k],depth+1)).join(',')+'}';
    }
    throw Error('证据含非法值。');
  };
  return visit(value,0);
}
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
/** Parse only a previously exported record, not a new certificate.
 * User confirmation and fresh physical verification are required separately. */
export function readIntentEvidence(text:string):ImportedIntentEvidence{
  if(text.length>MAX_INTENT_EVIDENCE_BYTES||new TextEncoder().encode(text).length>MAX_INTENT_EVIDENCE_BYTES)
    throw Error('证据文件超过 256 KiB。');
  let envelope:unknown;
  try{envelope=parseUniqueJson(text);}catch(err){if(err instanceof SyntaxError)throw Error('证据文件不是有效 JSON。');throw err;}
  if(!object(envelope)||Object.keys(envelope).length!==3||envelope.kind!=='controlled-intent-verification'||envelope.schemaVersion!=='1.0'||!object(envelope.record))
    throw Error('不支持的证据文件格式。');
  const record=envelope.record;
  if(record.schemaVersion!=='1.0'||record.status!=='verified'||!object(record.compiled)||
    typeof record.modelVersion!=='string'||!record.modelVersion||record.modelVersion.length>128)
    throw Error('证据缺少原始通过记录或模型版本。');
  const canonicalRecord=canonical(record);
  let intent:ModelIntent,modelId:string;
  try{const compiled=compileModelIntent(record.compiled.intent);intent=compiled.intent;modelId=compiled.scene.modelId;}catch{throw Error('证据中的物理条件非法或不受支持。');}
  return {intent,modelId,modelVersion:record.modelVersion,canonicalRecord};
}
/** A matching snapshot is reproducible, not authenticated: the old file may
 * have been created by anyone. Only the fresh result can be applied. */
export function compareIntentReplay(evidence:ImportedIntentEvidence,fresh:IntentVerificationResult):{matched:boolean;reason:string}{
  if(fresh.status!=='verified'||!fresh.compiled||!fresh.scene)
    return {matched:false,reason:'当前独立物理验证未通过。'};
  if(fresh.modelVersion!==evidence.modelVersion)
    return {matched:false,reason:'模型版本已变化，不能重放原证据；请放弃历史比对并重新确认。'};
  // Use the JSON representation of the solver output, exactly as exported.
  if(canonical(JSON.parse(JSON.stringify(fresh)))!==evidence.canonicalRecord)
    return {matched:false,reason:'当前复算与历史证据不一致，不能认证重放；请放弃历史比对并重新确认。'};
  return {matched:true,reason:'当前独立复算与历史记录一致（不证明文件来源）。'};
}
export function exportIntentEvidence(result:IntentVerificationResult):string{
  if(result.status!=='verified'||!result.compiled||!result.scene||!result.modelVersion)
    throw Error('只有通过的当前验证可导出。');
  const text=JSON.stringify({kind:'controlled-intent-verification',schemaVersion:'1.0',record:result},null,2);
  if(new TextEncoder().encode(text).length>MAX_INTENT_EVIDENCE_BYTES)throw Error('验证记录超过导出预算。');
  return text;
}
