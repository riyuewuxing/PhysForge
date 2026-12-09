import { describe, expect, it } from 'vitest';
import type { ParamRecord, SimulationPluginV2, Viewport } from '@physforge/sim-sdk';
import { modernPhotoelectricComptonPlugin } from './modern-photoelectric-compton/plugin.js';
import { compRelativityQuantumTunnelingPlugin } from './comp-relativity-quantum-tunneling/plugin.js';
import { thermoCyclesKineticMdPlugin } from './thermo-cycles-kinetic-md/plugin.js';
import { astroOrbitalMechanicsPlugin } from './astro-orbital-mechanics/plugin.js';
import { stseGravityAssistRendezvousPlugin } from './stse-gravity-assist-rendezvous/plugin.js';

// These are declaration/guard tests, not a claim of real browser geometry.
// Only the explicitly approved pre-existing classroom fixture in each plugin
// is selected. No engine state is advanced or edited here.
function owners(plugin: unknown, presetId: string, viewport?: Viewport) {
  const p=plugin as SimulationPluginV2;
  const preset=p.presets.find(item=>item.id===presetId);
  if(!preset||!p.getDirectScalarGroups)throw new Error('missing known classroom direct owner '+presetId);
  return p.getDirectScalarGroups(preset.params as ParamRecord,viewport);
}
const view=(width:number,height:number):Viewport=>({width,height,dpr:1,scale:1,offsetX:0,offsetY:0});
const wide=[view(1280,720),view(1920,1080),view(3840,2160)];

describe('model-local direct owner layout guards',()=>{
  for(const [plugin,fixture] of [
    [modernPhotoelectricComptonPlugin,'photoelectric-same-frequency-bright'],
    [compRelativityQuantumTunnelingPlugin,'minkowski-lorentz-twins'],
    [thermoCyclesKineticMdPlugin,'kinetic-md-300-maxwell'],
    [astroOrbitalMechanicsPlugin,'binary-lagrange-roche'],
    [stseGravityAssistRendezvousPlugin,'rendezvous-prograde-paradox'],
  ] as const){
    it(fixture+' retains its canonical declarations outside the compact envelope',()=>{
      const canonical=owners(plugin,fixture);
      expect(canonical.length).toBeGreaterThan(0);
      for(const viewport of wide)expect(owners(plugin,fixture,viewport)).toEqual(canonical);
    });
  }
  it('crossed classroom Carnot input retains the original non-lane fallback even on compact geometry',()=>{
    const fixture='carnot-crossed-reservoirs';
    const canonical=owners(thermoCyclesKineticMdPlugin,fixture);
    expect(canonical.length).toBeGreaterThan(0);
    expect(owners(thermoCyclesKineticMdPlugin,fixture,view(972,706))).toEqual(canonical);
  });
});
