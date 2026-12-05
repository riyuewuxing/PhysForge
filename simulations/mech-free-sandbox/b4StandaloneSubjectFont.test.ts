import { describe, expect, it } from 'vitest';
import { resolveInitialCameraTransform, resolvePluginParams, type Viewport } from '@physforge/sim-sdk';
import { createInitialState, type SandboxParams } from './engine.js';
import model from './plugin.js';

const FONT = 'PhysForge B4 Standalone Han';
const WEB_STATUS = 'PhysForge B4 Classroom Han';
const base = 'system-ui, sans-serif';
const withFamily = (family: string) => JSON.stringify(family) + ', ' + base;

type Text = { text: string; font: string; x?: number; y?: number; color?: string };

function recordCanvas() {
  const marks: Text[] = [], measurements: Text[] = [], geometry: Array<Array<string | number>> = [];
  const poses: Array<{ font: string; textAlign: CanvasTextAlign; textBaseline: CanvasTextBaseline;
    fillStyle: string; strokeStyle: string; lineWidth: number }> = [];
  const ctx = {
    font: '10px sans-serif', textAlign: 'start' as CanvasTextAlign, textBaseline: 'alphabetic' as CanvasTextBaseline,
    fillStyle: '', strokeStyle: '', lineWidth: 1,
    save() {
      const { font, textAlign, textBaseline, fillStyle, strokeStyle, lineWidth } = this;
      poses.push({ font, textAlign, textBaseline, fillStyle, strokeStyle, lineWidth });
    },
    restore() { Object.assign(this, poses.pop()); },
    beginPath() { geometry.push(['begin']); },
    fill() { geometry.push(['fill', this.fillStyle]); },
    stroke() { geometry.push(['stroke', this.strokeStyle, this.lineWidth]); },
    arc(...p: number[]) { geometry.push(['arc', ...p]); },
    moveTo(...p: number[]) { geometry.push(['moveTo', ...p]); },
    lineTo(...p: number[]) { geometry.push(['lineTo', ...p]); },
    translate(...p: number[]) { geometry.push(['translate', ...p]); },
    rotate(a: number) { geometry.push(['rotate', a]); },
    fillRect(...p: number[]) { geometry.push(['fillRect', this.fillStyle, ...p]); },
    strokeRect(...p: number[]) { geometry.push(['strokeRect', this.strokeStyle, this.lineWidth, ...p]); },
    measureText(text: string) {
      measurements.push({ text, font: this.font });
      // Deliberately widen Han here so the fixture catches measuring with the
      // fallback and painting with the embedded face (or the reverse).
      const width = [...text].reduce((n, c) => n + (/\p{Script=Han}/u.test(c) && this.font.includes(FONT) ? 13 : 7), 0);
      return { width, actualBoundingBoxLeft: width / 2, actualBoundingBoxRight: width / 2,
        actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 3 };
    },
    fillText(text: string, x: number, y: number) {
      marks.push({ text, x, y, font: this.font, color: this.fillStyle });
    },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, marks, measurements, geometry, poses };
}

const cases = [
  ['elastic-equal-mass', ['球1 (1.0kg)', '球2 (1.0kg)'], 'vₓ', true],
  ['inelastic-collision', ['球1 (1.0kg)', '球2 (2.0kg)'], 'vₓ', true],
  ['incline-slide-impact', ['滑块 1', '滑块 2'], 'vₓ', true],
  ['newtons-cradle-chain', ['球1', '球2', '球3', '球4'], 'vₓ', true],
  ['atwood-udwadia-analytical', ['m₁', 'm₂'], 'vᵧ', false],
  ['ideal-spring-oscillator', ['弹簧振子'], 'vₓ', true],
] as const;

const isBody = (text: string) => / v[ₓᵧ]=[-0-9.]+ m\/s$/.test(text);
const isMassHandle = (text: string) => /^m₂=[0-9.]+kg$/.test(text);
const isStatus = (text: string) => text.startsWith('引擎状态：');

