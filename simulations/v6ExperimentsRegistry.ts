import type { ParamRecord, SimulationPlugin } from '@physforge/sim-sdk';
import { juniorLeverBalancePlugin } from './junior-lever-balance/plugin.js';
import { juniorPulleySystemPlugin } from './junior-pulley-system/plugin.js';
import { juniorBuoyancyPlugin } from './junior-buoyancy-archimedes/plugin.js';
import { juniorLiquidPressurePlugin } from './junior-liquid-pressure/plugin.js';
import { juniorPlaneMirrorPlugin } from './junior-plane-mirror/plugin.js';
import { juniorSeriesParallelPlugin } from './junior-series-parallel/plugin.js';
import { juniorOhmsLawPlugin } from './junior-ohms-law/plugin.js';
import { compSpringDangleStickPlugin } from './comp-spring-dangle-stick/plugin.js';
import { compThreeBodyGravityPlugin } from './comp-three-body-gravity/plugin.js';

type AnyPlugin = SimulationPlugin<ParamRecord, unknown>;

function erasePluginType<TParams extends ParamRecord, TState>(
  plugin: SimulationPlugin<TParams, TState>
): AnyPlugin {
  return plugin as unknown as AnyPlugin;
}

export const v6ExperimentPlugins: readonly AnyPlugin[] = [
  erasePluginType(juniorLeverBalancePlugin),
  erasePluginType(juniorPulleySystemPlugin),
  erasePluginType(juniorBuoyancyPlugin),
  erasePluginType(juniorLiquidPressurePlugin),
  erasePluginType(juniorPlaneMirrorPlugin),
  erasePluginType(juniorSeriesParallelPlugin),
  erasePluginType(juniorOhmsLawPlugin),
  erasePluginType(compSpringDangleStickPlugin),
  erasePluginType(compThreeBodyGravityPlugin),
];
