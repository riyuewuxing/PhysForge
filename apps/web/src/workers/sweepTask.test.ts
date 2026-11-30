import { afterEach, describe, expect, it, vi } from 'vitest';
import { SweepTaskController, type SweepTaskState, type SweepWorkerPort } from './sweepTask.js';
import type { SweepWorkerRequest, SweepWorkerResponse } from './sweep.worker.js';
import type { ParameterSweepResult } from '@physforge/analysis-lab/sweep';

class FakeWorker implements SweepWorkerPort {
  onmessage: SweepWorkerPort['onmessage'] = null;
  onerror: SweepWorkerPort['onerror'] = null;
  onmessageerror: SweepWorkerPort['onmessageerror'] = null;
  request?: SweepWorkerRequest;
  terminate=vi.fn();
  postMessage(request:SweepWorkerRequest){this.request=request;}
}
const spec={paramKey:'x',values:[1],steps:30,dt:.01};
function result():ParameterSweepResult{
  return {schemaVersion:'1.0',source:'simulation',modelId:'model',modelVersion:'1.0.0',
    paramKey:'x',paramUnit:'m',requestedValues:[1],baseParams:{x:1},requestedSteps:30,dtSeconds:.01,metricKeys:null,
    points:[{paramValue:1,params:{x:1},timeSemantics:'evolving',completedSteps:30,finalTime:.3,halted:false,
      finalObservables:{v:2},maxObservables:{v:2},minObservables:{v:0},observableUnits:{v:'m/s'},eventCount:0}],durationMs:1};
}
function message(data:SweepWorkerResponse){return new MessageEvent<SweepWorkerResponse>('message',{data});}
describe('sweep task ownership',()=>{
  afterEach(()=>vi.useRealTimers());
  it('terminates cancelled work, ignores queued stale callbacks, and publishes only the current task',()=>{
    const workers:FakeWorker[]=[], states:SweepTaskState[]=[];
    const controller=new SweepTaskController(()=>{const w=new FakeWorker();workers.push(w);return w;},s=>states.push(s));
    controller.start('model',spec);
    const first=workers[0]!, callback=first.onmessage!, firstId=first.request!.requestId;
    controller.cancel();
    expect(first.terminate).toHaveBeenCalledOnce();
    expect(states.at(-1)?.status).toBe('cancelled');
    controller.start('model',spec);
    callback(message({requestId:firstId,ok:true,result:result()}));
    expect(states.at(-1)?.status).toBe('running');
    const second=workers[1]!;
    second.onmessage!(message({requestId:second.request!.requestId,ok:true,result:result()}));
    expect(states.at(-1)).toEqual({status:'success',result:result()});
    expect(second.terminate).toHaveBeenCalledOnce();
    controller.dispose();
  });
  it('fails on mismatched worker evidence without accepting a false result',()=>{
    const worker=new FakeWorker(),states:SweepTaskState[]=[];
    const controller=new SweepTaskController(()=>worker,s=>states.push(s));
    controller.start('model',spec);
    worker.onmessage!(message({requestId:worker.request!.requestId,ok:true,result:{...result(),modelId:'other'}}));
    expect(states.at(-1)?.status).toBe('error');
    expect(worker.terminate).toHaveBeenCalledOnce();
  });
  it('uses Worker replay with bounded original inputs rather than accepting stored output',()=>{
    const w=new FakeWorker(),states:SweepTaskState[]=[];
    const controller=new SweepTaskController(()=>w,s=>states.push(s));
    controller.replay({...result(),requestedSteps:1000000});
    expect(states.at(-1)?.status).toBe('error');
    expect(w.request).toBeUndefined();
    const evidence=result();
    controller.replay(evidence);
    expect(states.at(-1)?.status).toBe('running');
    expect(w.request?.replayEvidence).toEqual(evidence);
    expect(w.request?.spec.baseParams).toEqual(evidence.baseParams);
    w.onmessage!(message({requestId:w.request!.requestId,ok:false,error:'Saved sweep differs'}));
    expect(states.at(-1)).toEqual({status:'error',error:'Saved sweep differs'});
    expect(w.terminate).toHaveBeenCalledOnce();
  });
  it('enforces timeout and clears timer on cancellation and disposal',()=>{
    vi.useFakeTimers();
    const workers:FakeWorker[]=[],states:SweepTaskState[]=[];
    const controller=new SweepTaskController(()=>{const w=new FakeWorker();workers.push(w);return w;},s=>states.push(s),100);
    controller.start('model',spec);
    vi.advanceTimersByTime(100);
    expect(states.at(-1)?.status).toBe('error');
    expect(workers[0]!.terminate).toHaveBeenCalledOnce();
    controller.start('model',spec);
    controller.cancel();
    vi.advanceTimersByTime(1000);
    expect(states.at(-1)?.status).toBe('cancelled');
    controller.start('model',spec);
    const previousCount=states.length;
    controller.dispose();
    vi.advanceTimersByTime(1000);
    expect(states).toHaveLength(previousCount);
    expect(workers[2]!.terminate).toHaveBeenCalledOnce();
  });
  it('surfaces worker construction or transport errors without a main-thread fallback',()=>{
    const states:SweepTaskState[]=[];
    const controller=new SweepTaskController(()=>{throw Error('worker unavailable');},s=>states.push(s));
    controller.start('model',spec);
    expect(states.at(-1)).toEqual({status:'error',error:'worker unavailable'});
    const worker=new FakeWorker();
    const broken=new SweepTaskController(()=>worker,s=>states.push(s));
    broken.start('model',spec);
    worker.onmessageerror!(new MessageEvent('messageerror'));
    expect(states.at(-1)?.status).toBe('error');
    expect(worker.terminate).toHaveBeenCalledOnce();
  });
});
