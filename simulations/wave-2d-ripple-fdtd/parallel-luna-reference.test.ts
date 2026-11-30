import { describe, expect, it } from 'vitest';
import {
  DX, GRID_NY, SCREEN_I, WALL_I,
  computeObservables, createInitialState, rippleGeometry, stepWaveFdtd, type WaveFdtdParams
} from './engine.js';

const wave: WaveFdtdParams = {
  mode: 'double-slit',
  wavelengthCells: 10,
  waveSpeed: 2,
  amplitude: 1,
  slitSepCells: 30,
  slitWidthCells: 5,
  refractiveIndexN: 1.6
};

describe('L2 W02 discrete FDTD references and far-field limits', () => {
  it('keeps grid dimensions, SI conversions, CFL, finite evolution, and screen measurement semantics consistent', () => {
    const state0 = createInitialState(wave);
    const h = state0.fdtdRef.dt;
    const state = stepWaveFdtd(state0, wave, 1).nextState;
    const observations = computeObservables(state, wave);
    const wavelengthM = wave.wavelengthCells * DX;
    const slitSeparationM = wave.slitSepCells * DX;
    const screenDistanceM = (SCREEN_I - WALL_I) * DX;
    const farFieldAngleRatio = wavelengthM / slitSeparationM;
    const fresnelNumber = slitSeparationM ** 2 / (wavelengthM * screenDistanceM);

    expect(state0.nx).toBe(200);
    expect(state0.ny).toBe(GRID_NY);
    expect(state0.geometry.valid).toBe(true);
    expect(state0.geometry.separationCells * DX).toBeCloseTo(1.5, 14);
    expect(state0.geometry.widthCells * DX).toBeCloseTo(0.25, 14);
    expect(h).toBeLessThanOrEqual(0.45 * DX / wave.waveSpeed);
    expect(state.courantNumber).toBeLessThan(0.5);
    expect(state.stepsRun).toBe(240);
    expect(state.fieldTime).toBeCloseTo(state.stepsRun * h, 14);
    expect(state.t - state.fieldTime).toBeGreaterThanOrEqual(0);
    expect(state.t - state.fieldTime).toBeLessThan(h);
    expect(state.allFinite).toBe(true);
    expect(observations.incidentWavelength).toBeCloseTo(wavelengthM, 14);
    expect(observations.frequency).toBeCloseTo(wave.waveSpeed / wavelengthM, 14);
    expect(observations.screenDistance).toBeCloseTo(screenDistanceM, 14);
    expect(farFieldAngleRatio).toBeGreaterThan(0.3);
    expect(fresnelNumber).toBeGreaterThan(0.8);
    expect(observations.centerScreenIntensity).toBeUndefined();
    expect(state.screenAverageSamples).toBe(0);
  });

  it('rejects overlapping slit geometry instead of reporting a fabricated diffraction screen', () => {
    const invalid = { ...wave, slitSepCells: 14, slitWidthCells: 20 };
    const geometry = rippleGeometry(invalid);
    const state = createInitialState(invalid);
    const result = stepWaveFdtd(state, invalid, 1 / 60);

    expect(geometry.valid).toBe(false);
    expect(geometry.apertures).toEqual([]);
    expect(state.geometry.valid).toBe(false);
    expect(result.halt).toBe(true);
    expect(result.advancedTime).toBe(0);
    expect(result.nextState).toBe(state);
  });
});
