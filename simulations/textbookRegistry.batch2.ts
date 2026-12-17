import type { ParamRecord, SimulationPlugin } from '@physforge/sim-sdk';
import { electrostaticInductionPlugin } from './tb-b3-electrostatic-induction/plugin.js';
import { potentialWorkPlugin } from './tb-b3-potential-work/plugin.js';
import { meterConversionPlugin } from './tb-b3-meter-conversion/plugin.js';
import { closedCircuitPlugin } from './tb-b3-closed-circuit-ui/plugin.js';
import { oerstedFluxPlugin } from './tb-b3-oersted-flux/plugin.js';
import { ampereForcePlugin } from './tb-x2-ampere-force/plugin.js';
import { lenzLawPlugin } from './tb-x2-lenz-law/plugin.js';
import { selfInductancePlugin } from './tb-x2-self-inductance/plugin.js';
import { inductorCapacitorAcPlugin } from './tb-x2-inductor-capacitor-ac/plugin.js';
import { sensorsLabPlugin } from './tb-x2-sensors-lab/plugin.js';

type AnyPlugin = SimulationPlugin<ParamRecord, unknown>;

function erasePluginType<TParams extends ParamRecord, TState>(
  plugin: SimulationPlugin<TParams, TState>
): AnyPlugin {
  return plugin as unknown as AnyPlugin;
}

/**
 * Batch 2 电磁学同步新课完整插件注册子表。
 */
export const batch2Plugins: readonly AnyPlugin[] = [
  erasePluginType(electrostaticInductionPlugin),
  erasePluginType(potentialWorkPlugin),
  erasePluginType(meterConversionPlugin),
  erasePluginType(closedCircuitPlugin),
  erasePluginType(oerstedFluxPlugin),
  // [GEMINI-BATCH2B-REGISTRY-SLOT] 选必二 P24-P28 槽位
  erasePluginType(ampereForcePlugin),
  erasePluginType(lenzLawPlugin),
  erasePluginType(selfInductancePlugin),
  erasePluginType(inductorCapacitorAcPlugin),
  erasePluginType(sensorsLabPlugin),
];