function paint(id: string, fonts: Partial<Viewport>, labels = true) {
  const preset = model.presets.find(p => p.id === id);
  if (!preset) throw new Error('Missing focused B4 preset: ' + id);
  const params: SandboxParams = resolvePluginParams(model.paramSchema, preset.params);
  const state = createInitialState(params); // synchronous classroom state; no Rapier load or step
  const subject = state.bodies.filter(body => body.dynamic);
  const snapshot = JSON.stringify({ state, params });
  const width = 940, height = 400;
  const view = { width, height, dpr: 1, ...resolveInitialCameraTransform(model, params, width, height), ...fonts };
  const result = recordCanvas();
  model.renderCanvas(result.ctx, state, params, view, new Set(labels ? ['bodies', 'velocityLabels'] : ['bodies']));
  expect(result.poses).toHaveLength(0);
  expect(JSON.stringify({ state, params })).toBe(snapshot);
  return { ...result, subject };
}

describe('B4 standalone loaded font affects only Canvas physical subject text', () => {
  for (const [id, names, axis, measured] of cases) {
    it('keeps the physical scene and the text witness for ' + id, () => {
      const web = paint(id, { b4StatusFontFamily: WEB_STATUS });
      const standalone = paint(id, { b4StatusFontFamily: FONT, b4SubjectFontFamily: FONT });
      expect(standalone.geometry).toEqual(web.geometry);
      expect(standalone.subject.map(b => b.label)).toEqual(names);
      const bodyMarks = (p: ReturnType<typeof paint>) => p.marks.filter(m => isBody(m.text));
      const bySource = new Map(standalone.subject.map(b => [b.label,
        b.label + ' ' + axis + '=' + (axis === 'vᵧ' ? b.vy : b.vx).toFixed(2) + ' m/s']));
      const expected = [...bySource.values()].sort();
      for (const [p, bodyFamily, statusFamily] of [
        [standalone, withFamily(FONT), FONT], [web, base, WEB_STATUS],
      ] as const) {
        expect(bodyMarks(p).map(m => m.text).sort()).toEqual(expected);
        expect(bodyMarks(p).every(m => m.font === 'bold 13px ' + bodyFamily &&
          Number.isFinite(m.x) && Number.isFinite(m.y))).toBe(true);
        expect(p.measurements.filter(m => isBody(m.text)).map(m => [m.text, m.font]).sort()).toEqual(
          (measured ? expected : []).map(text => [text, 'bold 13px ' + bodyFamily]).sort());
        const status = p.marks.filter(m => isStatus(m.text));
        expect(status).toHaveLength(1);
        expect(status[0]!.font).toBe('bold 13px ' + withFamily(statusFamily));
      }
      expect(standalone.measurements.filter(m => isMassHandle(m.text))).toEqual(
        web.measurements.filter(m => isMassHandle(m.text)));
      if (id === 'elastic-equal-mass' || id === 'inelastic-collision' || id === 'incline-slide-impact') {
        expect(standalone.measurements.filter(m => isMassHandle(m.text)).map(m => m.font))
          .toEqual(['bold 11px sans-serif', 'bold 12px sans-serif']);
      }
    });
  }

  it('does not force the independent status font or bypass the existing label toggle', () => {
    const plain = paint('elastic-equal-mass', {});
    const subjectOnly = paint('elastic-equal-mass', { b4SubjectFontFamily: FONT });
    const hidden = paint('elastic-equal-mass', { b4StatusFontFamily: FONT, b4SubjectFontFamily: FONT }, false);
    expect(plain.marks.every(m => m.font === 'bold 13px ' + base)).toBe(true);
    expect(subjectOnly.marks.filter(m => isStatus(m.text))[0]!.font).toBe('bold 13px ' + base);
    expect(hidden.marks.filter(m => isBody(m.text))).toEqual([]);
    expect(hidden.measurements.filter(m => isBody(m.text))).toEqual([]);
    expect(hidden.marks.filter(m => isStatus(m.text))).toHaveLength(1);
    expect(hidden.geometry).toEqual(subjectOnly.geometry);
  });
});
