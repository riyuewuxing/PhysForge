import { createWorldMapper, resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { expElectricalErrorLabPlugin, electricalCameraLayout, electricalCanvasTextSizes } from './plugin.js';
import { createInitialState, type ElectricalErrorParams } from './engine.js';
import {
  CALIPER_MM_WORLD, CALIPER_RULER_Y, MICRO_MM_WORLD, MICRO_RULER_Y,
  caliperX, electricalItems, microX
} from './geometry.js';

function paramsFor(mode: ElectricalErrorParams['mode']) {
  return resolvePluginParams(expElectricalErrorLabPlugin.paramSchema, { mode, vernierDivisions: '50' });
}

function viewport(width: number, height: number, scale: number, offsetRatioX = 0) {
  return { width, height, dpr: 2, scale, offsetX: width * offsetRatioX, offsetY: -height * 0.035 };
}

describe('X02 responsive instrument presentation (P04-X02)', () => {
  it('fits and enlarges the actual two instrument scales on a 390px canvas without changing measurement geometry', () => {
    const params = paramsFor('caliper-micrometer');
    const phoneView = electricalCameraLayout(params.mode, 390);
    const desktopView = electricalCameraLayout(params.mode, 1280);
    expect(phoneView).toEqual({ scale: 1, offsetRatioX: 0.035 });
    expect(desktopView).toEqual({ scale: 0.83, offsetRatioX: 0 });

    const phone = createWorldMapper(viewport(390, 390, phoneView.scale, phoneView.offsetRatioX));
    const baseline = createWorldMapper(viewport(390, 390, 0.83));
    expect(phone.len(CALIPER_MM_WORLD)).toBeGreaterThan(baseline.len(CALIPER_MM_WORLD));
    expect(phone.len(MICRO_MM_WORLD)).toBeGreaterThan(baseline.len(MICRO_MM_WORLD));
    expect(phone.len(CALIPER_MM_WORLD)).toBeCloseTo(3.1824, 3);
    for (const point of [
      phone.toScreen(caliperX(0), CALIPER_RULER_Y),
      phone.toScreen(caliperX(50), CALIPER_RULER_Y),
      phone.toScreen(microX(0), MICRO_RULER_Y),
      phone.toScreen(microX(20), MICRO_RULER_Y)
    ]) {
      expect(point.x).toBeGreaterThan(0);
      expect(point.x).toBeLessThan(390);
      expect(point.y).toBeGreaterThan(0);
      expect(point.y).toBeLessThan(390);
    }
  });

  it('uses larger CSS-pixel scale and body text only for the phone instrument mode, independently of DPR', () => {
    const params = paramsFor('caliper-micrometer');
    const phoneView = electricalCameraLayout(params.mode, 390);
    const phone = electricalCanvasTextSizes(viewport(390, 390, phoneView.scale, phoneView.offsetRatioX), params.mode);
    const circuit = paramsFor('emf-inner-outer');
    const circuitView = electricalCameraLayout(circuit.mode, 390);
    const legacy = electricalCanvasTextSizes(viewport(390, 390, circuitView.scale), circuit.mode);
    expect(phone.regular).toBeGreaterThan(10);
    expect(phone.scale).toBeGreaterThan(10);
    expect(phone.detail).toBeGreaterThan(10);
    expect(legacy).toEqual({ regular: 10, scale: 10, detail: 10 });
  });

  it('keeps compact labels separated while preserving complete scale, formula and measurement details', () => {
    const params = resolvePluginParams(expElectricalErrorLabPlugin.paramSchema, {
      mode: 'caliper-micrometer', vernierDivisions: '50',
      targetVernierMm: 12.991, targetMicrometerMm: 5.996
    });
    const state = createInitialState(params);
    const compact = electricalItems(state, params, 390);
    const full = electricalItems(state, params, 1280);
    const compactText = compact.filter((item) => item.primitive.kind === 'text');
    const fullText = full.filter((item) => item.primitive.kind === 'text');
    const readout = compactText.find((item) => item.primitive.kind === 'text' && item.primitive.text.startsWith('主尺 '));
    const target = compactText.find((item) => item.primitive.kind === 'text' && item.primitive.text.startsWith('待测 '));
    const desktopReadout = fullText.find((item) => item.primitive.kind === 'text' && item.primitive.text.startsWith('主尺 '));
    const desktopTarget = fullText.find((item) => item.primitive.kind === 'text' && item.primitive.text.startsWith('待测 '));
    if (!readout || readout.primitive.kind !== 'text' || !target || target.primitive.kind !== 'text'
      || !desktopReadout || desktopReadout.primitive.kind !== 'text'
      || !desktopTarget || desktopTarget.primitive.kind !== 'text') throw new Error('instrument labels missing');
    expect(readout.primitive.y).toBe(0.35);
    expect(target.primitive.y).toBe(0.18);
    expect(desktopReadout.primitive.y).toBe(0.41);
    expect(desktopTarget.primitive.y).toBe(0.25);
    const compactZoomLabel = compactText.find((item) => item.primitive.kind === 'text' && item.primitive.text.startsWith('第 '));
    const desktopZoomLabel = fullText.find((item) => item.primitive.kind === 'text' && item.primitive.text.startsWith('第 '));
    if (!compactZoomLabel || compactZoomLabel.primitive.kind !== 'text'
      || !desktopZoomLabel || desktopZoomLabel.primitive.kind !== 'text') throw new Error('local magnification labels missing');
    expect(compactZoomLabel.primitive.y).toBe(-0.40);
    expect(desktopZoomLabel.primitive.y).toBe(-0.26);
    expect(compactText.some((item) => item.primitive.kind === 'text' && item.primitive.text.includes('最小分度 0.02 mm'))).toBe(true);
    expect(compactText.some((item) => item.primitive.kind === 'text' && item.primitive.text.includes('未模拟估读、零误差或机械间隙'))).toBe(true);
    expect(compactText.some((item) => item.textSize === 'scale')).toBe(true);
    expect(compactText.some((item) => item.textSize === 'detail')).toBe(true);
  });

  it('maps real pointer motion to the same millimetre steps and model readouts', () => {
    const params = resolvePluginParams(expElectricalErrorLabPlugin.paramSchema, {
      mode: 'caliper-micrometer', vernierDivisions: '50',
      targetVernierMm: 12.991, targetMicrometerMm: 5.996
    });
    const state = createInitialState(params);
    const handles = expElectricalErrorLabPlugin.getControlHandles?.(state, params) ?? [];
    const jaw = handles.find((handle) => handle.id === 'vernier-jaw');
    const thimble = handles.find((handle) => handle.id === 'micrometer-thimble');
    if (!jaw || !thimble) throw new Error('both instrument drag handles must exist');
    const movedJaw = jaw.onDrag({ x: jaw.position.x + 2.4 * CALIPER_MM_WORLD, y: jaw.position.y });
    const movedThimble = thimble.onDrag({ x: thimble.position.x + 2.4 * MICRO_MM_WORLD, y: thimble.position.y });
    // The draggable quantity is the true length on the input's 0.001 mm grid.
    // It is NOT the rounded reading of a 50-division caliper or 0.01 mm micrometer.
    const trueJaw=Number(movedJaw.targetVernierMm),trueThimble=Number(movedThimble.targetMicrometerMm);
    expect(trueJaw).toBe(15.391);
    expect(trueThimble).toBe(8.396);
    const measured=createInitialState({...params,targetVernierMm:trueJaw,targetMicrometerMm:trueThimble}).instrument;
    expect(measured.vernierReadoutMm).toBeCloseTo(15.4, 12);
    expect(measured.microReadoutMm).toBeCloseTo(8.4, 12);
    expect(measured.vernierQuantErrorMm).toBeCloseTo(.009, 12);
    expect(measured.microQuantErrorMm).toBeCloseTo(.004, 12);
  });
});
