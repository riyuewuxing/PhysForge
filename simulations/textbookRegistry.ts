import type { ParamRecord, SimulationPlugin } from '@physforge/sim-sdk';
import { apparentWeightPlugin } from './tb-b1-apparent-weight/plugin.js';
import { kinematicsGraphsPlugin } from './tb-b1-kinematics-graphs/plugin.js';
import { freeFallPlugin } from './tb-b1-free-fall/plugin.js';
import { hookeSpringPlugin } from './tb-b1-hooke-spring/plugin.js';
import { frictionTransitionPlugin } from './tb-b1-friction-transition/plugin.js';
import { forceCompositionPlugin } from './tb-b1-force-composition/plugin.js';
import { galileoInclinePlugin } from './tb-b1-galileo-incline/plugin.js';
import { motionCompositionPlugin } from './tb-b2-motion-composition/plugin.js';
import { projectileBasicPlugin } from './tb-b2-projectile-basic/plugin.js';
import { circularTransmissionPlugin } from './tb-b2-circular-transmission/plugin.js';
import { centripetalBankingPlugin } from './tb-b2-centripetal-banking/plugin.js';
import { keplerSatellitesPlugin } from './tb-b2-kepler-satellites/plugin.js';
import { workPowerVehiclePlugin } from './tb-b2-work-power-vehicle/plugin.js';
import { energyConservationPlugin } from './tb-b2-energy-conservation/plugin.js';
import { batch2Plugins } from './textbookRegistry.batch2.js';
import { batch3Plugins } from './textbookRegistry.batch3.js';
import { gaokaoPlugins } from './textbookRegistry.gaokao.js';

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
  // [HYDROGEN-BATCH1-REGISTRY-SLOT] Batch 1 力学同步新课
  erasePluginType(kinematicsGraphsPlugin),
  erasePluginType(freeFallPlugin),
  erasePluginType(hookeSpringPlugin),
  erasePluginType(frictionTransitionPlugin),
  erasePluginType(forceCompositionPlugin),
  erasePluginType(galileoInclinePlugin),
  erasePluginType(motionCompositionPlugin),
  erasePluginType(projectileBasicPlugin),
  erasePluginType(circularTransmissionPlugin),
  erasePluginType(centripetalBankingPlugin),
  erasePluginType(keplerSatellitesPlugin),
  erasePluginType(workPowerVehiclePlugin),
  erasePluginType(energyConservationPlugin),
  // [GEMINI-BATCH2-REGISTRY-SLOT] Batch 2 电磁学同步新课
  ...batch2Plugins,
  // [GEMINI-GAOKAO-REGISTRY-SLOT] 第二阶段高考专题补缺 6 模型
  ...gaokaoPlugins,
  // [BATCH3-REGISTRY-SLOT] 选必一 + 选必三 槽位
  ...batch3Plugins,
];
