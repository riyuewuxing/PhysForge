import { readSweepReplaySpec, type ParameterSweepResult, type ParameterSweepSpec } from '@physforge/analysis-lab/sweep';
import type { ParamRecord } from '@physforge/sim-sdk';
import type { SweepWorkerRequest, SweepWorkerResponse } from './sweep.worker.js';

export type SweepTaskState =
  | { status: 'idle' | 'running' | 'cancelled' }
  | { status: 'success'; result: ParameterSweepResult }
  | { status: 'error'; error: string };

export interface SweepWorkerPort {
  onmessage: ((ev: MessageEvent<SweepWorkerResponse>) => void) | null;
  onerror: ((ev: ErrorEvent) => void) | null;
  onmessageerror: ((ev: MessageEvent) => void) | null;
  postMessage(request: SweepWorkerRequest): void;
  terminate(): void;
}

/** One owned Worker per task. Cancellation, errors and timeouts never fall back
 * to expensive synchronous computation on the UI thread. */
export class SweepTaskController {
  private sequence = 0;
  private active: { worker: SweepWorkerPort; timer?: ReturnType<typeof setTimeout> } | null = null;
  constructor(private readonly makeWorker: () => SweepWorkerPort,
    private readonly publish: (state: SweepTaskState) => void, private readonly timeoutMs = 30000) {}

  private stop() {
    const task = this.active;
    this.active = null;
    if (!task) return;
    clearTimeout(task.timer);
    task.worker.onmessage = null;
    task.worker.onerror = null;
    task.worker.onmessageerror = null;
    task.worker.terminate();
  }
  reset() { this.stop(); this.publish({status:'idle'}); }
  cancel() { if (this.active) { this.stop(); this.publish({status:'cancelled'}); } }
  dispose() { this.stop(); }

  replay(raw:unknown){
    try{
      const {modelId,spec}=readSweepReplaySpec(raw);
      this.start(modelId,spec,raw);
    }catch(error){
      this.stop();
      this.publish({status:'error',error:error instanceof Error?error.message:String(error)});
    }
  }
  start(modelId: string, spec: ParameterSweepSpec<ParamRecord>, replayEvidence?:unknown) {
    this.stop();
    const requestId = ++this.sequence;
    this.publish({status:'running'});
    try {
      const worker = this.makeWorker();
      const task: NonNullable<SweepTaskController['active']> = {worker};
      this.active = task;
      const finish = (state: SweepTaskState) => {
        if (this.active !== task) return;
        this.stop();
        this.publish(state);
      };
      worker.onmessage = ev => {
        if (this.active !== task || ev.data?.requestId !== requestId) return;
        const result = ev.data.result;
        if (!ev.data.ok) finish({status:'error',error:ev.data.error ?? 'Worker scan failed.'});
        else if (!result || result.schemaVersion !== '1.0' || result.modelId !== modelId ||
            result.paramKey !== spec.paramKey || result.requestedSteps !== spec.steps || result.dtSeconds !== spec.dt ||
            !Array.isArray(result.points) || result.points.length !== spec.values.length ||
            !result.points.every((p,i)=>p.paramValue===spec.values[i]))
          finish({status:'error',error:'Worker response does not match the requested experiment.'});
        else finish({status:'success',result});
      };
      worker.onerror = event => finish({status:'error',error:event.message || 'Worker execution failed.'});
      worker.onmessageerror = () => finish({status:'error',error:'Worker response could not be decoded.'});
      task.timer = setTimeout(() => finish({status:'error',error:'扫描超时，Worker 已终止。'}),this.timeoutMs);
      worker.postMessage({requestId,modelId,spec,...(replayEvidence!==undefined?{replayEvidence}:{})});
    } catch (err) {
      this.stop();
      this.publish({status:'error',error:err instanceof Error ? err.message : String(err)});
    }
  }
}
