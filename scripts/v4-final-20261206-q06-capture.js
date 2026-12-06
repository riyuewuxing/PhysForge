import { resolvePluginParams, resolveInitialCameraTransform } from '@physforge/sim-sdk';
import { compRelativityQuantumTunnelingPlugin } from '../simulations/comp-relativity-quantum-tunneling/plugin.js';
import { relativityQuantumPresets } from '../simulations/comp-relativity-quantum-tunneling/presets.js';
import { createInitialState as createC03, stepRelativityQuantum } from '../simulations/comp-relativity-quantum-tunneling/engine.js';
import { compRigidRollingSlipPlugin } from '../simulations/comp-rigid-rolling-slip/plugin.js';
import { rigidRollingPresets } from '../simulations/comp-rigid-rolling-slip/presets.js';
import { createInitialState as createC01, stepRigidRollingSlip } from '../simulations/comp-rigid-rolling-slip/engine.js';
import { modernRutherfordBohrPlugin } from '../simulations/modern-rutherford-bohr/plugin.js';
import { rutherfordBohrPresets } from '../simulations/modern-rutherford-bohr/presets.js';
import { createInitialState as createN02, stepRutherfordBohr, RUTHERFORD_DEMO_DURATION_S } from '../simulations/modern-rutherford-bohr/engine.js';

const adapters = {
  'comp-relativity-quantum-tunneling': {
    plugin: compRelativityQuantumTunnelingPlugin,
    presets: relativityQuantumPresets,
    create: createC03,
    advance(state, params) {
      if (params.mode === 'tdse-tunneling') {
        for (let i = 0; i < 375; i += 1) state = stepRelativityQuantum(state, params, 0.04).nextState;
      }
      return state;
    }
  },
  'comp-rigid-rolling-slip': {
    plugin: compRigidRollingSlipPlugin,
    presets: rigidRollingPresets,
    create: createC01,
    advance(state, params) {
      const count = params.scenario === 'incline-race' ? 25 : 60;
      for (let i = 0; i < count; i += 1) state = stepRigidRollingSlip(state, params, 0.05).nextState;
      return state;
    }
  },
  'modern-rutherford-bohr': {
    plugin: modernRutherfordBohrPlugin,
    presets: rutherfordBohrPresets,
    create: createN02,
    advance(state, params) {
      if (params.mode === 'rutherford') {
        return stepRutherfordBohr(state, params, RUTHERFORD_DEMO_DURATION_S).nextState;
      }
      return state;
    }
  }
};

function primitiveCounts(ir) {
  const primitives = ir?.primitives ?? [];
  return {
    primitive_count: primitives.length,
    text_count: primitives.filter(item => item.kind === 'text').length,
    trajectory_count: primitives.filter(item => item.kind === 'trajectory' || item.kind === 'polyline').length
  };
}

window.q06Render = (modelId, presetId, width, height, dpr, theme) => {
  const adapter = adapters[modelId];
  if (!adapter) throw new Error('Blocked model outside Q06 canvas allowlist: ' + modelId);
  const preset = adapter.presets.find(item => item.id === presetId);
  if (!preset) throw new Error('Blocked preset outside Q06 canvas allowlist: ' + presetId);
  const { plugin } = adapter;
  const params = resolvePluginParams(plugin.paramSchema, preset.params);
  const initial = adapter.create(params);
  const initialHandles = plugin.getControlHandles?.(initial, params) ?? [];
  const state = adapter.advance(initial, params);
  const canvas = document.getElementById('scene');
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Canvas missing');
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  canvas.style.width = width + 'px';
  canvas.style.height = height + 'px';
  document.body.style.width = width + 'px';
  document.body.style.height = height + 'px';
  document.body.style.background = theme === 'projector' ? '#fffdf5' : '#0b1628';
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = theme === 'projector' ? '#fffdf5' : '#0b1628';
  ctx.fillRect(0, 0, width, height);
  const camera = resolveInitialCameraTransform(plugin, params, width, height);
  const viewport = { width, height, dpr, ...camera, theme };
  const visibleLayers = new Set(plugin.layers.filter(layer => layer.defaultVisible).map(layer => layer.id));
  if (!plugin.renderCanvas) throw new Error('Model plugin has no Canvas renderer: ' + modelId);
  plugin.renderCanvas(ctx, state, params, viewport, visibleLayers);
  const ir = plugin.exportDiagramIR?.(state, params);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const bg = theme === 'projector' ? [255, 253, 245] : [11, 22, 40];
  const sx = Math.max(1, Math.floor(canvas.width / 800));
  const sy = Math.max(1, Math.floor(canvas.height / 450));
  let sampledInkPixels = 0;
  for (let y = 0; y < canvas.height; y += sy) {
    for (let x = 0; x < canvas.width; x += sx) {
      const i = (y * canvas.width + x) * 4;
      if (Math.abs(pixels[i] - bg[0]) > 14 || Math.abs(pixels[i + 1] - bg[1]) > 14 ||
          Math.abs(pixels[i + 2] - bg[2]) > 14) sampledInkPixels += 1;
    }
  }
  const renderedDataset = canvas.dataset.relativityQuantumRendered
    ? JSON.parse(canvas.dataset.relativityQuantumRendered)
    : null;
  return {
    model_id: modelId,
    preset_id: presetId,
    mode: params.mode ?? params.scenario,
    time: Number.isFinite(state.t) ? state.t : null,
    theme,
    css_size: [width, height],
    bitmap_size: [canvas.width, canvas.height],
    device_pixel_ratio: dpr,
    sampled_non_background_pixels: sampledInkPixels,
    ...primitiveCounts(ir),
    initial_control_ids: initialHandles.map(item => item.id),
    final_control_ids: (plugin.getControlHandles?.(state, params) ?? []).map(item => item.id),
    rendered_dataset: renderedDataset
  };
};

window.q06Ready = true;
