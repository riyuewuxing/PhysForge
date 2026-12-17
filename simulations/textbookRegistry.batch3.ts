import type { ParamRecord, SimulationPlugin } from '@physforge/sim-sdk';
import { impulseMomentumPlugin } from './tb-x1-impulse-momentum/plugin.js';
import { springOscillatorPlugin } from './tb-x1-spring-oscillator/plugin.js';
import { waveFormationPlugin } from './tb-x1-wave-formation/plugin.js';
import { polarizationFiberPlugin } from './tb-x1-polarization-fiber/plugin.js';
import { oilFilmMolecularPlugin } from './tb-x3-oil-film-molecular-force/plugin.js';
import { boyleGasPlugin } from './tb-x3-boyle-gas-basic/plugin.js';
import { blackbodyDebrogliePlugin } from './tb-x3-blackbody-debroglie/plugin.js';
import { nuclearFissionFusionPlugin } from './tb-x3-nuclear-fission-fusion/plugin.js';

type AnyPlugin = SimulationPlugin<ParamRecord, unknown>;

function erasePluginType<TParams extends ParamRecord, TState>(
  plugin: SimulationPlugin<TParams, TState>
): AnyPlugin {
  return plugin as unknown as AnyPlugin;
}

/**
 * Batch 3（选必一 + 选必三）完整插件注册子表。
 */
export const batch3Plugins: readonly AnyPlugin[] = [
  erasePluginType(impulseMomentumPlugin),
  erasePluginType(springOscillatorPlugin),
  erasePluginType(waveFormationPlugin),
  erasePluginType(polarizationFiberPlugin),
  // [BATCH3B-REGISTRY-SLOT] 选必三 P29-P32 槽位
  erasePluginType(oilFilmMolecularPlugin),
  erasePluginType(boyleGasPlugin),
  erasePluginType(blackbodyDebrogliePlugin),
  erasePluginType(nuclearFissionFusionPlugin),
];
