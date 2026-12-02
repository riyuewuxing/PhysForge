import { runParameterSweep, replayParameterSweep, type ParameterSweepSpec } from '@physforge/analysis-lab/sweep';
import { loadSimulationById } from '@physforge/simulations/catalog';
import type { ParamRecord } from '@physforge/sim-sdk';

export interface SweepWorkerRequest {
  readonly requestId: number;
  readonly modelId: string;
  readonly spec: ParameterSweepSpec<ParamRecord>;
  readonly replayEvidence?: unknown;
}

export interface SweepWorkerResponse {
  readonly requestId: number;
  readonly ok: boolean;
  readonly result?: ReturnType<typeof runParameterSweep>;
  readonly error?: string;
}

self.onmessage = async (ev: MessageEvent<SweepWorkerRequest>) => {
  const { requestId, modelId, spec, replayEvidence } = ev.data;
  try {
    const plugin = await loadSimulationById(modelId);
    if (!plugin) {
      throw new Error(`Simulation plugin "${modelId}" not found in worker.`);
    }
    const result = replayEvidence === undefined ? runParameterSweep(plugin, spec) : replayParameterSweep(plugin,replayEvidence);
    const msg: SweepWorkerResponse = { requestId, ok: true, result };
    self.postMessage(msg);
  } catch (err) {
    const msg: SweepWorkerResponse = {
      requestId,
      ok: false,
      error: err instanceof Error ? err.message : String(err)
    };
    self.postMessage(msg);
  }
};
