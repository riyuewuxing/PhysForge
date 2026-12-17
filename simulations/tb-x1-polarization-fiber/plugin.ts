import {
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  polarizationFiberEngine,
  type PolarizationFiberParams,
  type PolarizationFiberState,
} from './engine.js';
import { polarizationFiberPresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const polarizationFiberPlugin: SimulationPluginV2<PolarizationFiberParams, PolarizationFiberState> = {
  meta: {
    id: 'tb-x1-polarization-fiber',
    title: '光的偏振、马吕斯定律与光导纤维全反射',
    textbookRef: '人教版 选择性必修一 第四章 第2、5–6节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '实验模式',
      defaultValue: 'polarization',
      options: [
        { label: '光的偏振与马吕斯定律', value: 'polarization' },
        { label: '光导纤维全反射导光', value: 'optical-fiber' },
      ],
    },
    {
      key: 'analyzerAngleDeg',
      kind: 'number',
      label: '检偏器夹角 θ',
      unit: '°',
      min: 0,
      max: 180,
      step: 5,
      defaultValue: 0,
    },
    {
      key: 'coreIndexN1',
      kind: 'number',
      label: '光纤纤芯折射率 n₁',
      min: 1.45,
      max: 1.75,
      step: 0.02,
      defaultValue: 1.52,
    },
    {
      key: 'cladIndexN2',
      kind: 'number',
      label: '光纤包层折射率 n₂',
      min: 1.20,
      max: 1.55,
      step: 0.02,
      defaultValue: 1.40,
    },
    {
      key: 'entryAngleDeg',
      kind: 'number',
      label: '入纤入射角 α_in',
      unit: '°',
      min: 5,
      max: 65,
      step: 1,
      defaultValue: 18,
    },
  ],

  presets: polarizationFiberPresets,

  layers: [
    { id: 'main-apparatus', label: '偏振光路 / 光纤截面导光光路', defaultVisible: true },
    { id: 'law-curve', label: '马吕斯余弦平方曲线 / 临界角分析', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'analyzerRatio', label: '检偏器出射光强 I₂/I₀', unit: '', color: '#fbbf24' },
    { key: 'polarizerRatio', label: '起偏器出射光强 I₁/I₀', unit: '', color: '#38bdf8' },
    { key: 'claddingIncidenceDeg', label: '芯-包界面入射角 θ_i', unit: '°', color: '#4ade80' },
    { key: 'criticalAngleDeg', label: '全反射临界角 C', unit: '°', color: '#fb7185' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.85, maxX: 2.8, minY: -1.62, maxY: 1.68 }),

  engine: polarizationFiberEngine,

  getControlHandles(_state, params): ControlHandle[] {
    if (params.mode === 'polarization') {
      const cx = 0.55;
      const cy = 0.35;
      const r = 0.58;
      const angRad = (params.analyzerAngleDeg * Math.PI) / 180;
      const hx = cx + r * Math.sin(angRad);
      const hy = cy + r * Math.cos(angRad);
      return [
        {
          id: 'drag-analyzer-angle',
          label: `检偏器 θ = ${params.analyzerAngleDeg.toFixed(0)}°`,
          position: { x: hx, y: hy },
          origin: { x: cx, y: cy },
          handleKind: 'angle',
          color: '#fbbf24',
          onDrag(worldPos) {
            const rawDeg = (Math.atan2(Math.abs(worldPos.x - cx), worldPos.y - cy) * 180) / Math.PI;
            const snapped = clamp(Math.round(rawDeg / 5) * 5, 0, 180);
            return { analyzerAngleDeg: snapped };
          },
        },
      ];
    }

    const endX = -1.95;
    const endY = 0.25;
    const rad = (params.entryAngleDeg * Math.PI) / 180;
    const r = 0.68;
    return [
      {
        id: 'drag-entry-angle',
        label: `入纤角 α_in = ${params.entryAngleDeg.toFixed(0)}°`,
        position: { x: endX - r * Math.cos(rad), y: endY - r * Math.sin(rad) },
        origin: { x: endX, y: endY },
        handleKind: 'angle',
        color: '#38bdf8',
        onDrag(worldPos) {
          const raw = (Math.atan2(endY - worldPos.y, endX - worldPos.x) * 180) / Math.PI;
          const nextAlpha = clamp(Math.round(raw), 5, 65);
          return { entryAngleDeg: nextAlpha };
        },
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    if (params.mode === 'polarization') {
      return [
        {
          id: 'malus-law',
          label: '马吕斯定律（偏振证明光是横波）',
          latex: 'I_1 = \\frac{1}{2}I_0,\\quad I_2 = I_1\\cos^2\\theta',
          substitutedLatex: `I_2 = 0.5\\,I_0 \\cdot \\cos^2(${params.analyzerAngleDeg.toFixed(0)}^\\circ) = ${state.analyzerRatio.toFixed(3)}\\,I_0`,
        },
      ];
    }
    return [
      {
        id: 'fiber-tir',
        label: '光纤全反射临界角与数值孔径',
        latex: '\\sin C = \\frac{n_2}{n_1},\\quad \\theta_i = 90^\\circ - \\alpha_{\\text{core}} \\ge C',
        substitutedLatex: `C = ${state.criticalAngleDeg.toFixed(1)}^\\circ,\\quad \\theta_i = ${state.claddingIncidenceDeg.toFixed(1)}^\\circ\\ (${state.isTotalInternalReflection ? '\\ge C,\\text{全反射导光}' : '< C,\\text{包层漏光}'})`,
      },
      {
        id: 'fiber-acceptance',
        label: '最大受光角（数值孔径 NA）',
        latex: '\\sin\\alpha_{\\max} = \\sqrt{n_1^2 - n_2^2}',
        substitutedLatex: `\\text{NA} = ${state.numericalAperture.toFixed(3)},\\quad \\alpha_{\\max} = ${state.maxAcceptanceDeg.toFixed(1)}^\\circ`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    if (params.mode === 'polarization') {
      return {
        width: 820,
        height: 520,
        viewBox: { minX: -2.8, maxX: 2.8, minY: -1.7, maxY: 1.7 },
        title: '光的偏振与马吕斯定律实验装置图',
        primitives: [
          { kind: 'line', x1: -2.3, y1: 0.3, x2: 2.2, y2: 0.3 },
          { kind: 'circle', cx: -0.9, cy: 0.3, r: 0.52 },
          { kind: 'circle', cx: 0.55, cy: 0.3, r: 0.52 },
          { kind: 'rect', x: 1.75, y: -0.1, width: 0.55, height: 0.8 },
          {
            kind: 'text',
            x: 0,
            y: 1.5,
            text: `θ=${params.analyzerAngleDeg}° | I₁=0.500 I₀ | I₂=${state.analyzerRatio.toFixed(3)} I₀`,
            align: 'middle',
          },
        ],
      };
    }
    return {
      width: 820,
      height: 520,
      viewBox: { minX: -2.8, maxX: 2.8, minY: -1.7, maxY: 1.7 },
      title: '阶跃型光导纤维全反射光路图',
      primitives: [
        { kind: 'rect', x: -1.95, y: -0.65, width: 4.35, height: 1.8 },
        { kind: 'rect', x: -1.95, y: -0.25, width: 4.35, height: 1.0 },
        { kind: 'line', x1: -2.55, y1: -0.1, x2: -1.95, y2: 0.25 },
        {
          kind: 'text',
          x: 0,
          y: 1.5,
          text: `n₁=${params.coreIndexN1}, n₂=${params.cladIndexN2}, C=${state.criticalAngleDeg.toFixed(1)}°, θ_i=${state.claddingIncidenceDeg.toFixed(1)}°`,
          align: 'middle',
        },
      ],
    };
  },

  renderCanvas(ctx, state, params, viewport, activeLayers) {
    const isPaper = viewport.theme === 'projector';
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const panelFill = isPaper ? 'rgba(241,245,249,0.92)' : 'rgba(15,23,42,0.74)';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';

    if (params.mode === 'polarization') {
      // === 模式一：偏振与马吕斯定律 ===
      if (activeLayers.has('main-apparatus')) {
        const boxTL = worldToScreen(-2.68, 1.56, viewport);
        const boxBR = worldToScreen(2.68, -0.42, viewport);
        ctx.save();
        ctx.fillStyle = panelFill;
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(boxTL.x, boxTL.y, boxBR.x - boxTL.x, boxBR.y - boxTL.y, 12);
        ctx.fill();
        ctx.stroke();

        const axisY = 0.35;
        // 中心光轴
        const axL = worldToScreen(-2.35, axisY, viewport);
        const axR = worldToScreen(2.25, axisY, viewport);
        ctx.strokeStyle = muted;
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(axL.x, axL.y);
        ctx.lineTo(axR.x, axR.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // 光源符号
        const srcS = worldToScreen(-2.22, axisY, viewport);
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(srcS.x, srcS.y, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = ink;
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('自然光 I₀', srcS.x, srcS.y + 30);

        // 起偏器前：全方向偏振箭头（横波振动多方向）
        const phase = state.t * 4.5;
        for (let k = 0; k < 4; k++) {
          const xw = -1.9 + k * 0.22;
          const pS = worldToScreen(xw, axisY, viewport);
          const amp = 16 * Math.sin(phase - k * 0.9);
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(pS.x, pS.y - amp);
          ctx.lineTo(pS.x, pS.y + amp);
          ctx.moveTo(pS.x - amp * 0.65, pS.y - amp * 0.45);
          ctx.lineTo(pS.x + amp * 0.65, pS.y + amp * 0.45);
          ctx.stroke();
        }

        // 起偏器 P1（竖直透振缝）
        const p1C = worldToScreen(-0.9, axisY, viewport);
        const rPx = Math.abs(worldToScreen(-0.9 + 0.52, axisY, viewport).x - p1C.x);
        ctx.fillStyle = isPaper ? 'rgba(56,189,248,0.18)' : 'rgba(56,189,248,0.16)';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(p1C.x, p1C.y, rPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        for (let g = -2; g <= 2; g++) {
          const gx = p1C.x + g * (rPx * 0.28);
          const dy = Math.sqrt(Math.max(0, rPx * rPx - (gx - p1C.x) ** 2)) * 0.85;
          ctx.beginPath();
          ctx.moveTo(gx, p1C.y - dy);
          ctx.lineTo(gx, p1C.y + dy);
          ctx.stroke();
        }
        ctx.fillStyle = isPaper ? '#0369a1' : '#7dd3fc';
        ctx.fillText('起偏器 P₁ (0°)', p1C.x, p1C.y + rPx + 16);

        // P1 → P2 之间：竖直线偏振光（光强 0.5 I₀）
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let i = 0; i <= 40; i++) {
          const xw = -0.35 + (i / 40) * 0.35;
          const pt = worldToScreen(xw, axisY + 0.24 * Math.sin(phase - i * 0.35), viewport);
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();

        // 检偏器 P2（可旋转 θ）
        const p2C = worldToScreen(0.55, axisY, viewport);
        const thetaRad = (params.analyzerAngleDeg * Math.PI) / 180;
        ctx.fillStyle = isPaper ? 'rgba(251,191,36,0.18)' : 'rgba(251,191,36,0.15)';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(p2C.x, p2C.y, rPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        const ux = Math.sin(thetaRad);
        const uy = -Math.cos(thetaRad); // 屏幕 y 向下
        const nx = Math.cos(thetaRad);
        const ny = Math.sin(thetaRad);
        for (let g = -2; g <= 2; g++) {
          const ox = p2C.x + nx * g * (rPx * 0.28);
          const oy = p2C.y + ny * g * (rPx * 0.28);
          const span = Math.sqrt(Math.max(0, rPx * rPx - (g * rPx * 0.28) ** 2)) * 0.85;
          ctx.beginPath();
          ctx.moveTo(ox - ux * span, oy - uy * span);
          ctx.lineTo(ox + ux * span, oy + uy * span);
          ctx.stroke();
        }
        ctx.fillStyle = isPaper ? '#b45309' : '#fbbf24';
        ctx.fillText(`检偏器 P₂ (θ=${params.analyzerAngleDeg.toFixed(0)}°)`, p2C.x, p2C.y + rPx + 16);

        // P2 后：沿 θ 投影衰减波（振幅 ∝ |cosθ|）与接收光屏
        const cosT = Math.cos(thetaRad);
        ctx.strokeStyle = `rgba(251, 191, 36, ${0.25 + 0.75 * Math.abs(cosT)})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        for (let i = 0; i <= 36; i++) {
          const xw = 1.12 + (i / 36) * 0.58;
          const pt = worldToScreen(xw, axisY + 0.24 * cosT * Math.sin(phase - i * 0.35), viewport);
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();

        // 接收光屏亮暗矩形
        const scrTL = worldToScreen(1.82, axisY + 0.45, viewport);
        const scrBR = worldToScreen(2.38, axisY - 0.45, viewport);
        const brightness = state.analyzerRatio / 0.5; // [0, 1]
        ctx.fillStyle = isPaper ? '#1e293b' : '#020617';
        ctx.fillRect(scrTL.x, scrTL.y, scrBR.x - scrTL.x, scrBR.y - scrTL.y);
        const spotC = worldToScreen(2.1, axisY, viewport);
        const spotGrad = ctx.createRadialGradient(spotC.x, spotC.y, 2, spotC.x, spotC.y, 30);
        spotGrad.addColorStop(0, `rgba(253, 224, 71, ${brightness.toFixed(2)})`);
        spotGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = spotGrad;
        ctx.beginPath();
        ctx.arc(spotC.x, spotC.y, 30, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = borderCol;
        ctx.strokeRect(scrTL.x, scrTL.y, scrBR.x - scrTL.x, scrBR.y - scrTL.y);
        ctx.fillStyle = ink;
        ctx.fillText(`接收屏 I₂=${(state.analyzerRatio * 100).toFixed(1)}% I₀`, spotC.x, scrBR.y + 16);
        ctx.restore();
      }

      if (activeLayers.has('law-curve')) {
        const pTL = worldToScreen(-2.68, -0.52, viewport);
        const pBR = worldToScreen(2.68, -1.52, viewport);
        ctx.save();
        ctx.fillStyle = panelFill;
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y, 10);
        ctx.fill();
        ctx.stroke();

        const ox = pTL.x + 48;
        const oy = pBR.y - 24;
        const pw = pBR.x - pTL.x - 84;
        const ph = pBR.y - pTL.y - 46;

        ctx.strokeStyle = muted;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(ox, oy - ph);
        ctx.lineTo(ox, oy);
        ctx.lineTo(ox + pw, oy);
        ctx.stroke();

        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        for (let i = 0; i <= 90; i++) {
          const deg = i * 2;
          const val = Math.cos((deg * Math.PI) / 180) ** 2;
          const px = ox + (deg / 180) * pw;
          const py = oy - val * ph;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        const curX = ox + (params.analyzerAngleDeg / 180) * pw;
        const curY = oy - (state.analyzerRatio / 0.5) * ph;
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.arc(curX, curY, 5.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = ink;
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(
          `马吕斯定律曲线 I₂/I₁ = cos²θ   （θ=90° 完全消光，当前 θ=${params.analyzerAngleDeg.toFixed(0)}°, I₂/I₁=${(state.analyzerRatio / 0.5).toFixed(3)}）`,
          pTL.x + 14,
          pTL.y + 16
        );
        ctx.restore();
      }
      return;
    }

    // === 模式二：光导纤维全反射 ===
    if (activeLayers.has('main-apparatus')) {
      const boxTL = worldToScreen(-2.68, 1.56, viewport);
      const boxBR = worldToScreen(2.68, -0.58, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(boxTL.x, boxTL.y, boxBR.x - boxTL.x, boxBR.y - boxTL.y, 12);
      ctx.fill();
      ctx.stroke();

      const fiberLeft = -1.95;
      const fiberRight = 2.45;
      const centerY = 0.45;
      const coreHalfH = 0.42;
      const cladHalfH = 0.72;

      // 包层
      const cladTL = worldToScreen(fiberLeft, centerY + cladHalfH, viewport);
      const cladBR = worldToScreen(fiberRight, centerY - cladHalfH, viewport);
      ctx.fillStyle = isPaper ? 'rgba(148,163,184,0.22)' : 'rgba(100,116,139,0.22)';
      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.4;
      ctx.fillRect(cladTL.x, cladTL.y, cladBR.x - cladTL.x, cladBR.y - cladTL.y);
      ctx.strokeRect(cladTL.x, cladTL.y, cladBR.x - cladTL.x, cladBR.y - cladTL.y);

      // 纤芯
      const coreTL = worldToScreen(fiberLeft, centerY + coreHalfH, viewport);
      const coreBR = worldToScreen(fiberRight, centerY - coreHalfH, viewport);
      ctx.fillStyle = isPaper ? 'rgba(56,189,248,0.18)' : 'rgba(56,189,248,0.14)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.8;
      ctx.fillRect(coreTL.x, coreTL.y, coreBR.x - coreTL.x, coreBR.y - coreTL.y);
      ctx.strokeRect(coreTL.x, coreTL.y, coreBR.x - coreTL.x, coreBR.y - coreTL.y);

      // 入射光线（从空气进入端面 center）
      const entryY = 0.25;
      const alphaInRad = (params.entryAngleDeg * Math.PI) / 180;
      const srcPt = worldToScreen(fiberLeft - 0.68 * Math.cos(alphaInRad), entryY - 0.68 * Math.sin(alphaInRad), viewport);
      const endPt = worldToScreen(fiberLeft, entryY, viewport);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(srcPt.x, srcPt.y);
      ctx.lineTo(endPt.x, endPt.y);
      ctx.stroke();

      // 纤芯内光路追迹
      const coreRad = (state.coreAngleDeg * Math.PI) / 180;
      const slope = Math.tan(coreRad);
      let curX = fiberLeft;
      let curY = entryY;
      let dirY = 1; // 向上斜射往顶壁
      ctx.beginPath();
      ctx.moveTo(endPt.x, endPt.y);

      for (let bounce = 0; bounce < 8 && curX < fiberRight; bounce++) {
        const targetWallY = dirY > 0 ? centerY + coreHalfH : centerY - coreHalfH;
        const dxToWall = Math.abs(targetWallY - curY) / Math.max(1e-4, slope);
        if (curX + dxToWall >= fiberRight) {
          const exitY = curY + dirY * (fiberRight - curX) * slope;
          const pExit = worldToScreen(fiberRight, exitY, viewport);
          ctx.lineTo(pExit.x, pExit.y);
          break;
        }
        curX += dxToWall;
        curY = targetWallY;
        const hitP = worldToScreen(curX, curY, viewport);
        ctx.lineTo(hitP.x, hitP.y);

        if (!state.isTotalInternalReflection) {
          // 发生包层折射漏光！
          ctx.stroke();
          const refrRad = (state.refractedAngleDeg * Math.PI) / 180;
          const leakDx = 0.45 * Math.sin(refrRad);
          const leakDy = dirY * 0.45 * Math.cos(refrRad);
          const leakP = worldToScreen(curX + leakDx, curY + leakDy, viewport);
          ctx.save();
          ctx.strokeStyle = '#fb7185';
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(hitP.x, hitP.y);
          ctx.lineTo(leakP.x, leakP.y);
          ctx.stroke();
          ctx.fillStyle = '#fb7185';
          ctx.font = '700 11px system-ui, sans-serif';
          ctx.fillText('θ_i < C 折射漏光！', hitP.x + 8, hitP.y - dirY * 18);
          ctx.restore();
          break;
        }
        dirY *= -1;
      }
      if (state.isTotalInternalReflection) {
        ctx.stroke();
      }

      ctx.fillStyle = ink;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(
        `纤芯 n₁=${params.coreIndexN1.toFixed(2)} | 包层 n₂=${params.cladIndexN2.toFixed(2)} | 临界角 C=${state.criticalAngleDeg.toFixed(1)}° | 界面入射角 θ_i=${state.claddingIncidenceDeg.toFixed(1)}°`,
        boxTL.x + 14,
        boxTL.y + 18
      );
      ctx.restore();
    }

    if (activeLayers.has('law-curve')) {
      const pTL = worldToScreen(-2.68, -0.68, viewport);
      const pBR = worldToScreen(2.68, -1.52, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y, 10);
      ctx.fill();
      ctx.stroke();

      const barL = pTL.x + 28;
      const barW = pBR.x - pTL.x - 56;
      const barY = (pTL.y + pBR.y) / 2 + 8;

      ctx.fillStyle = ink;
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(
        state.isTotalInternalReflection
          ? `★ 全反射导光条件满足：θ_i (${state.claddingIncidenceDeg.toFixed(1)}°) ≥ C (${state.criticalAngleDeg.toFixed(1)}°)，最大受光角 α_max = ${state.maxAcceptanceDeg.toFixed(1)}°`
          : `✖ 未满足全反射条件：θ_i (${state.claddingIncidenceDeg.toFixed(1)}°) < C (${state.criticalAngleDeg.toFixed(1)}°)，光线漏出包层！`,
        pTL.x + 14,
        pTL.y + 18
      );

      // 临界角标尺条 (45° ~ 90°)
      ctx.fillStyle = isPaper ? 'rgba(225,29,72,0.16)' : 'rgba(251,113,133,0.22)';
      const critFrac = clamp((state.criticalAngleDeg - 45) / 45, 0, 1);
      ctx.fillRect(barL, barY - 8, critFrac * barW, 16);
      ctx.fillStyle = isPaper ? 'rgba(21,128,61,0.18)' : 'rgba(74,222,128,0.24)';
      ctx.fillRect(barL + critFrac * barW, barY - 8, (1 - critFrac) * barW, 16);

      const curFrac = clamp((state.claddingIncidenceDeg - 45) / 45, 0, 1);
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(barL + curFrac * barW, barY, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  },
};
