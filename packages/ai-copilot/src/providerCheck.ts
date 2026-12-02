import {ByokClientError,requestByokIntentProposal,validateByokConfig,type ByokConfig,type ByokErrorCode} from './byokClient.js';
import type {IntentProposal} from './modelIntent.js';

/** A public, fixed synthetic problem. Never send the user's open draft. */
export const BYOK_CHECK_PROMPT='【PhysForge 自检 RC-1】理想线性电容初始电压为零，恒定电源电动势 12 V，电源内阻 1 Ω，与 9 Ω 电阻和 50 mF 电容串联；从零开始充电，目标时刻 500 ms。提取明确物理条件。';
const expected={emf:{value:12,unit:'V'},internalR:{value:1,unit:'Ω'},r1:{value:9,unit:'Ω'},capacitance:{value:50,unit:'mF'},time:{value:500,unit:'ms'}} as const;
export interface ProviderFixtureChecks{
  readonly candidate:boolean;readonly correctTemplate:boolean;readonly completeFields:boolean;
  readonly originalValues:boolean;readonly originalUnits:boolean;readonly noUnresolved:boolean;
}
export interface ProviderCheckReceipt{
  readonly schemaVersion:'1.0';readonly fixtureId:'rc-1';readonly startedAt:string;readonly completedAt:string;
  readonly provider:'DeepSeek'|'OpenAI'|'SiliconFlow'|'Gemini'|'custom';
  readonly requestLimit:1;readonly status:'matched'|'mismatch'|'request-failed';
  readonly checks:ProviderFixtureChecks|null;readonly failureCode:ByokErrorCode|null;
  readonly scope:'configured-endpoint-fixed-fixture-only';
}
export function evaluateProviderFixture(proposal:IntentProposal):ProviderFixtureChecks{
  if(proposal.status!=='candidate')return {candidate:false,correctTemplate:false,completeFields:false,originalValues:false,originalUnits:false,noUnresolved:false};
  const entries=Object.entries(expected),q=proposal.quantities;
  const completeFields=Object.keys(q).length===entries.length&&entries.every(([k])=>Object.hasOwn(q,k));
  return {candidate:true,correctTemplate:proposal.kind==='rc-charge',completeFields,
    originalValues:completeFields&&entries.every(([k,v])=>q[k]?.value===v.value),
    originalUnits:completeFields&&entries.every(([k,v])=>q[k]?.unit===v.unit),noUnresolved:proposal.unresolved.length===0};
}
function providerLabel(origin:string):ProviderCheckReceipt['provider']{
  return origin==='https://api.deepseek.com'?'DeepSeek':origin==='https://api.openai.com'?'OpenAI':
    origin==='https://api.siliconflow.cn'?'SiliconFlow':origin==='https://generativelanguage.googleapis.com'?'Gemini':'custom';
}
/** Explicit user action only. One extraction request, no refinement, no scene
 * changes, no receipt containing the URL, selected model, key, or response.
 * A receipt does not authenticate a provider or prove broader task accuracy. */
export async function runByokProviderCheck(config:ByokConfig,signal?:AbortSignal):Promise<ProviderCheckReceipt>{
  const provider=providerLabel(validateByokConfig(config).origin),startedAt=new Date().toISOString();
  const base={schemaVersion:'1.0' as const,fixtureId:'rc-1' as const,startedAt,provider,requestLimit:1 as const,
    scope:'configured-endpoint-fixed-fixture-only' as const};
  if(signal?.aborted)throw new ByokClientError('CANCELLED','请求已取消。');
  try{
    const proposal=await requestByokIntentProposal(config,BYOK_CHECK_PROMPT,signal);
    if(signal?.aborted)throw new ByokClientError('CANCELLED','请求已取消。');
    const checks=evaluateProviderFixture(proposal);
    return {...base,completedAt:new Date().toISOString(),status:Object.values(checks).every(Boolean)?'matched':'mismatch',checks,failureCode:null};
  }catch(err){
    if(signal?.aborted||(err instanceof ByokClientError&&err.code==='CANCELLED'))throw new ByokClientError('CANCELLED','请求已取消。');
    return {...base,completedAt:new Date().toISOString(),status:'request-failed',checks:null,
      failureCode:err instanceof ByokClientError?err.code:'INVALID_JSON'};
  }
}
