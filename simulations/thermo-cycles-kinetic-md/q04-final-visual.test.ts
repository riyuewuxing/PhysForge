import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { thermoCyclesKineticMdPlugin } from './plugin.js';
import { createInitialState, stepThermoCycleMd, type ThermoCycleMdParams } from './engine.js';
import { thermalGeometry } from './sceneGeometry.js';
import { thermoCycleMdPresets } from './presets.js';

const Q04_IDS = [
  'kinetic-md-300-maxwell',
  'carnot-ideal-cycle',
  'rect-pv-thermo-cycle',
  'md-400-pollen',
  'md-fast-sample',
  'carnot-crossed-reservoirs',
  'rect-pv-wide'
];

describe('Q04 T02 classroom cycle and MD visual contract', () => {
  it('has one direct Canvas/SVG geometry row for every assigned preset', () => {
    expect(thermoCycleMdPresets.map(p => p.id)).toEqual(Q04_IDS);
    for (const preset of thermoCycleMdPresets) {
      const params = resolvePluginParams<ThermoCycleMdParams>(thermoCyclesKineticMdPlugin.paramSchema, preset.params);
      const state = createInitialState(params);
      const geometry = thermalGeometry(state, params);
      const exported = thermoCyclesKineticMdPlugin.exportDiagramIR!(state, params);
      expect(exported.primitives).toEqual(geometry.marks.map(mark => mark.primitive));
      expect(geometry.marks.length, preset.id + ' should have authored visual geometry').toBeGreaterThan(0);
      expect(geometry.marks.every(mark => {
        const p = mark.primitive;
        return p.kind !== 'text' || Number.isFinite(p.x) && Number.isFinite(p.y);
      }), preset.id + ' text anchors must be finite').toBe(true);
    }
  });

  it('distinguishes the signed closed P–V heat/work ledger from the invalid crossed-reservoir request', () => {
    for (const id of ['carnot-ideal-cycle', 'rect-pv-thermo-cycle', 'rect-pv-wide']) {
      const preset = thermoCycleMdPresets.find(p => p.id === id)!;
      const params = resolvePluginParams<ThermoCycleMdParams>(thermoCyclesKineticMdPlugin.paramSchema, preset.params);
      const state = createInitialState(params);
      expect(state.cycle.valid, id).toBe(true);
      expect(state.cycle.segments).toHaveLength(4);
      expect(Math.abs(state.cycle.sumDuJ)).toBeLessThan(1e-8);
      expect(state.cycle.segments.every(seg => Number.isFinite(seg.wJ) && Number.isFinite(seg.qJ) && Number.isFinite(seg.duJ))).toBe(true);
      const labels = thermalGeometry(state, params).marks.flatMap(mark => mark.primitive.kind === 'text' ? [mark.primitive.text] : []);
      expect(labels).toContain('P / kPa');
      expect(labels.some(text => text.includes('V / L') && text.includes('顺时针净功为正'))).toBe(true);
      expect(labels.some(text => text.includes('逐段热量、功、内能'))).toBe(true);
    }

    const invalidPreset = thermoCycleMdPresets.find(p => p.id === 'carnot-crossed-reservoirs')!;
    const invalidParams = resolvePluginParams<ThermoCycleMdParams>(thermoCyclesKineticMdPlugin.paramSchema, invalidPreset.params);
    const invalidState = createInitialState(invalidParams);
    const invalidGeometry = thermalGeometry(invalidState, invalidParams);
    expect(invalidState.cycle.valid).toBe(false);
    expect(invalidState.cycle.segments).toHaveLength(0);
    expect(invalidGeometry.marks.some(mark => mark.primitive.kind === 'polyline')).toBe(false);
    expect(invalidGeometry.marks.some(mark => mark.primitive.kind === 'text' && mark.primitive.text.includes('不生成 P–V 路径或效率'))).toBe(true);
  });

  it('keeps every gas sample in the Maxwell histogram while excluding the tracer', () => {
    for (const id of ['kinetic-md-300-maxwell', 'md-400-pollen', 'md-fast-sample']) {
      const preset = thermoCycleMdPresets.find(p => p.id === id)!;
      const params = resolvePluginParams<ThermoCycleMdParams>(thermoCyclesKineticMdPlugin.paramSchema, preset.params);
      const state = createInitialState(params);
      const geometry = thermalGeometry(state, params);
      expect(geometry.stats?.count).toBe(params.particleCountN);
      expect(state.particles).toHaveLength(params.particleCountN + Number(params.brownianPollen));
      expect(state.cycle.valid).toBe(false);
      expect(state.cycle.segments).toHaveLength(0);
      const rectangles = geometry.marks.filter(mark => mark.primitive.kind === 'rect');
      expect(rectangles).toHaveLength(geometry.stats!.bins.length + 1);
      const labels = geometry.marks.flatMap(mark => mark.primitive.kind === 'text' ? [mark.primitive.text] : []);
      expect(labels.some(text => text.includes('实测速率分布'))).toBe(true);
      expect(labels.some(text => text.includes('实测柱') && text.includes('拟合'))).toBe(true);
      expect(labels.some(text => text.includes('显著性检验'))).toBe(true);
    }
  });
});

