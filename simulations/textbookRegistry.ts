import type { ParamRecord, SimulationPlugin } from '@physforge/sim-sdk';
import { apparentWeightPlugin } from './tb-b1-apparent-weight/plugin.js';
import { kinematicsGraphsPlugin } from './tb-b1-kinematics-graphs/plugin.js';
import { freeFallPlugin } from './tb-b1-free-fall/plugin.js';
import { hookeSpringPlugin } from './tb-b1-hooke-spring/plugin.js';
import { frictionTransitionPlugin } from './tb-b1-friction-transition/plugin.js';
import { forceCompositionPlugin } from './tb-b1-force-composition/plugin.js';
import { galileoInclinePlugin } from './tb-b1-galileo-incline/plugin.js';

type AnyPlugin = SimulationPlugin<ParamRecord, unknown>;

function erasePluginType<TParams extends ParamRecord, TState>(
  plugin: SimulationPlugin<TParams, TState>
): AnyPlugin {
  return plugin as unknown as AnyPlugin;
}

/**
 * 同步新课专用完整插件注册子表（与 textbookCatalog.ts 严格 1:1 对齐，供 registry.ts 与全仓单测引用）。
 */
export const textbookPlugins: readonly AnyPlugin[] = [
  erasePluginType(apparentWeightPlugin),
  // [HYDROGEN-BATCH1-REGISTRY-SLOT] 反重力（氢气）在此下方依次追加插件实例
  erasePluginType(kinematicsGraphsPlugin),
  erasePluginType(freeFallPlugin),
  erasePluginType(hookeSpringPlugin),
  erasePluginType(frictionTransitionPlugin),
  erasePluginType(forceCompositionPlugin),
  erasePluginType(galileoInclinePlugin),
];
