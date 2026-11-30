import {auditSceneHeadless,verifyModelIntent,type SceneAuditResult,type IntentVerificationResult} from '@physforge/ai-copilot';
export type AiAuditRequest={id:number;kind:'scene';candidate:unknown}|{id:number;kind:'intent';intent:unknown};
export type AiAuditResponse={id:number;ok:true;kind:'scene';result:SceneAuditResult}|{id:number;ok:true;kind:'intent';result:IntentVerificationResult}|{id:number;ok:false;error:string};
self.onmessage=async(event:MessageEvent<AiAuditRequest>)=>{
  const req=event.data;
  try{
    const response:AiAuditResponse=req.kind==='scene'
      ?{id:req.id,ok:true,kind:'scene',result:await auditSceneHeadless(req.candidate,{steps:30,dt:.02})}
      :{id:req.id,ok:true,kind:'intent',result:await verifyModelIntent(req.intent)};
    self.postMessage(response);
  }catch{
    // No raw provider errors, credentials or stack traces cross this boundary.
    self.postMessage({id:req.id,ok:false,error:'物理 Worker 执行失败。'} satisfies AiAuditResponse);
  }
};
