import type { ParamRecord, SimulationPlugin } from '@physforge/sim-sdk';
import { inclinePulleyPlugin } from './gk-mech-incline-pulley-system/plugin.js';
import { bulletBlockPlugin } from './gk-mech-bullet-block-momentum/plugin.js';
import { dynamicCircuitBridgePlugin } from './gk-em-dynamic-circuit-bridge/plugin.js';
import { particleMagneticBoundaryPlugin } from './gk-em-particle-magnetic-boundary/plugin.js';
import { opticsComboPlugin } from './gk-optics-thin-lens-mirror-combo/plugin.js';
import { thermoPvCyclePlugin } from './gk-thermo-pv-cycle-work/plugin.js';
import { instantCutAccelerationPlugin } from './gk-mech-instant-cut-acceleration/plugin.js';
import { threeStageComboFieldPlugin } from './gk-em-three-stage-combo-field/plugin.js';
import { collisionSpringEnergyPlugin } from './gk-mech-collision-spring-energy/plugin.js';

type AnyPlugin = SimulationPlugin<ParamRecord, unknown>;

function erasePluginType<TParams extends ParamRecord, TState>(
  plugin: SimulationPlugin<TParams, TState>
): AnyPlugin {
  return plugin as unknown as AnyPlugin;
}

/**
 * 第二阶段高考专题补缺 6 个核心插件子表。
 */
export const gaokaoPlugins: readonly AnyPlugin[] = [
  erasePluginType(inclinePulleyPlugin),
  erasePluginType(bulletBlockPlugin),
  erasePluginType(dynamicCircuitBridgePlugin),
  erasePluginType(particleMagneticBoundaryPlugin),
  erasePluginType(opticsComboPlugin),
  erasePluginType(thermoPvCyclePlugin),
  erasePluginType(instantCutAccelerationPlugin),
  erasePluginType(threeStageComboFieldPlugin),
  erasePluginType(collisionSpringEnergyPlugin),
];
