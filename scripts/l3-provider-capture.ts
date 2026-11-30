import {createHash} from 'node:crypto';
import {ByokClientError,requestByokIntentProposal,reviewIntentProposal,validateByokConfig,type ByokConfig,type IntentProposal} from '../packages/ai-copilot/src/index.js';

export const L3_CAPTURE_SHA256='902fc6f177b97391c0752032b22e2b619189c3c5d6afab613cf25303861b212c';
export const L3_CAPTURE_BATCH_LIMIT=6;
type PublicCase={id:string;prompt:string};
export function selectFrozenL3Prompts(bytes:Uint8Array,ids:readonly string[]):PublicCase[]{
  if(createHash('sha256').update(bytes).digest('hex')!==L3_CAPTURE_SHA256)throw Error('Frozen L3 SHA-256 mismatch.');
  if(ids.length<1||ids.length>L3_CAPTURE_BATCH_LIMIT||new Set(ids).size!==ids.length)throw Error('Select 1–6 distinct frozen case IDs.');
  const suite=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)) as {cases:PublicCase[]};
  if(suite.cases.length!==36||new Set(suite.cases.map(c=>c.id)).size!==36)throw Error('Unexpected frozen case inventory.');
  return ids.map(id=>{
    const found=suite.cases.find(c=>c.id===id);
    if(!found||typeof found.prompt!=='string'||!found.prompt.trim()||found.prompt.length>6000)throw Error('Unknown or invalid frozen case ID.');
    // Only the original public prompt is sent; no oracle answer or added conditions.
    return {id:found.id,prompt:found.prompt};
  });
}
function redact(text:string,config:ByokConfig):string{
  let result=text;
  for(const value of [config.apiKey.trim(),config.baseUrl.trim(),config.model.trim()]){
    if(value)result=result.split(value).join('[redacted]');
  }
  return result.replace(/https?:\/\/[^\s"'<>]+/gi,'[redacted-url]')
    .replace(/(?:sk|pk|ghp|gho|ghu|ghs|github_pat)[_-][A-Za-z0-9_-]{12,}/gi,'[redacted-token]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi,'[redacted-token]').slice(0,400);
}
function sanitizedProposal(p:IntentProposal,config:ByokConfig){
  if(p.status==='candidate')return {schemaVersion:p.schemaVersion,status:p.status,kind:p.kind,
    quantities:Object.fromEntries(Object.entries(p.quantities).map(([key,q])=>[key,{value:q.value,unit:redact(q.unit,config)}])),
    unresolved:p.unresolved.map(s=>redact(s,config))};
  if(p.status==='ambiguous')return {schemaVersion:p.schemaVersion,status:p.status,reason:redact(p.reason,config),
    options:p.options.map(o=>({kind:o.kind,reason:redact(o.reason,config)}))};
  return {schemaVersion:p.schemaVersion,status:p.status,reason:redact(p.reason,config)};
}
export type L3CaptureRecord={
  schemaVersion:'1.0';caseId:string;startedAt:string;completedAt:string;
  status:'captured'|'request-failed'|'cancelled';
  proposal:ReturnType<typeof sanitizedProposal>|null;
  localReview:readonly string[];failureCode:string|null;formalAdmission:false;
};
export async function captureFrozenL3ProviderBatch(config:ByokConfig,bytes:Uint8Array,ids:readonly string[],
  onRecord:(record:L3CaptureRecord)=>void|Promise<void>,signal?:AbortSignal){
  const selected=selectFrozenL3Prompts(bytes,ids);
  validateByokConfig(config);
  let attempted=0,captured=0;
  for(const item of selected){
    if(signal?.aborted)break;
    const startedAt=new Date().toISOString();attempted++;
    let record:L3CaptureRecord;
    try{
      const proposal=await requestByokIntentProposal(config,item.prompt,signal);
      if(signal?.aborted)throw new ByokClientError('CANCELLED','Cancelled.');
      const localReview=proposal.status==='candidate'?reviewIntentProposal(proposal).map(s=>redact(s,config)):[];
      record={schemaVersion:'1.0',caseId:item.id,startedAt,completedAt:new Date().toISOString(),status:'captured',
        proposal:sanitizedProposal(proposal,config),localReview,failureCode:null,formalAdmission:false};
      captured++;
    }catch(error){
      const cancelled=signal?.aborted||(error instanceof ByokClientError&&error.code==='CANCELLED');
      record={schemaVersion:'1.0',caseId:item.id,startedAt,completedAt:new Date().toISOString(),status:cancelled?'cancelled':'request-failed',
        proposal:null,localReview:[],failureCode:cancelled?'CANCELLED':error instanceof ByokClientError?error.code:'UNEXPECTED',formalAdmission:false};
    }
    await onRecord(record);
    // Fail closed on a request failure: no automatic retries or further spend.
    if(record.status!=='captured'||signal?.aborted)break;
  }
  return {attempted,captured,selected:ids.length,cancelled:signal?.aborted===true,
    scope:'sanitized-configured-provider-capture-only',formalAdmission:false as const,semanticReviewRequired:true as const};
}
