import {
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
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
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 16) return;
  const ux = dx / len;
  const uy = dy / len;
  const mx = (x1 + x2) * 0.55;
  const my = (y1 + y2) * 0.55;
  const h = 7;
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(mx + ux * h * 0.5, my + uy * h * 0.5);
  ctx.lineTo(mx - ux * h * 0.6 - uy * h * 0.45, my - uy * h * 0.6 + ux * h * 0.45);
  ctx.lineTo(mx - ux * h * 0.6 + uy * h * 0.45, my - uy * h * 0.6 - ux * h * 0.45);
  ctx.closePath();
  ctx.fill();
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
    const objX = -clamp(params.objectDistCm / 32, 0.2, 2.3);
    return [
      {
        id: 'drag-object-u',
        label: `左右拖蜡烛本体调物距 u = ${params.objectDistCm} cm`,
        position: { x: objX, y: 0.55 },
        origin: { x: objX, y: 0 },
        hitSegment: { from: { x: objX, y: -0.05 }, to: { x: objX, y: 0.65 } },
        showLabelWhenIdle: false,
        requiredLayer: 'rays',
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

      const scaleCm = 1 / 32;
      const fX = params.focalLengthCm * scaleCm;
      const uX = -clamp(params.objectDistCm * scaleCm, 0.16, 2.32);
      const objH = 0.56;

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
      }

      // 发光蜡烛物体（带滑块底座与暖色烛焰）
      const oBase = worldToScreen(uX, 0, viewport);
      const oTip = worldToScreen(uX, objH, viewport);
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
      ctx.fillText(`物 u=${params.objectDistCm}cm`, oTip.x, oTip.y - 12);

      // 成像与特征主光线追踪
      const lensHit = worldToScreen(0, objH, viewport);
      const center = worldToScreen(0, 0, viewport);
      const fpRight = worldToScreen(fX, 0, viewport);

      if (state.imageType !== 0) {
        const vX = clamp(state.imageDistCm * scaleCm, -2.36, 2.36);
        const imgH = clamp(-objH * (state.imageDistCm / params.objectDistCm), -1.12, 1.12);
        const iBase = worldToScreen(vX, 0, viewport);
        const iTip = worldToScreen(vX, imgH, viewport);

        if (activeLayers.has('rays')) {
          // 实光线（红）
          ctx.strokeStyle = accentRose;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(oTip.x, oTip.y);
          ctx.lineTo(lensHit.x, lensHit.y);
          if (state.imageType > 0) {
            ctx.lineTo(iTip.x, iTip.y);
            ctx.moveTo(oTip.x, oTip.y);
            ctx.lineTo(center.x, center.y);
            ctx.lineTo(iTip.x, iTip.y);
          } else {
            // 虚像：右侧发散出射实光线
            const outR1 = { x: axisR.x, y: lensHit.y + ((fpRight.y - lensHit.y) / Math.max(1, fpRight.x - lensHit.x)) * (axisR.x - lensHit.x) };
            const outR2 = { x: axisR.x, y: center.y + ((center.y - oTip.y) / Math.max(1, center.x - oTip.x)) * (axisR.x - center.x) };
            ctx.lineTo(outR1.x, outR1.y);
            ctx.moveTo(oTip.x, oTip.y);
            ctx.lineTo(outR2.x, outR2.y);
          }
          ctx.stroke();
          drawRayArrowHead(ctx, oTip.x, oTip.y, lensHit.x, lensHit.y, accentRose);

          // 虚像反向延长虚线
          if (state.imageType < 0) {
            ctx.strokeStyle = accentViolet;
            ctx.setLineDash([5, 4]);
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(lensHit.x, lensHit.y);
            ctx.lineTo(iTip.x, iTip.y);
            ctx.moveTo(center.x, center.y);
            ctx.lineTo(iTip.x, iTip.y);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }

        // 像箭头（实像带承接光屏底板，虚像半透明虚线）
        const imgCol = state.imageType > 0 ? accentGreen : accentViolet;
        if (state.imageType > 0) {
          ctx.strokeStyle = isPaper ? '#64748b' : 'rgba(148,163,184,0.6)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(iBase.x, railY - 6);
          ctx.lineTo(iBase.x, iTip.y + (imgH < 0 ? 12 : -12));
          ctx.stroke();
        }
        ctx.strokeStyle = imgCol;
        ctx.lineWidth = 4;
        ctx.setLineDash(state.imageType < 0 ? [5, 3] : []);
        ctx.beginPath();
        ctx.moveTo(iBase.x, iBase.y);
        ctx.lineTo(iTip.x, iTip.y);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = imgCol;
        ctx.font = labFont(10.5, viewport, 700, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = imgH < 0 ? 'top' : 'bottom';
        ctx.fillText(
          `${state.imageType > 0 ? '实像' : '虚像'} v=${state.imageDistCm.toFixed(1)}cm (m=${state.magnification.toFixed(2)})`,
          iTip.x,
          iTip.y + (imgH < 0 ? 10 : -10)
        );
      } else if (activeLayers.has('rays')) {
        // u = f 平行出射光
        ctx.strokeStyle = accentRose;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(oTip.x, oTip.y);
        ctx.lineTo(lensHit.x, lensHit.y);
        ctx.lineTo(axisR.x, lensHit.y + (fpRight.y - lensHit.y) * 2.4);
        ctx.moveTo(oTip.x, oTip.y);
        ctx.lineTo(axisR.x, center.y + ((center.y - oTip.y) / Math.max(1, center.x - oTip.x)) * (axisR.x - center.x));
        ctx.stroke();
      }
      ctx.restore();
    }
  },
};
