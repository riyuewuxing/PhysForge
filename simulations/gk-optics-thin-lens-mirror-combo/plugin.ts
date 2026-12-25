import {
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type DiagramPrimitive,
  type DirectScalarGroup,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  drawInstrumentPanel,
  labFont,
} from '../textbookVisualKit.js';
import {
  opticsComboEngine,
  type OpticsComboParams,
  type OpticsComboState,
} from './engine.js';
import {
  cmToWorld,
  computeRayArrowGeometry,
  computeThinLensGeometry,
  placeOpticsLabel,
  THIN_LENS_OBJECT_HEIGHT_CM,
  THIN_LENS_WORLD_PER_CM,
  type ScreenBox,
  type ScreenSegment,
} from './lensGeometry.js';
import { opticsComboPresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function drawRayArrowHead(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string
): void {
  const arrow = computeRayArrowGeometry(x1, y1, x2, y2, 0.55, 7);
  if (!arrow) return;
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(arrow.tip.x, arrow.tip.y);
  ctx.lineTo(arrow.left.x, arrow.left.y);
  ctx.lineTo(arrow.right.x, arrow.right.y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawRoundedLabelPill(
  ctx: CanvasRenderingContext2D,
  text: string,
  box: ScreenBox,
  color: string,
  isPaper: boolean
): void {
  ctx.save();
  ctx.fillStyle = isPaper ? 'rgba(255,255,255,0.94)' : 'rgba(15,23,42,0.90)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(box.left, box.top, box.right - box.left, box.bottom - box.top, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, box.left + 8, (box.top + box.bottom) * 0.5);
  ctx.restore();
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
    { key: 'refractiveIndexN', kind: 'number', label: '介质折射率 n', unit: '', min: 1.15, max: 2.2, step: 0.01, defaultValue: 1.33 },
    { key: 'sourceDepthM', kind: 'number', label: '点光源水深 H', unit: 'm', min: 0.4, max: 1.8, step: 0.1, defaultValue: 1.2 },
    { key: 'focalLengthCm', kind: 'number', label: '凸透镜焦距 f', unit: 'cm', min: 10, max: 35, step: 2, defaultValue: 20 },
    { key: 'objectDistCm', kind: 'number', label: '物距 u', unit: 'cm', min: 6, max: 70, step: 1, defaultValue: 30 },
    { key: 'screenDistCm', kind: 'number', label: '光屏位置 s', unit: 'cm', min: 10, max: 260, step: 2, defaultValue: 60 },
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
  classroomStatic: () => true,

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    if (params.mode === 'water-tir-circle') {
      return [
        {
          id: 'optics-medium-n',
          label: `介质折射率 n=${params.refractiveIndexN.toFixed(2)}`,
          keys: ['refractiveIndexN'],
          position: { x: 1.75, y: 1.15 },
          requiredLayer: 'rays',
        },
      ];
    }
    return [
      {
        id: 'optics-lens-f',
        label: `凸透镜焦距 f=${params.focalLengthCm}cm`,
        keys: ['focalLengthCm'],
        position: { x: 1.65, y: 1.15 },
        requiredLayer: 'rays',
      },
    ];
  },

  getControlHandles(_state, params): ControlHandle[] {
    if (params.mode === 'water-tir-circle') {
      const sy = 0.35 - params.sourceDepthM;
      return [
        {
          id: 'drag-source-depth',
          label: `上下拖水下光源调深度 H = ${params.sourceDepthM.toFixed(1)} m`,
          position: { x: 0, y: sy },
          origin: { x: 0, y: 0.35 },
          hitSegment: { from: { x: 0, y: 0.35 }, to: { x: 0, y: sy } },
          showLabelWhenIdle: false,
          requiredLayer: 'rays',
          handleKind: 'point',
          color: '#fbbf24',
          onDrag(worldPos) {
            return { sourceDepthM: clamp(Math.round((0.35 - worldPos.y) * 10) / 10, 0.4, 1.8) };
          },
        },
      ];
    }
    const geom = computeThinLensGeometry({
      focalLengthCm: params.focalLengthCm,
      objectDistCm: params.objectDistCm,
      screenDistCm: params.screenDistCm,
    });
    const objBaseW = cmToWorld(geom.objectBaseCm, geom.worldPerCm);
    const objTipW = cmToWorld(geom.objectTipCm, geom.worldPerCm);
    const handles: ControlHandle[] = [
      {
        id: 'drag-object-u',
        label: `左右拖蜡烛本体调物距 u = ${params.objectDistCm} cm`,
        position: { x: objTipW.x, y: objTipW.y },
        origin: { x: objBaseW.x, y: 0 },
        hitSegment: { from: { x: objBaseW.x, y: -0.05 }, to: { x: objTipW.x, y: objTipW.y + 0.1 } },
        showLabelWhenIdle: false,
        requiredLayer: 'rays',
        handleKind: 'point',
        color: '#fbbf24',
        onDrag(worldPos) {
          return { objectDistCm: clamp(Math.round((-worldPos.x / THIN_LENS_WORLD_PER_CM) / 2) * 2, 6, 70) };
        },
      },
    ];
    if (geom.screenInView) {
      const screenW = cmToWorld({ x: geom.screenDistCm, y: 0 }, geom.worldPerCm);
      handles.push({
        id: 'drag-screen-s',
        label: `左右拖光屏调像屏位置 s = ${geom.screenDistCm.toFixed(0)} cm`,
        position: { x: screenW.x, y: -0.82 },
        origin: { x: screenW.x, y: 0 },
        hitSegment: { from: { x: screenW.x, y: -1.1 }, to: { x: screenW.x, y: 0.72 } },
        showLabelWhenIdle: false,
        requiredLayer: 'rays',
        handleKind: 'point',
        color: '#4ade80',
        onDrag(worldPos) {
          return { screenDistCm: clamp(Math.round((worldPos.x / THIN_LENS_WORLD_PER_CM) / 2) * 2, 10, 260) };
        },
      });
    }
    return handles;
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
    const screenLatex =
      state.screenStatus === 'real-sharp'
        ? `s = ${state.screenDistCm.toFixed(0)}\\,\\text{cm}\\ (\\text{清晰承接实像})`
        : state.screenStatus === 'real-blurred'
          ? `s = ${state.screenDistCm.toFixed(0)}\\,\\text{cm}\\ (\\text{离焦，需移至 } ${state.imageDistCm!.toFixed(1)}\\,\\text{cm})`
          : state.screenStatus === 'virtual-unreceivable'
            ? `s = ${state.screenDistCm.toFixed(0)}\\,\\text{cm}\\ (\\text{虚像不可承接})`
            : `s = ${state.screenDistCm.toFixed(0)}\\,\\text{cm}\\ (\\text{出射平行，无有限像})`;

    return [
      {
        id: 'thin-lens-gauss',
        label: '高斯薄透镜成像与带符号放大率',
        latex: '\\frac{1}{u} + \\frac{1}{v} = \\frac{1}{f},\\quad M = -\\frac{v}{u}',
        substitutedLatex:
          state.imageType === 0 || state.imageDistCm === null || state.signedMagnification === null
            ? `u = f = ${params.focalLengthCm}\\,\\text{cm} \\Rightarrow \\text{无有限像（出射平行）}`
            : `v = ${state.imageDistCm.toFixed(1)}\\,\\text{cm}\\ (${state.imageType > 0 ? '\\text{倒立实像}' : '\\text{正立虚像}'}),\\quad M = ${state.signedMagnification >= 0 ? '+' : ''}${state.signedMagnification.toFixed(2)}`,
      },
      {
        id: 'thin-lens-screen',
        label: '光屏位置与清晰度判定',
        latex: 's = v\\ (\\text{仅实像 } v > 0\\ \\text{可承接})',
        substitutedLatex: screenLatex,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    if (params.mode === 'water-tir-circle') {
      return {
        width: 820,
        height: 520,
        viewBox: { minX: -2.6, maxX: 2.6, minY: -1.8, maxY: 1.8 },
        title: '水下点光源全反射透光圆与视深示意图',
        primitives: [
          { kind: 'line', x1: -2.4, y1: 0.35, x2: 2.4, y2: 0.35 },
          { kind: 'circle', cx: 0, cy: 0.35 - params.sourceDepthM, r: 0.08, fill: true },
          {
            kind: 'text',
            x: 0,
            y: 1.48,
            text: `C=${state.criticalAngleDeg.toFixed(1)}° | R=${state.escapeRadiusM.toFixed(2)}m | h视=${state.apparentDepthM.toFixed(2)}m`,
            align: 'middle',
          },
        ],
      };
    }

    const geom = computeThinLensGeometry({
      focalLengthCm: params.focalLengthCm,
      objectDistCm: params.objectDistCm,
      screenDistCm: params.screenDistCm,
    });
    const toW = (pt: { x: number; y: number }) => cmToWorld(pt, geom.worldPerCm);
    const objBase = toW(geom.objectBaseCm);
    const objTip = toW(geom.objectTipCm);
    const primitives: DiagramPrimitive[] = [
      { kind: 'line', x1: -2.4, y1: 0, x2: 2.4, y2: 0, dashed: true },
      { kind: 'line', x1: 0, y1: -1.08, x2: 0, y2: 1.08 },
      { kind: 'arrow', x1: objBase.x, y1: objBase.y, x2: objTip.x, y2: objTip.y, label: `u=${params.objectDistCm}cm` },
    ];
    for (const bundle of [geom.parallelRay, geom.centralRay, geom.focalRay]) {
      if (!bundle) continue;
      const i1 = toW(bundle.incident.from);
      const i2 = toW(bundle.incident.to);
      primitives.push({ kind: 'line', x1: i1.x, y1: i1.y, x2: i2.x, y2: i2.y });
      if (bundle.outgoing) {
        const o1 = toW(bundle.outgoing.from);
        const o2 = toW(bundle.outgoing.to);
        primitives.push({ kind: 'line', x1: o1.x, y1: o1.y, x2: o2.x, y2: o2.y });
      }
      if (bundle.virtualExtension) {
        const v1 = toW(bundle.virtualExtension.from);
        const v2 = toW(bundle.virtualExtension.to);
        primitives.push({ kind: 'line', x1: v1.x, y1: v1.y, x2: v2.x, y2: v2.y, dashed: true });
      }
    }
    if (geom.imageInView && geom.imagePointCm && geom.signedMagnification !== null && geom.imageDistCm !== null) {
      const iBase = toW({ x: geom.imagePointCm.x, y: 0 });
      const iTip = toW(geom.imagePointCm);
      primitives.push({
        kind: 'arrow',
        x1: iBase.x,
        y1: iBase.y,
        x2: iTip.x,
        y2: iTip.y,
        dashed: geom.imageType < 0,
        label: `v=${geom.imageDistCm.toFixed(1)}cm, M=${geom.signedMagnification >= 0 ? '+' : ''}${geom.signedMagnification.toFixed(2)}`,
      });
    }
    const headerSummary =
      geom.imageType === 0 || geom.imageDistCm === null || geom.signedMagnification === null
        ? `f=${params.focalLengthCm}cm | u=${params.objectDistCm}cm | 无有限像（出射平行）`
        : `f=${params.focalLengthCm}cm | u=${params.objectDistCm}cm | v=${geom.imageDistCm.toFixed(1)}cm | M=${geom.signedMagnification >= 0 ? '+' : ''}${geom.signedMagnification.toFixed(2)}`;
    primitives.push({ kind: 'text', x: 0, y: 1.48, text: headerSummary, align: 'middle' });
    return {
      width: 820,
      height: 520,
      viewBox: { minX: -2.6, maxX: 2.6, minY: -1.8, maxY: 1.8 },
      title: '薄凸透镜主光路与成像示意图',
      primitives,
    };
  },

  renderCanvas(ctx, state, params, viewport, activeLayers) {
    const isPaper = viewport.theme === 'projector';
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentViolet = isPaper ? '#6d28d9' : '#a78bfa';

    if (params.mode === 'water-tir-circle') {
      const surfaceY = 0.35;
      const boxTL = worldToScreen(-2.55, 1.56, viewport);
      const boxBR = worldToScreen(2.55, -1.72, viewport);
      drawInstrumentPanel(
        ctx,
        boxTL.x,
        boxTL.y,
        boxBR.x - boxTL.x,
        boxBR.y - boxTL.y,
        `水下全反射透光圆与视深实验槽 · n = ${params.refractiveIndexN.toFixed(2)} | C = ${state.criticalAngleDeg.toFixed(1)}°`,
        isPaper,
        viewport
      );

      const wTL = worldToScreen(-2.42, surfaceY, viewport);
      const wBR = worldToScreen(2.42, -1.62, viewport);
      ctx.save();

      // 空气介质标牌
      ctx.fillStyle = muted;
      ctx.font = labFont(10.5, viewport, 600, false);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText('空气 (n₀ = 1.00)', wTL.x + 10, wTL.y - 10);

      // 立体光学玻璃水槽水体渐变
      const waterGrad = ctx.createLinearGradient(0, wTL.y, 0, wBR.y);
      waterGrad.addColorStop(0, isPaper ? 'rgba(56,189,248,0.22)' : 'rgba(14,165,233,0.24)');
      waterGrad.addColorStop(1, isPaper ? 'rgba(2,132,199,0.34)' : 'rgba(8,47,73,0.68)');
      ctx.fillStyle = waterGrad;
      ctx.fillRect(wTL.x, wTL.y, wBR.x - wTL.x, wBR.y - wTL.y);

      // 玻璃水槽侧壁与底壁厚框
      ctx.strokeStyle = isPaper ? '#64748b' : 'rgba(148,163,184,0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(wTL.x, wTL.y - 16);
      ctx.lineTo(wTL.x, wBR.y);
      ctx.lineTo(wBR.x, wBR.y);
      ctx.lineTo(wBR.x, wTL.y - 16);
      ctx.stroke();

      // 介质折射率角标
      ctx.fillStyle = accentBlue;
      ctx.font = labFont(10.5, viewport, 700, true);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`介质 n = ${params.refractiveIndexN.toFixed(2)}`, wTL.x + 10, wBR.y - 8);

      // 水面高光线
      ctx.strokeStyle = accentBlue;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wTL.x, wTL.y);
      ctx.lineTo(wBR.x, wTL.y);
      ctx.stroke();

      const srcY = surfaceY - params.sourceDepthM;
      const srcPt = worldToScreen(0, srcY, viewport);
      const appPt = worldToScreen(0, surfaceY - state.apparentDepthM, viewport);
      const rClamped = clamp(state.escapeRadiusM, 0.25, 2.28);
      const leftCrit = worldToScreen(-rClamped, surfaceY, viewport);
      const rightCrit = worldToScreen(rClamped, surfaceY, viewport);
      const surfCenter = worldToScreen(0, surfaceY, viewport);
      const rPx = Math.abs(rightCrit.x - surfCenter.x);

      // 水面透视发光透光圆盘（椭圆）
      const diskGrad = ctx.createRadialGradient(surfCenter.x, surfCenter.y, 4, surfCenter.x, surfCenter.y, Math.max(12, rPx));
      diskGrad.addColorStop(0, 'rgba(74,222,128,0.52)');
      diskGrad.addColorStop(0.75, 'rgba(74,222,128,0.22)');
      diskGrad.addColorStop(1, 'rgba(74,222,128,0.06)');
      ctx.fillStyle = diskGrad;
      ctx.strokeStyle = accentGreen;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(surfCenter.x, surfCenter.y, rPx, Math.max(8, rPx * 0.14), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 中轴法线与右侧临界点法线
      ctx.strokeStyle = muted;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(surfCenter.x, wTL.y - 30);
      ctx.lineTo(surfCenter.x, srcPt.y);
      ctx.moveTo(rightCrit.x, rightCrit.y - 32);
      ctx.lineTo(rightCrit.x, rightCrit.y + 42);
      ctx.stroke();
      ctx.setLineDash([]);

      if (activeLayers.has('rays')) {
        // 内部折射出射光线（±0.5 R 处，展示折离法线）
        for (const sgn of [-1, 1] as const) {
          const hitX = sgn * rClamped * 0.48;
          const hitPt = worldToScreen(hitX, surfaceY, viewport);
          const sinI = Math.sin(Math.atan2(Math.abs(hitX), params.sourceDepthM));
          const sinR = clamp(params.refractiveIndexN * sinI, 0, 0.98);
          const angR = Math.asin(sinR);
          const outPt = worldToScreen(hitX + sgn * 0.65 * Math.sin(angR), surfaceY + 0.65 * Math.cos(angR), viewport);
          ctx.strokeStyle = accentGreen;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(srcPt.x, srcPt.y);
          ctx.lineTo(hitPt.x, hitPt.y);
          ctx.lineTo(outPt.x, outPt.y);
          ctx.stroke();
          drawRayArrowHead(ctx, srcPt.x, srcPt.y, hitPt.x, hitPt.y, accentGreen);
          drawRayArrowHead(ctx, hitPt.x, hitPt.y, outPt.x, outPt.y, accentGreen);
        }

        // 左右临界光线（沿水面掠射）
        ctx.strokeStyle = accentAmber;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(srcPt.x, srcPt.y);
        ctx.lineTo(leftCrit.x, leftCrit.y);
        ctx.lineTo(wTL.x, leftCrit.y);
        ctx.moveTo(srcPt.x, srcPt.y);
        ctx.lineTo(rightCrit.x, rightCrit.y);
        ctx.lineTo(wBR.x, rightCrit.y);
        ctx.stroke();
        drawRayArrowHead(ctx, srcPt.x, srcPt.y, rightCrit.x, rightCrit.y, accentAmber);
        drawRayArrowHead(ctx, srcPt.x, srcPt.y, leftCrit.x, leftCrit.y, accentAmber);

        // 超过临界角发生全反射（红线折返水底）
        const overX = clamp(rClamped + 0.42, 0.6, 2.28);
        const overHit = worldToScreen(overX, surfaceY, viewport);
        const overRefl = worldToScreen(Math.min(2.38, overX * 1.95), srcY, viewport);
        ctx.strokeStyle = accentRose;
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(srcPt.x, srcPt.y);
        ctx.lineTo(overHit.x, overHit.y);
        ctx.lineTo(overRefl.x, overRefl.y);
        ctx.stroke();
        ctx.setLineDash([]);
        drawRayArrowHead(ctx, overHit.x, overHit.y, overRefl.x, overRefl.y, accentRose);
      }

      // 发光水下点光源 S 与近轴视深虚像 S'
      const sGlow = ctx.createRadialGradient(srcPt.x, srcPt.y, 2, srcPt.x, srcPt.y, 18);
      sGlow.addColorStop(0, '#fef9c3');
      sGlow.addColorStop(0.5, 'rgba(250,204,21,0.75)');
      sGlow.addColorStop(1, 'rgba(250,204,21,0)');
      ctx.fillStyle = sGlow;
      ctx.beginPath();
      ctx.arc(srcPt.x, srcPt.y, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(srcPt.x, srcPt.y, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 虚像视深圆环
      ctx.fillStyle = isPaper ? '#ffffff' : '#0f172a';
      ctx.strokeStyle = accentGreen;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(appPt.x, appPt.y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (activeLayers.has('annotations')) {
        ctx.font = labFont(11, viewport, 700, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = accentAmber;
        ctx.fillText(`真实光源 H = ${params.sourceDepthM.toFixed(1)} m`, srcPt.x, srcPt.y + 12);

        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = accentGreen;
        ctx.fillText(`视深虚像 h_视 = ${state.apparentDepthM.toFixed(2)} m`, appPt.x + 12, appPt.y);

        // 水面透光圆参数胶囊
        const hud = worldToScreen(0, 1.05, viewport);
        const hudText = `透光半径 R = ${state.escapeRadiusM.toFixed(2)} m  ·  透光圆面积 S = ${state.escapeAreaM2.toFixed(2)} m²`;
        const hw = ctx.measureText(hudText).width + 20;
        ctx.fillStyle = isPaper ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.84)';
        ctx.strokeStyle = accentGreen;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(hud.x - hw * 0.5, hud.y - 12, hw, 24, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = accentGreen;
        ctx.textAlign = 'center';
        ctx.fillText(hudText, hud.x, hud.y);
      }
      ctx.restore();
    } else {
      // === 模式二：精密光学导轨 + 立体玻璃双凸透镜 + 发光蜡烛动态成像 ===
      const boxTL = worldToScreen(-2.55, 1.56, viewport);
      const boxBR = worldToScreen(2.55, -1.72, viewport);
      drawInstrumentPanel(
        ctx,
        boxTL.x,
        boxTL.y,
        boxBR.x - boxTL.x,
        boxBR.y - boxTL.y,
        `高斯薄凸透镜光具座 · f=${params.focalLengthCm}cm | u=${params.objectDistCm}cm | ${state.imageType > 0 ? '倒立实像' : state.imageType < 0 ? '正立虚像' : '焦点平行不成像'}`,
        isPaper,
        viewport
      );

      const axisL = worldToScreen(-2.42, 0, viewport);
      const axisR = worldToScreen(2.42, 0, viewport);
      const lensTop = worldToScreen(0, 1.08, viewport);
      const lensBot = worldToScreen(0, -1.08, viewport);
      const railY = worldToScreen(0, -1.26, viewport).y;

      ctx.save();
      // 铝合金光学导轨底座与 cm 刻度线
      const railGrad = ctx.createLinearGradient(0, railY - 8, 0, railY + 12);
      railGrad.addColorStop(0, isPaper ? '#cbd5e1' : '#475569');
      railGrad.addColorStop(1, isPaper ? '#94a3b8' : '#1e293b');
      ctx.fillStyle = railGrad;
      ctx.strokeStyle = isPaper ? '#64748b' : '#64748b';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(axisL.x, railY - 6, axisR.x - axisL.x, 16, 4);
      ctx.fill();
      ctx.stroke();

      // 主光轴点划线
      ctx.strokeStyle = muted;
      ctx.setLineDash([8, 4, 2, 4]);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(axisL.x, axisL.y);
      ctx.lineTo(axisR.x, axisR.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // 立体光学玻璃双凸透镜（双二次贝塞尔曲面 + 玻璃渐变 + 高光）
      const lensHalfW = 14;
      const lensGrad = ctx.createLinearGradient(lensTop.x - lensHalfW, 0, lensTop.x + lensHalfW, 0);
      lensGrad.addColorStop(0, 'rgba(56,189,248,0.16)');
      lensGrad.addColorStop(0.5, 'rgba(186,230,253,0.42)');
      lensGrad.addColorStop(1, 'rgba(56,189,248,0.18)');
      ctx.fillStyle = lensGrad;
      ctx.strokeStyle = accentBlue;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(lensTop.x, lensTop.y);
      ctx.quadraticCurveTo(lensTop.x + lensHalfW * 1.45, axisL.y, lensBot.x, lensBot.y);
      ctx.quadraticCurveTo(lensTop.x - lensHalfW * 1.45, axisL.y, lensTop.x, lensTop.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 透镜支架立柱
      ctx.strokeStyle = isPaper ? '#475569' : '#94a3b8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(lensBot.x, lensBot.y);
      ctx.lineTo(lensBot.x, railY - 6);
      ctx.stroke();

      const geom = computeThinLensGeometry({
        focalLengthCm: params.focalLengthCm,
        objectDistCm: params.objectDistCm,
        screenDistCm: params.screenDistCm,
        objectHeightCm: THIN_LENS_OBJECT_HEIGHT_CM,
      });
      const toScreenCm = (pt: { x: number; y: number }) => {
        const w = cmToWorld(pt, geom.worldPerCm);
        return worldToScreen(w.x, w.y, viewport);
      };

      const fX = geom.focalLengthCm * geom.worldPerCm;
      const obstacleSegments: ScreenSegment[] = [
        // 透镜本体中线及立柱
        { x1: lensTop.x, y1: lensTop.y, x2: lensBot.x, y2: railY - 6 },
      ];
      const obstacleBoxes: ScreenBox[] = [
        // 导轨底座
        { left: axisL.x, right: axisR.x, top: railY - 12, bottom: railY + 12 },
        // 双凸透镜玻璃体
        { left: lensTop.x - lensHalfW - 3, right: lensTop.x + lensHalfW + 3, top: lensTop.y - 4, bottom: lensBot.y + 4 },
        // 叠加浮层避让区
        ...(viewport.overlayOcclusions ?? []),
      ];
      // 右上直控焦距浮标避让（凸透镜焦距 f=...）
      const scalarAnchor = worldToScreen(1.65, 1.15, viewport);
      obstacleBoxes.push({
        left: scalarAnchor.x - 84,
        right: scalarAnchor.x + 84,
        top: scalarAnchor.y - 24,
        bottom: scalarAnchor.y + 24,
      });

      const panelBounds: ScreenBox = {
        left: boxTL.x + 12,
        right: boxBR.x - 12,
        top: boxTL.y + 38,
        bottom: boxBR.y - 8,
      };

      // 焦点 F、2F 金属刻标
      for (const [fx, tag] of [
        [-fX, 'F'],
        [fX, "F'"],
        [-2 * fX, '2F'],
        [2 * fX, "2F'"],
      ] as const) {
        if (Math.abs(fx) > 2.38) continue;
        const fp = worldToScreen(fx, 0, viewport);
        ctx.fillStyle = accentBlue;
        ctx.beginPath();
        ctx.arc(fp.x, fp.y, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = ink;
        ctx.font = labFont(10.5, viewport, 700, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(tag, fp.x, fp.y + 8);
        const tw = ctx.measureText(tag).width;
        obstacleBoxes.push({ left: fp.x - tw * 0.5 - 2, right: fp.x + tw * 0.5 + 2, top: fp.y - 4, bottom: fp.y + 22 });
      }

      // 发光蜡烛物体（按统一等比坐标定位）
      const oBase = toScreenCm(geom.objectBaseCm);
      const oTip = toScreenCm(geom.objectTipCm);
      obstacleSegments.push({ x1: oBase.x, y1: oTip.y - 9, x2: oBase.x, y2: railY - 6 });
      ctx.strokeStyle = muted;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(oBase.x, oBase.y);
      ctx.lineTo(oBase.x, railY - 6);
      ctx.stroke();
      ctx.fillStyle = accentAmber;
      ctx.fillRect(oBase.x - 10, railY - 12, 20, 8);

      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(oBase.x, oBase.y);
      ctx.lineTo(oTip.x, oTip.y + 6);
      ctx.stroke();
      // 发光烛焰
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.ellipse(oTip.x, oTip.y, 5, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = accentAmber;
      ctx.font = labFont(10.5, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      const objLabel = `物 u=${params.objectDistCm}cm`;
      ctx.fillText(objLabel, oTip.x, oTip.y - 12);
      const objLabelW = ctx.measureText(objLabel).width;
      obstacleBoxes.push({ left: oTip.x - objLabelW * 0.5 - 2, right: oTip.x + objLabelW * 0.5 + 2, top: oTip.y - 26, bottom: oTip.y - 8 });

      // 可移动光屏（仅在光具座可视范围内按真实坐标绘制；屏外时在右缘给出位置状态）
      if (geom.screenInView) {
        const sBase = toScreenCm({ x: geom.screenDistCm, y: 0 });
        const sTop = toScreenCm({ x: geom.screenDistCm, y: 31 });
        const sBot = toScreenCm({ x: geom.screenDistCm, y: -33 });
        const sharp = geom.screenStatus === 'real-sharp';
        const screenColor = sharp
          ? accentGreen
          : geom.screenStatus === 'real-blurred'
            ? accentAmber
            : muted;
        obstacleSegments.push({ x1: sBase.x, y1: sTop.y, x2: sBase.x, y2: sBot.y });

        ctx.save();
        ctx.strokeStyle = screenColor;
        ctx.lineWidth = sharp ? 3.5 : 2.2;
        ctx.setLineDash(sharp ? [] : [5, 3]);
        ctx.beginPath();
        ctx.moveTo(sBase.x, sTop.y);
        ctx.lineTo(sBase.x, sBot.y);
        ctx.stroke();
        ctx.setLineDash([]);
        // 光屏底滑块
        ctx.fillStyle = screenColor;
        ctx.fillRect(sBase.x - 9, railY - 12, 18, 8);
        ctx.font = labFont(10, viewport, 700, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const screenTag = sharp
          ? `光屏 s=${geom.screenDistCm.toFixed(0)}cm（清晰）`
          : geom.screenStatus === 'real-blurred'
            ? `光屏 s=${geom.screenDistCm.toFixed(0)}cm（模糊）`
            : geom.screenStatus === 'virtual-unreceivable'
              ? `光屏 s=${geom.screenDistCm.toFixed(0)}cm（虚像不可承接）`
              : `光屏 s=${geom.screenDistCm.toFixed(0)}cm（平行光无像）`;
        const sTagX = clamp(sBase.x, axisL.x + 84, axisR.x - 84);
        const sTagW = ctx.measureText(screenTag).width;
        ctx.fillText(screenTag, sTagX, railY + 14);
        obstacleBoxes.push({ left: sTagX - sTagW * 0.5 - 3, right: sTagX + sTagW * 0.5 + 3, top: railY + 12, bottom: railY + 30 });
        ctx.restore();
      } else {
        const rightTagPt = worldToScreen(2.36, -1.48, viewport);
        const sharp = geom.screenStatus === 'real-sharp';
        ctx.save();
        ctx.fillStyle = sharp ? accentGreen : muted;
        ctx.font = labFont(10, viewport, 700, true);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        const outTag = sharp
          ? `光屏位于右侧屏外 s=${geom.screenDistCm.toFixed(0)}cm（清晰承接实像）`
          : geom.screenStatus === 'real-blurred'
            ? `光屏位于右侧屏外 s=${geom.screenDistCm.toFixed(0)}cm（未到像面 v=${geom.imageDistCm!.toFixed(1)}cm）`
            : geom.screenStatus === 'virtual-unreceivable'
              ? `光屏 s=${geom.screenDistCm.toFixed(0)}cm（虚像不可承接）`
              : `光屏 s=${geom.screenDistCm.toFixed(0)}cm（平行射出无有限像）`;
        const outTagW = ctx.measureText(outTag).width;
        ctx.fillText(outTag, rightTagPt.x, railY + 14);
        obstacleBoxes.push({ left: rightTagPt.x - outTagW - 3, right: rightTagPt.x + 3, top: railY + 12, bottom: railY + 30 });
        ctx.restore();
      }

      // 真实主光线追踪（统一等比投影 + 可视矩形精确裁剪，绝不扭曲斜率）
      if (activeLayers.has('rays')) {
        const bundles = [
          { ray: geom.parallelRay, color: accentRose },
          { ray: geom.centralRay, color: accentRose },
          ...(geom.focalRay ? [{ ray: geom.focalRay, color: isPaper ? '#c2410c' : '#fb923c' }] : []),
        ];
        for (const { ray, color } of bundles) {
          const i1 = toScreenCm(ray.incident.from);
          const i2 = toScreenCm(ray.incident.to);
          obstacleSegments.push({ x1: i1.x, y1: i1.y, x2: i2.x, y2: i2.y });
          ctx.strokeStyle = color;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(i1.x, i1.y);
          ctx.lineTo(i2.x, i2.y);
          if (ray.outgoing) {
            const o1 = toScreenCm(ray.outgoing.from);
            const o2 = toScreenCm(ray.outgoing.to);
            obstacleSegments.push({ x1: o1.x, y1: o1.y, x2: o2.x, y2: o2.y });
            ctx.moveTo(o1.x, o1.y);
            ctx.lineTo(o2.x, o2.y);
          }
          ctx.stroke();
          drawRayArrowHead(ctx, i1.x, i1.y, i2.x, i2.y, color);
          if (ray.outgoing) {
            const o1 = toScreenCm(ray.outgoing.from);
            const o2 = toScreenCm(ray.outgoing.to);
            drawRayArrowHead(ctx, o1.x, o1.y, o2.x, o2.y, color);
          }

          if (ray.virtualExtension) {
            const v1 = toScreenCm(ray.virtualExtension.from);
            const v2 = toScreenCm(ray.virtualExtension.to);
            obstacleSegments.push({ x1: v1.x, y1: v1.y, x2: v2.x, y2: v2.y });
            ctx.save();
            ctx.strokeStyle = accentViolet;
            ctx.setLineDash([5, 4]);
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(v1.x, v1.y);
            ctx.lineTo(v2.x, v2.y);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
          }
        }
      }

      // 像箭头（仅当真实像点落在可视矩形内按真坐标绘制；屏外则显示真实方向与距离提示）
      const commonOpenSlots = (pillW: number, pillH: number) => [
        // 下方导轨外独立读数带（左侧 / 右侧）
        { x: axisL.x, y: railY + 14 },
        { x: axisR.x - pillW, y: railY + 14 },
        // 光具座内部四角留白
        { x: axisL.x + 6, y: panelBounds.top + 8 },
        { x: axisL.x + 6, y: railY - pillH - 22 },
        { x: axisR.x - pillW - 6, y: panelBounds.top + 56 },
        { x: axisR.x - pillW - 6, y: railY - pillH - 22 },
        // 透镜左右中部留白
        { x: lensTop.x + lensHalfW + 18, y: panelBounds.top + 10 },
        { x: lensTop.x - lensHalfW - pillW - 18, y: panelBounds.top + 10 },
        { x: lensTop.x - lensHalfW - pillW - 18, y: railY - pillH - 22 },
        { x: lensTop.x + lensHalfW + 18, y: railY - pillH - 22 },
      ];

      if (geom.imageInView && geom.imagePointCm && geom.imageDistCm !== null && geom.signedMagnification !== null) {
        const iBase = toScreenCm({ x: geom.imagePointCm.x, y: 0 });
        const iTip = toScreenCm(geom.imagePointCm);
        const imgCol = geom.imageType > 0 ? accentGreen : accentViolet;
        obstacleSegments.push({ x1: iBase.x, y1: iBase.y, x2: iTip.x, y2: iTip.y });
        ctx.strokeStyle = imgCol;
        ctx.lineWidth = 4;
        ctx.setLineDash(geom.imageType < 0 ? [5, 3] : []);
        ctx.beginPath();
        ctx.moveTo(iBase.x, iBase.y);
        ctx.lineTo(iTip.x, iTip.y);
        ctx.stroke();
        ctx.setLineDash([]);

        if (activeLayers.has('annotations')) {
          const isDown = geom.imagePointCm.y < 0;
          const labelText = `${geom.imageType > 0 ? '倒立实像' : '正立虚像'} v=${geom.imageDistCm.toFixed(1)}cm (M=${geom.signedMagnification >= 0 ? '+' : ''}${geom.signedMagnification.toFixed(2)})`;
          ctx.save();
          ctx.font = labFont(10.5, viewport, 700, true);
          const pillW = ctx.measureText(labelText).width + 16;
          const pillH = 22;
          const nearCandidates = [
            // 像尖两侧、上下与像杆中段两侧
            { x: iTip.x + 14, y: iTip.y - pillH * 0.5 },
            { x: iTip.x - pillW - 14, y: iTip.y - pillH * 0.5 },
            { x: iTip.x - pillW * 0.5, y: isDown ? iTip.y + 12 : iTip.y - pillH - 12 },
            { x: iTip.x + 14, y: (iBase.y + iTip.y) * 0.5 - pillH * 0.5 },
            { x: iTip.x - pillW - 14, y: (iBase.y + iTip.y) * 0.5 - pillH * 0.5 },
            { x: iTip.x - pillW * 0.5, y: isDown ? iTip.y + 34 : iTip.y - pillH - 34 },
            ...commonOpenSlots(pillW, pillH),
          ];
          const placed = placeOpticsLabel({
            width: pillW,
            height: pillH,
            bounds: panelBounds,
            candidates: nearCandidates,
            obstacleSegments,
            obstacleBoxes,
            fallbackReadoutTopLeft: { x: axisL.x, y: railY + 14 },
            pad: 4,
          });
          drawRoundedLabelPill(ctx, labelText, placed.box, imgCol, isPaper);
          obstacleBoxes.push(placed.box);
          ctx.restore();
        }
      } else if (geom.offscreenHint && activeLayers.has('annotations')) {
        const hint = geom.offscreenHint;
        const isRight = hint.side === 'right';
        const hintColor = hint.imageType > 0 ? accentGreen : accentViolet;
        const hintText = isRight
          ? `→ 倒立实像在右侧屏外：v = +${hint.imageDistCm.toFixed(1)} cm，M = ${hint.signedMagnification.toFixed(2)}`
          : `← 正立虚像在左侧屏外：v = ${hint.imageDistCm.toFixed(1)} cm，M = +${hint.signedMagnification.toFixed(2)}`;
        ctx.save();
        ctx.font = labFont(10.5, viewport, 700, true);
        const pillW = ctx.measureText(hintText).width + 16;
        const pillH = 24;
        const preferred = isRight
          ? [
              { x: axisR.x - pillW - 6, y: worldToScreen(0, 0.52, viewport).y },
              { x: axisR.x - pillW - 6, y: railY - pillH - 22 },
              { x: axisL.x + 6, y: railY + 14 },
            ]
          : [
              { x: axisL.x + 6, y: railY - pillH - 22 },
              { x: axisL.x + 6, y: worldToScreen(0, 0.72, viewport).y },
              { x: axisL.x + 6, y: railY + 14 },
            ];
        const placed = placeOpticsLabel({
          width: pillW,
          height: pillH,
          bounds: panelBounds,
          candidates: [...preferred, ...commonOpenSlots(pillW, pillH)],
          obstacleSegments,
          obstacleBoxes,
          fallbackReadoutTopLeft: { x: axisL.x, y: railY + 14 },
          pad: 4,
        });
        drawRoundedLabelPill(ctx, hintText, placed.box, hintColor, isPaper);
        obstacleBoxes.push(placed.box);
        ctx.restore();
      } else if (geom.imageType === 0 && activeLayers.has('annotations')) {
        const hintText = `u = f = ${params.focalLengthCm} cm：出射光线严格平行，无有限像（光屏不可承接）`;
        ctx.save();
        ctx.font = labFont(10.5, viewport, 700, true);
        const pillW = ctx.measureText(hintText).width + 16;
        const pillH = 24;
        const placed = placeOpticsLabel({
          width: pillW,
          height: pillH,
          bounds: panelBounds,
          candidates: [
            { x: axisL.x + 6, y: railY + 14 },
            { x: axisL.x + 6, y: railY - pillH - 22 },
            { x: axisL.x + 6, y: panelBounds.top + 8 },
            ...commonOpenSlots(pillW, pillH),
          ],
          obstacleSegments,
          obstacleBoxes,
          fallbackReadoutTopLeft: { x: axisL.x, y: railY + 14 },
          pad: 4,
        });
        drawRoundedLabelPill(ctx, hintText, placed.box, accentBlue, isPaper);
        obstacleBoxes.push(placed.box);
        ctx.restore();
      }
      ctx.restore();
    }
  },
};
export default opticsComboPlugin;
