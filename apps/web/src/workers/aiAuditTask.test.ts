import {describe,it,expect,vi,afterEach} from 'vitest';
import {runAiAuditTask,type AiAuditWorkerPort} from './aiAuditTask.js';
import type {AiAuditRequest,AiAuditResponse} from './aiAudit.worker.js';
class Fake implements AiAuditWorkerPort{
  onmessage:AiAuditWorkerPort['onmessage']=null;onerror:AiAuditWorkerPort['onerror']=null;onmessageerror:AiAuditWorkerPort['onmessageerror']=null;
  request?:AiAuditRequest;terminate=vi.fn();postMessage(r:AiAuditRequest){this.request=r;}
}
describe('owned AI audit worker',()=>{
  afterEach(()=>vi.useRealTimers());
  it('terminates immediately on cancellation and ignores stale messages',async()=>{
    const c=new AbortController(),worker=new Fake();
    const p=runAiAuditTask({kind:'scene',candidate:{}},c.signal,()=>worker);
    const callback=worker.onmessage!;
    c.abort();
    await expect(p).rejects.toThrow('取消');
    expect(worker.terminate).toHaveBeenCalledOnce();
    callback(new MessageEvent<AiAuditResponse>('message',{data:{id:worker.request!.id,ok:false,error:'late'}}));
    expect(worker.terminate).toHaveBeenCalledOnce();
  });
  it('uses a real deadline and never falls back to the main thread',async()=>{
    vi.useFakeTimers();
    const w=new Fake(),p=runAiAuditTask({kind:'intent',intent:{}},new AbortController().signal,()=>w,100);
    const rejected=expect(p).rejects.toThrow('终止');
    vi.advanceTimersByTime(100);await rejected;expect(w.terminate).toHaveBeenCalledOnce();
  });
});
