/** Immutable historical verification evidence, not an authenticated certificate.
 * No engine or provider is executed in the storage layer. */
export const INTENT_EVIDENCE_DOCUMENT_MAX_BYTES=256*1024;
export interface IntentEvidenceDocumentV1{
  readonly schemaVersion:'1.0';readonly id:string;readonly title:string;readonly createdAt:string;
  readonly modelId:string;readonly modelVersion:string;readonly evidenceJson:string;readonly evidenceSha256:string;
}
export interface IntentEvidenceIdentity{readonly modelId:string;readonly modelVersion:string}
export type IntentEvidenceValidator=(text:string)=>Promise<IntentEvidenceIdentity>|IntentEvidenceIdentity;
const fields=['schemaVersion','id','title','createdAt','modelId','modelVersion','evidenceJson','evidenceSha256'];
const plain=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)&&
  (Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(v);
const text=(v:unknown,max:number):v is string=>typeof v==='string'&&v.length<=max&&!!v.trim();
const bounded=(v:unknown):v is string=>typeof v==='string'&&v.length<=INTENT_EVIDENCE_DOCUMENT_MAX_BYTES&&new TextEncoder().encode(v).byteLength<=INTENT_EVIDENCE_DOCUMENT_MAX_BYTES;
export function parseIntentEvidenceDocument(raw:unknown):IntentEvidenceDocumentV1{
  if(!plain(raw)||Object.keys(raw).length!==fields.length||!fields.every(k=>Object.hasOwn(raw,k))||
    raw.schemaVersion!=='1.0'||!id(raw.id)||!text(raw.title,160)||!text(raw.createdAt,40)||
    !Number.isFinite(Date.parse(raw.createdAt))||new Date(raw.createdAt).toISOString()!==raw.createdAt||
    !id(raw.modelId)||!text(raw.modelVersion,128)||!bounded(raw.evidenceJson)||
    typeof raw.evidenceSha256!=='string'||!/^[a-f0-9]{64}$/.test(raw.evidenceSha256))throw Error('Invalid or oversized AI evidence document.');
  return {schemaVersion:'1.0',id:raw.id,title:raw.title,createdAt:raw.createdAt,modelId:raw.modelId,
    modelVersion:raw.modelVersion,evidenceJson:raw.evidenceJson,evidenceSha256:raw.evidenceSha256};
}
async function digest(value:string):Promise<string>{
  if(!globalThis.crypto?.subtle)throw Error('SHA-256 requires a secure browser context.');
  const result=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
  return Array.from(new Uint8Array(result),n=>n.toString(16).padStart(2,'0')).join('');
}
export async function createIntentEvidenceDocument(identity:{id:string;title:string;createdAt:string},
  evidenceJson:string,validate:IntentEvidenceValidator):Promise<IntentEvidenceDocumentV1>{
  if(!bounded(evidenceJson))throw Error('AI evidence exceeds 256 KiB.');
  const meta=await validate(evidenceJson);
  return parseIntentEvidenceDocument({schemaVersion:'1.0',...identity,modelId:meta.modelId,modelVersion:meta.modelVersion,
    evidenceJson,evidenceSha256:await digest(evidenceJson)});
}
export async function readIntentEvidenceDocument(raw:unknown,validate:IntentEvidenceValidator):Promise<IntentEvidenceDocumentV1>{
  const doc=parseIntentEvidenceDocument(raw);
  if(await digest(doc.evidenceJson)!==doc.evidenceSha256)throw Error('AI evidence SHA-256 mismatch.');
  const meta=await validate(doc.evidenceJson);
  if(meta.modelId!==doc.modelId||meta.modelVersion!==doc.modelVersion)throw Error('AI evidence model identity mismatch.');
  return doc;
}
