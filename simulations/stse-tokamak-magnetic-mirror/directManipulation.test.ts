import { resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { stseTokamakMagneticMirrorPlugin, fusionInitialParticleTarget } from './plugin.js';
import { tokamakMirrorPresets } from './presets.js';
import { createInitialState, type TokamakMirrorParams } from './engine.js';

function paramsAt(index: number): TokamakMirrorParams {
  return resolvePluginParams(stseTokamakMagneticMirrorPlugin.paramSchema, tokamakMirrorPresets[index]!.params);
}

describe('S01 exact initial 3D particle target oracle', () => {
  it('returns the physical XYZ particle point, not a 2D proxy, in magnetic-mirror and tokamak modes', () => {
    for (let index = 0; index < tokamakMirrorPresets.length; index++) {
      const params = paramsAt(index);
      const state = createInitialState(params);
      const target = fusionInitialParticleTarget(params);
      expect(target).toEqual(state.position);
      expect(Object.keys(target).sort()).toEqual(['x', 'y', 'z']);
      if (params.mode === 'magnetic-mirror') {
        expect(target).toEqual({ x: 0.04, y: 0, z: 0 });
      } else {
        expect(target).toEqual({ x: params.majorRadiusM + 0.28, y: 0, z: 0 });
      }
    }
  });

  it('preserves the declared initial speed and pitch against the local total B in both modes', () => {
    for (let index = 0; index < tokamakMirrorPresets.length; index++) {
      const params = paramsAt(index);
      const state = createInitialState(params);
      const speed = Math.hypot(state.velocity.x, state.velocity.y, state.velocity.z);
      const bMag = Math.hypot(state.bField.x, state.bField.y, state.bField.z);
      const cosine = (state.velocity.x * state.bField.x
        + state.velocity.y * state.bField.y
        + state.velocity.z * state.bField.z) / (speed * bMag);

      expect(speed).toBeCloseTo(params.speed0, 10);
      expect(cosine).toBeCloseTo(Math.cos(params.pitchAngleDeg * Math.PI / 180), 10);
    }
  });

  it('does not encode speed or pitch as a fabricated particle displacement', () => {
    for (let index = 0; index < tokamakMirrorPresets.length; index++) {
      const params = paramsAt(index);
      const changed: TokamakMirrorParams = {
        ...params,
        speed0: params.speed0 + 0.2,
        pitchAngleDeg: params.pitchAngleDeg - 2
      };
      expect(fusionInitialParticleTarget(changed)).toEqual(fusionInitialParticleTarget(params));
      expect(createInitialState(changed).velocity).not.toEqual(createInitialState(params).velocity);
    }
  });
});
