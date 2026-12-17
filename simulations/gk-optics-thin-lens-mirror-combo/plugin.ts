import {
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  opticsComboEngine,
  type OpticsComboParams,
  type OpticsComboState,
} from './engine.js';
import { opticsComboPresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const opticsComboPlugin: SimulationPluginV2<OpticsComboParams, OpticsComboState> = {
  meta: {
    id: 'gk-optics-thin-lens-mirror-combo',
    title: '全反射透光圆面积、视深与高斯薄透镜成像专题',
    textbookRef: '人教版 选择性必修一 第四章 高考核心专题',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '高三一轮',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '几何光学专题',
      defaultValue: 'water-tir-circle',
      options: [
        { label: '水下点光源全反射透光圆 & 视深', value: 'water-tir-circle' },
        { label: '高斯薄凸透镜动态成像（实像/虚像）', value: 'thin-lens-formula' },
      ],
    },
    { key: 'refractiveIndexN', kind: 'number', label: '介质折射率 n', unit: '', min: 1.15, max: 2.2, step: 0.05, defaultValue: 1.33 },
    { key: 'sourceDepthM', kind: 'number', label: '点光源水深 H', unit: 'm', min: 0.4, max: 1.8, step: 0.1, defaultValue: 1.2 },
    { key: 'focalLengthCm', kind: 'number', label: '凸透镜焦距 f', unit: 'cm', min: 10, max: 35, step: 2, defaultValue: 20 },
    { key: 'objectDistCm', kind: 'number', label: '物距 u', unit: 'cm', min: 6, max: 70, step: 2, defaultValue: 30 },
  ],

  presets: opticsComboPresets,

  layers: [
    { id: 'rays', label: '临界光线与主光路追踪', defaultVisible: true },
    { id: 'annotations', label: '视深 / 焦距 / 放大率标注', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'criticalAngleDeg', label: '临界角 C', unit: '°', color: '#fbbf24' },
    { key: 'escapeRadiusM', label: '透光圆半径 R', unit: 'm', color: '#38bdf8' },
    { key: 'apparentDepthM', label: '视深 h_视', unit: 'm', color: '#4ade80' },
    { key: 'imageDistCm', label: '像距 v', unit: 'cm', color: '#fb7185' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.62, maxX: 2.62, minY: -1.77, maxY: 1.62 }),

  engine: opticsComboEngine,

  getControlHandles(_state, params): ControlHandle[] {
    if (params.mode === 'water-tir-circle') {
      return [
        {
          id: 'drag-source-depth',
          label: `光源深度 H=${params.sourceDepthM.toFixed(1)}m`,
          position: { x: 0, y: 0.35 - params.sourceDepthM },
          handleKind: 'point',
          color: '#fbbf24',
          onDrag(worldPos) {
            return { sourceDepthM: clamp(Math.round((0.35 - worldPos.y) * 10) / 10, 0.4, 1.8) };
          },
        },
      ];
    }
    const objX = -clamp(params.objectDistCm / 32, 0.2, 2.3);
    return [
      {
        id: 'drag-object-u',
        label: `物距 u=${params.objectDistCm}cm`,
        position: { x: objX, y: 0.55 },
        handleKind: 'point',
        color: '#fbbf24',
        onDrag(worldPos) {
          return { objectDistCm: clamp(Math.round((-worldPos.x * 32) / 2) * 2, 6, 70) };
        },
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    if (params.mode === 'water-tir-circle') {
      return [
        {
          id: 'tir-circle',
          label: '全反射透光圆半径与面积',
          latex: '\\sin C = \\frac{1}{n},\\quad R = \\frac{H}{\\sqrt{n^2-1}},\\quad S = \\pi R^2',
          substitutedLatex: `C = ${state.criticalAngleDeg.toFixed(1)}^\\circ,\\quad R = ${state.escapeRadiusM.toFixed(2)}\\,\\text{m},\\quad S = ${state.escapeAreaM2.toFixed(2)}\\,\\text{m}^2`,
        },
        {
          id: 'apparent-depth',
          label: '近轴垂直视深公式',
          latex: 'h_{\\text{视}} = \\frac{H}{n}',
          substitutedLatex: `h_{\\text{视}} = \\frac{${params.sourceDepthM.toFixed(1)}}{${params.refractiveIndexN.toFixed(2)}} = ${state.apparentDepthM.toFixed(2)}\\,\\text{m}`,
        },
      ];
    }
    return [
      {
        id: 'thin-lens-gauss',
        label: '高斯薄透镜成像与放大率公式',
        latex: '\\frac{1}{u} + \\frac{1}{v} = \\frac{1}{f},\\quad m = \\left|\\frac{v}{u}\\right|',
        substitutedLatex:
          state.imageType === 0
            ? `u = f = ${params.focalLengthCm}\\,\\text{cm} \\Rightarrow \\text{平行射出}`
            : `v = ${state.imageDistCm.toFixed(1)}\\,\\text{cm}\\ (${state.imageType > 0 ? '\\text{实像}' : '\\text{虚像}'}),\\quad m = ${state.magnification.toFixed(2)}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    return {
      width: 820,
      height: 520,
      viewBox: { minX: -2.6, maxX: 2.6, minY: -1.8, maxY: 1.8 },
      title: '全反射透光圆与薄透镜成像图',
      primitives: [
        { kind: 'line', x1: -2.4, y1: 0.35, x2: 2.4, y2: 0.35 },
        { kind: 'circle', cx: 0, cy: 0.35 - params.sourceDepthM, r: 0.08, fill: true },
        {
          kind: 'text',
          x: 0,
          y: 1.48,
          text: `C=${state.criticalAngleDeg.toFixed(1)}° | R=${state.escapeRadiusM.toFixed(2)}m | v=${state.imageDistCm.toFixed(1)}cm`,
          align: 'middle',
        },
      ],
    };
  },

  renderCanvas(ctx, state, params, viewport, activeLayers) {
    const isPaper = viewport.theme === 'projector';
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';

    if (params.mode === 'water-tir-circle') {
      const surfaceY = 0.35;
      const wTL = worldToScreen(-2.5, surfaceY, viewport);
      const wBR = worldToScreen(2.5, -1.65, viewport);
      ctx.save();
      ctx.fillStyle = isPaper ? 'rgba(2,132,199,0.12)' : 'rgba(56,189,248,0.14)';
      ctx.fillRect(wTL.x, wTL.y, wBR.x - wTL.x, wBR.y - wTL.y);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(wTL.x, wTL.y);
      ctx.lineTo(wBR.x, wTL.y);
      ctx.stroke();

      const srcY = surfaceY - params.sourceDepthM;
      const srcPt = worldToScreen(0, srcY, viewport);
      const appPt = worldToScreen(0, surfaceY - state.apparentDepthM, viewport);
      const rClamped = clamp(state.escapeRadiusM, 0.25, 2.35);
      const leftCrit = worldToScreen(-rClamped, surfaceY, viewport);
      const rightCrit = worldToScreen(rClamped, surfaceY, viewport);

      // 水面高亮透光圆直径
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(leftCrit.x, leftCrit.y);
      ctx.lineTo(rightCrit.x, rightCrit.y);
      ctx.stroke();

      if (activeLayers.has('rays')) {
        // 临界光线与全反射外侧光线
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(srcPt.x, srcPt.y);
        ctx.lineTo(leftCrit.x, leftCrit.y);
        ctx.lineTo(wTL.x, leftCrit.y);
        ctx.moveTo(srcPt.x, srcPt.y);
        ctx.lineTo(rightCrit.x, rightCrit.y);
        ctx.lineTo(wBR.x, rightCrit.y);
        ctx.stroke();

        // 超过临界角发生全反射（红线折返水底）
        const overX = clamp(rClamped + 0.45, 0.6, 2.35);
        const overHit = worldToScreen(overX, surfaceY, viewport);
        const overRefl = worldToScreen(Math.min(2.45, overX * 2), srcY, viewport);
        ctx.strokeStyle = '#fb7185';
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(srcPt.x, srcPt.y);
        ctx.lineTo(overHit.x, overHit.y);
        ctx.lineTo(overRefl.x, overRefl.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 实光源与视深虚像
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(srcPt.x, srcPt.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.arc(appPt.x, appPt.y, 5, 0, Math.PI * 2);
      ctx.fill();

      if (activeLayers.has('annotations')) {
        ctx.fillStyle = ink;
        ctx.font = '700 12px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`真实光源 H=${params.sourceDepthM.toFixed(1)}m`, srcPt.x, srcPt.y + 18);
        ctx.fillStyle = '#4ade80';
        ctx.fillText(`视深像 h_视=${state.apparentDepthM.toFixed(2)}m`, appPt.x + 88, appPt.y);
        const hud = worldToScreen(0, 1.35, viewport);
        ctx.fillStyle = ink;
        ctx.fillText(
          `n=${params.refractiveIndexN.toFixed(2)} | 临界角 C=${state.criticalAngleDeg.toFixed(1)}° | 透光半径 R=${state.escapeRadiusM.toFixed(2)}m | 面积 S=${state.escapeAreaM2.toFixed(2)}m²`,
          hud.x,
          hud.y
        );
      }
      ctx.restore();
    } else {
      // 薄凸透镜主光轴、焦点与成像光路
      const axisL = worldToScreen(-2.5, 0, viewport);
      const axisR = worldToScreen(2.5, 0, viewport);
      const lensTop = worldToScreen(0, 1.15, viewport);
      const lensBot = worldToScreen(0, -1.15, viewport);

      ctx.save();
      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(axisL.x, axisL.y);
      ctx.lineTo(axisR.x, axisR.y);
      ctx.stroke();

      // 凸透镜
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(lensTop.x, lensTop.y);
      ctx.lineTo(lensBot.x, lensBot.y);
      ctx.stroke();

      const scaleCm = 1 / 32;
      const fX = params.focalLengthCm * scaleCm;
      const uX = -clamp(params.objectDistCm * scaleCm, 0.15, 2.35);
      const objH = 0.55;

      // 焦点 F 与 2F 标记
      for (const [fx, tag] of [
        [-fX, 'F'],
        [fX, "F'"],
        [-2 * fX, '2F'],
        [2 * fX, "2F'"],
      ] as const) {
        if (Math.abs(fx) > 2.4) continue;
        const fp = worldToScreen(fx, 0, viewport);
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(fp.x, fp.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = muted;
        ctx.font = '600 11px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(tag, fp.x, fp.y + 16);
      }

      // 物体箭头
      const oBase = worldToScreen(uX, 0, viewport);
      const oTip = worldToScreen(uX, objH, viewport);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(oBase.x, oBase.y);
      ctx.lineTo(oTip.x, oTip.y);
      ctx.stroke();

      // 像与三条特征光线
      if (state.imageType !== 0) {
        const vX = clamp(state.imageDistCm * scaleCm, -2.4, 2.4);
        const imgH = clamp(-objH * (state.imageDistCm / params.objectDistCm), -1.3, 1.3);
        const iBase = worldToScreen(vX, 0, viewport);
        const iTip = worldToScreen(vX, imgH, viewport);
        const lensHit = worldToScreen(0, objH, viewport);
        const center = worldToScreen(0, 0, viewport);

        if (activeLayers.has('rays')) {
          ctx.strokeStyle = '#fb7185';
          ctx.lineWidth = 1.8;
          ctx.setLineDash(state.imageType < 0 ? [5, 4] : []);
          ctx.beginPath();
          ctx.moveTo(oTip.x, oTip.y);
          ctx.lineTo(lensHit.x, lensHit.y);
          ctx.lineTo(iTip.x, iTip.y);
          ctx.moveTo(oTip.x, oTip.y);
          ctx.lineTo(center.x, center.y);
          ctx.lineTo(iTip.x, iTip.y);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        ctx.strokeStyle = state.imageType > 0 ? '#4ade80' : '#a78bfa';
        ctx.lineWidth = 3.5;
        ctx.setLineDash(state.imageType < 0 ? [4, 3] : []);
        ctx.beginPath();
        ctx.moveTo(iBase.x, iBase.y);
        ctx.lineTo(iTip.x, iTip.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      const hud = worldToScreen(0, 1.45, viewport);
      ctx.fillStyle = ink;
      ctx.font = '700 12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        `f=${params.focalLengthCm}cm | u=${params.objectDistCm}cm | v=${state.imageType === 0 ? '∞' : state.imageDistCm.toFixed(1) + 'cm'} | ${state.imageType > 0 ? '倒立实像' : state.imageType < 0 ? '正立虚像' : '焦点不成像'} (m=${state.magnification.toFixed(2)})`,
        hud.x,
        hud.y
      );
      ctx.restore();
    }
  },
};
