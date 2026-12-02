import type {AiAuditRequest,AiAuditResponse} from './aiAudit.worker.js';
import type {SceneAuditResult,IntentVerificationResult} from '@physforge/ai-copilot';

let sequence=0;
type Payload={kind:'scene';candidate:unknown}|{kind:'intent';intent:unknown};
export interface AiAuditWorkerPort{
  postMessage(message:AiAuditRequest):void;
  terminate():void;
  onmessage:((event:MessageEvent<AiAuditResponse>)=>void)|null;
  onerror:((event:ErrorEvent)=>void)|null;
  onmessageerror:((event:MessageEvent)=>void)|null;
}
const createWorker=()=>new Worker(new URL('./aiAudit.worker.ts',import.meta.url),{type:'module'});
/** Each audit owns a short-lived Worker; no synchronous fallback. */
export function runAiAuditTask(payload:Payload,signal:AbortSignal,
  makeWorker:()=>AiAuditWorkerPort=createWorker,timeoutMs=30000):Promise<SceneAuditResult|IntentVerificationResult>{
  return new Promise((resolve,reject)=>{
    if(signal.aborted){reject(Error('任务已取消。'));return;}
    let worker:AiAuditWorkerPort;
    try{worker=makeWorker();}catch{reject(Error('无法启动物理 Worker。'));return;}
    const id=++sequence;
    let done=false;
    let timer:ReturnType<typeof setTimeout>;
    const finish=(error:Error|null,result?:SceneAuditResult|IntentVerificationResult)=>{
      if(done)return;done=true;
      clearTimeout(timer);signal.removeEventListener('abort',abort);
      worker.onmessage=null;worker.onerror=null;worker.onmessageerror=null;worker.terminate();
      if(error)reject(error);else if(result)resolve(result);else reject(Error('Worker 返回缺失。'));
    };
    const abort=()=>finish(Error('任务已取消。'));
    signal.addEventListener('abort',abort,{once:true});
    timer=setTimeout(()=>finish(Error('物理验证超过 30 秒，Worker 已终止。')),timeoutMs);
    worker.onmessage=event=>{
      if(done||event.data?.id!==id)return;
      const data=event.data;
      if(!data.ok){finish(Error(data.error));return;}
      if(data.kind!==payload.kind){finish(Error('Worker 任务类型不匹配。'));return;}
      finish(null,data.result);
    };
    worker.onerror=()=>finish(Error('物理 Worker 发生错误。'));
    worker.onmessageerror=()=>finish(Error('物理 Worker 消息无效。'));
    if(signal.aborted){abort();return;}
    try{worker.postMessage({...payload,id});}catch{finish(Error('无法发送物理验证任务。'));}
  });
}
export async function auditSceneInWorker(candidate:unknown,signal:AbortSignal):Promise<SceneAuditResult>{
  const result=await runAiAuditTask({kind:'scene',candidate},signal);
  if(!('passed' in result))throw Error('审计协议不匹配。');
  return result;
}
export async function verifyIntentInWorker(intent:unknown,signal:AbortSignal):Promise<IntentVerificationResult>{
  const result=await runAiAuditTask({kind:'intent',intent},signal);
  if(!('status' in result))throw Error('验证协议不匹配。');
  return result;
}