// Native print metadata belongs to the shared authored text primitive, not a
// second geometry transform in the exporter. Canvas retains its slot layout.
it.each(Q04_IDS)('shares exact print metadata and geometry at real states: %s', id => {
  const preset = thermoCycleMdPresets.find(p => p.id === id)!;
  const params = resolvePluginParams<ThermoCycleMdParams>(thermoCyclesKineticMdPlugin.paramSchema, preset.params);
  const initial = createInitialState(params);
  const late = params.mode === 'kinetic-md-box'
    ? Array.from({length: 40}).reduce<typeof initial>(s => stepThermoCycleMd(s, params, .005).nextState, initial)
    : initial;
  if (params.mode === 'kinetic-md-box') expect(late.t).toBeGreaterThan(0);
  for (const state of [initial, late]) {
    const marks = thermalGeometry(state, params).marks;
    const primitives = thermoCyclesKineticMdPlugin.exportDiagramIR!(state, params).primitives;
    expect(primitives).toEqual(marks.map(m => m.primitive));
    const labels = marks.flatMap(m => m.primitive.kind === 'text' ? [m.primitive] : []);
    expect(labels.length).toBeGreaterThan(4);
    expect(labels.some(p => p.svgFontSize === 18)).toBe(true);
    for (const label of labels) expect(label.svgFontSize).toBe(label.y >= 1.24 ? 18 : 14);
    for (const mark of marks) if (mark.primitive.kind !== 'text') expect(mark.primitive).not.toHaveProperty('svgFontSize');
  }
});

// Axis gutters must remain separate from the real thermodynamic state labels.
it.each(Q04_IDS)('keeps authored numeric ticks and axis captions in separate rows: %s', id => {
  const preset=thermoCycleMdPresets.find(p=>p.id===id)!;
  const params=resolvePluginParams<ThermoCycleMdParams>(thermoCyclesKineticMdPlugin.paramSchema,preset.params);
  const state=createInitialState(params);
  const labels=thermalGeometry(state,params).marks.flatMap(m=>m.primitive.kind==='text'?[m.primitive]:[]);
  if(params.mode==='kinetic-md-box') {
    const caption=labels.find(p=>p.text.startsWith('速率 v*'))!;
    const ticks=labels.filter(p=>p.y>caption.y&&p.y<-.8&&/^[0-9]+([.][0-9]+)?$/.test(p.text));
    expect(ticks).toHaveLength(5);
    for(const t of ticks)expect(t.y-caption.y).toBeGreaterThanOrEqual(.22);
  } else if(state.cycle.valid) {
    const caption=labels.find(p=>p.text.startsWith('V / L'))!;
    const ticks=labels.filter(p=>p.y<-.85&&p.y>caption.y&&/^[0-9]+([.][0-9]+)?$/.test(p.text));
    expect(ticks).toHaveLength(5);
    for(const t of ticks)expect(t.y-caption.y).toBeGreaterThanOrEqual(.22);
    const corners=labels.filter(p=>/^[ABCD]$/.test(p.text));
    expect(corners).toHaveLength(4);
    expect(corners.every(p=>p.y>=-.75)).toBe(true);
  } else expect(labels.some(p=>p.text.includes('不生成 P–V 路径或效率'))).toBe(true);
});
