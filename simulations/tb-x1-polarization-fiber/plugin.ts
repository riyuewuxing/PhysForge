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
      step: 0.01,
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

  classroomStatic: (params) => params.mode === 'optical-fiber',

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    if (params.mode === 'polarization') {
      return [
        {
          id: 'polarizer-angle-input',
          label: `检偏角 θ=${params.analyzerAngleDeg.toFixed(0)}°`,
          keys: ['analyzerAngleDeg'],
          position: { x: -1.85, y: -1.28 },
          requiredLayer: 'main-apparatus',
        },
      ];
    }
    return [
      {
        id: 'fiber-index-params',
        label: `纤芯 n₁=${params.coreIndexN1.toFixed(2)} / 包层 n₂=${params.cladIndexN2.toFixed(2)}`,
        keys: ['coreIndexN1', 'cladIndexN2'],
        position: { x: 1.55, y: -1.28 },
        requiredLayer: 'main-apparatus',
      },
    ];
  },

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
          label: `旋转检偏器转盘调 θ = ${params.analyzerAngleDeg.toFixed(0)}°`,
          position: { x: hx, y: hy },
          origin: { x: cx, y: cy },
          hitSegment: {
            from: { x: cx - r * Math.sin(angRad), y: cy - r * Math.cos(angRad) },
            to: { x: hx, y: hy },
          },
          showLabelWhenIdle: false,
          requiredLayer: 'main-apparatus',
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
    const rayStart = { x: endX - r * Math.cos(rad), y: endY - r * Math.sin(rad) };
    return [
      {
        id: 'drag-entry-angle',
        label: `转动入射激光束调 α_in = ${params.entryAngleDeg.toFixed(0)}°`,
        position: rayStart,
        origin: { x: endX, y: endY },
        hitSegment: { from: rayStart, to: { x: endX, y: endY } },
        showLabelWhenIdle: false,
        requiredLayer: 'main-apparatus',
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
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';

    if (params.mode === 'polarization') {
      // === 模式一：光学导轨偏振实验台与马吕斯定律 ===
      if (activeLayers.has('main-apparatus')) {
        const boxTL = worldToScreen(-2.68, 1.56, viewport);
        const boxBR = worldToScreen(2.68, -0.42, viewport);
        drawInstrumentPanel(
          ctx,
          boxTL.x,
          boxTL.y,
          boxBR.x - boxTL.x,
          boxBR.y - boxTL.y,
          `光的偏振实验台（起偏 P₁=0° → 检偏 P₂=${params.analyzerAngleDeg.toFixed(0)}° · 透射光强 ${(state.analyzerRatio * 100).toFixed(1)}% I₀）`,
          isPaper,
          viewport
        );

        ctx.save();
        const axisY = 0.36;
        const axL = worldToScreen(-2.35, axisY, viewport);
        const axR = worldToScreen(2.25, axisY, viewport);
        ctx.strokeStyle = isPaper ? 'rgba(100,116,139,0.45)' : 'rgba(148,163,184,0.34)';
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(axL.x, axL.y);
        ctx.lineTo(axR.x, axR.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // 发光卤素光源灯座
        const srcS = worldToScreen(-2.24, axisY, viewport);
        const halo = ctx.createRadialGradient(srcS.x, srcS.y, 4, srcS.x, srcS.y, 26);
        halo.addColorStop(0, 'rgba(254,240,138,0.95)');
        halo.addColorStop(0.55, 'rgba(251,191,36,0.45)');
        halo.addColorStop(1, 'rgba(251,191,36,0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(srcS.x, srcS.y, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.strokeStyle = accentAmber;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(srcS.x, srcS.y, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = ink;
        ctx.font = labFont(11, viewport, 700, false);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText('自然光 I₀', srcS.x, srcS.y + 24);

        // 起偏器前：全方向横波振动箭头
        const phase = state.t * 4.5;
        for (let k = 0; k < 4; k++) {
          const xw = -1.88 + k * 0.21;
          const pS = worldToScreen(xw, axisY, viewport);
          const amp = 17 * Math.sin(phase - k * 0.9);
          ctx.strokeStyle = accentAmber;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(pS.x, pS.y - amp);
          ctx.lineTo(pS.x, pS.y + amp);
          ctx.moveTo(pS.x - amp * 0.65, pS.y - amp * 0.45);
          ctx.lineTo(pS.x + amp * 0.65, pS.y + amp * 0.45);
          ctx.stroke();
        }

        // 金属外框起偏器 P1（竖直透振缝 + 角度刻度外圈）
        const p1C = worldToScreen(-0.9, axisY, viewport);
        const rPx = Math.abs(worldToScreen(-0.9 + 0.5, axisY, viewport).x - p1C.x);
        ctx.fillStyle = isPaper ? 'rgba(56,189,248,0.18)' : 'rgba(14,165,233,0.18)';
        ctx.strokeStyle = accentBlue;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(p1C.x, p1C.y, rPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = isPaper ? '#0369a1' : '#7dd3fc';
        ctx.lineWidth = 1.8;
        for (let g = -2; g <= 2; g++) {
          const gx = p1C.x + g * (rPx * 0.27);
          const dy = Math.sqrt(Math.max(0, rPx * rPx - (gx - p1C.x) ** 2)) * 0.85;
          ctx.beginPath();
          ctx.moveTo(gx, p1C.y - dy);
          ctx.lineTo(gx, p1C.y + dy);
          ctx.stroke();
        }
        ctx.fillStyle = accentBlue;
        ctx.font = labFont(11, viewport, 700, false);
        ctx.fillText('起偏器 P₁ (0°)', p1C.x, p1C.y + rPx + 8);

        // P1 → P2 之间：发光竖直线偏振光（光强 0.5 I₀）
        ctx.strokeStyle = accentBlue;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        for (let i = 0; i <= 40; i++) {
          const xw = -0.35 + (i / 40) * 0.35;
          const pt = worldToScreen(xw, axisY + 0.24 * Math.sin(phase - i * 0.35), viewport);
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();

        // 可旋转金属外框检偏器 P2（带刻度刻痕）
        const p2C = worldToScreen(0.55, axisY, viewport);
        const thetaRad = (params.analyzerAngleDeg * Math.PI) / 180;
        ctx.fillStyle = isPaper ? 'rgba(251,191,36,0.18)' : 'rgba(245,158,11,0.16)';
        ctx.strokeStyle = accentAmber;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(p2C.x, p2C.y, rPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        const ux = Math.sin(thetaRad);
        const uy = -Math.cos(thetaRad);
        const nx = Math.cos(thetaRad);
        const ny = Math.sin(thetaRad);
        ctx.strokeStyle = accentAmber;
        ctx.lineWidth = 1.8;
        for (let g = -2; g <= 2; g++) {
          const ox = p2C.x + nx * g * (rPx * 0.27);
          const oy = p2C.y + ny * g * (rPx * 0.27);
          const span = Math.sqrt(Math.max(0, rPx * rPx - (g * rPx * 0.27) ** 2)) * 0.85;
          ctx.beginPath();
          ctx.moveTo(ox - ux * span, oy - uy * span);
          ctx.lineTo(ox + ux * span, oy + uy * span);
          ctx.stroke();
        }
        ctx.fillStyle = accentAmber;
        ctx.fillText(`检偏器 P₂ (θ=${params.analyzerAngleDeg.toFixed(0)}°)`, p2C.x, p2C.y + rPx + 8);

        // P2 后：衰减透射波
        const cosT = Math.cos(thetaRad);
        ctx.strokeStyle = `rgba(251, 191, 36, ${(0.25 + 0.75 * Math.abs(cosT)).toFixed(2)})`;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        for (let i = 0; i <= 36; i++) {
          const xw = 1.12 + (i / 36) * 0.58;
          const pt = worldToScreen(xw, axisY + 0.24 * cosT * Math.sin(phase - i * 0.35), viewport);
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();

        // 暗盒接收光屏（真实中心亮斑晕染）
        const scrTL = worldToScreen(1.82, axisY + 0.44, viewport);
        const scrBR = worldToScreen(2.42, axisY - 0.44, viewport);
        const brightness = state.analyzerRatio / 0.5;
        ctx.fillStyle = '#050a14';
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(scrTL.x, scrTL.y, scrBR.x - scrTL.x, scrBR.y - scrTL.y, 7);
        ctx.fill();
        ctx.stroke();
        const spotC = worldToScreen(2.12, axisY, viewport);
        const spotR = Math.min(scrBR.x - scrTL.x, scrBR.y - scrTL.y) * 0.44;
        const spotGrad = ctx.createRadialGradient(spotC.x, spotC.y, 2, spotC.x, spotC.y, spotR);
        spotGrad.addColorStop(0, `rgba(254, 240, 138, ${brightness.toFixed(2)})`);
        spotGrad.addColorStop(0.55, `rgba(251, 191, 36, ${(brightness * 0.55).toFixed(2)})`);
        spotGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = spotGrad;
        ctx.beginPath();
        ctx.arc(spotC.x, spotC.y, spotR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = ink;
        ctx.font = labFont(11, viewport, 700, true);
        ctx.fillText(`I₂ = ${(state.analyzerRatio * 100).toFixed(1)}% I₀`, spotC.x, scrBR.y + 8);
        ctx.restore();
      }

      if (activeLayers.has('law-curve')) {
        const pTL = worldToScreen(-2.68, -0.5, viewport);
        const pBR = worldToScreen(2.68, -1.54, viewport);
        const { innerL, innerT, innerR, innerB } = drawInstrumentPanel(
          ctx,
          pTL.x,
          pTL.y,
          pBR.x - pTL.x,
          pBR.y - pTL.y,
          `马吕斯定律 I₂ / I₁ = cos²θ   （θ=90° 完全消光 · 当前 cos²${params.analyzerAngleDeg.toFixed(0)}° = ${(state.analyzerRatio / 0.5).toFixed(3)}）`,
          isPaper,
          viewport
        );

        ctx.save();
        const ox = innerL + 6;
        const oy = innerB;
        const pw = Math.max(40, innerR - ox);
        const ph = Math.max(28, oy - innerT);

        // 网格与角度刻度 (0° / 45° / 90° / 135° / 180°)
        ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.28)' : 'rgba(148,163,184,0.16)';
        ctx.lineWidth = 1;
        ctx.font = labFont(10, viewport, 600, true);
        ctx.fillStyle = muted;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        for (const deg of [0, 45, 90, 135, 180]) {
          const gx = ox + (deg / 180) * pw;
          ctx.beginPath();
          ctx.moveTo(gx, innerT);
          ctx.lineTo(gx, oy);
          ctx.stroke();
          ctx.fillText(`${deg}°`, gx, oy + 4);
        }

        ctx.strokeStyle = isPaper ? '#334155' : '#94a3b8';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(ox, innerT - 2);
        ctx.lineTo(ox, oy);
        ctx.lineTo(ox + pw + 3, oy);
        ctx.stroke();

        ctx.strokeStyle = accentAmber;
        ctx.lineWidth = 2.8;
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
        ctx.fillStyle = accentRose;
        ctx.beginPath();
        ctx.arc(curX, curY, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }
      return;
    }

    // === 模式二：光导纤维全反射仪器台 ===
    if (activeLayers.has('main-apparatus')) {
      const boxTL = worldToScreen(-2.68, 1.56, viewport);
      const boxBR = worldToScreen(2.68, -0.58, viewport);
      drawInstrumentPanel(
        ctx,
        boxTL.x,
        boxTL.y,
        boxBR.x - boxTL.x,
        boxBR.y - boxTL.y,
        `光导纤维全反射（纤芯 n₁=${params.coreIndexN1.toFixed(2)} · 包层 n₂=${params.cladIndexN2.toFixed(2)} · 临界角 C=${state.criticalAngleDeg.toFixed(1)}°）`,
        isPaper,
        viewport
      );

      ctx.save();
      const fiberLeft = -1.95;
      const fiberRight = 2.45;
      const centerY = 0.42;
      const coreHalfH = 0.4;
      const cladHalfH = 0.7;

      // 低折射率包层（半透玻璃渐变）
      const cladTL = worldToScreen(fiberLeft, centerY + cladHalfH, viewport);
      const cladBR = worldToScreen(fiberRight, centerY - cladHalfH, viewport);
      const cladGrad = ctx.createLinearGradient(0, cladTL.y, 0, cladBR.y);
      cladGrad.addColorStop(0, isPaper ? 'rgba(148,163,184,0.34)' : 'rgba(100,116,139,0.28)');
      cladGrad.addColorStop(0.5, isPaper ? 'rgba(226,232,240,0.18)' : 'rgba(51,65,85,0.16)');
      cladGrad.addColorStop(1, isPaper ? 'rgba(148,163,184,0.34)' : 'rgba(100,116,139,0.28)');
      ctx.fillStyle = cladGrad;
      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(cladTL.x, cladTL.y, cladBR.x - cladTL.x, cladBR.y - cladTL.y, 5);
      ctx.fill();
      ctx.stroke();

      // 高折射率纤芯（透亮蓝光玻璃）
      const coreTL = worldToScreen(fiberLeft, centerY + coreHalfH, viewport);
      const coreBR = worldToScreen(fiberRight, centerY - coreHalfH, viewport);
      const coreGrad = ctx.createLinearGradient(0, coreTL.y, 0, coreBR.y);
      coreGrad.addColorStop(0, isPaper ? 'rgba(125,211,252,0.42)' : 'rgba(56,189,248,0.24)');
      coreGrad.addColorStop(0.5, isPaper ? 'rgba(224,242,254,0.28)' : 'rgba(14,165,233,0.12)');
      coreGrad.addColorStop(1, isPaper ? 'rgba(125,211,252,0.42)' : 'rgba(56,189,248,0.24)');
      ctx.fillStyle = coreGrad;
      ctx.strokeStyle = accentBlue;
      ctx.lineWidth = 2;
      ctx.fillRect(coreTL.x, coreTL.y, coreBR.x - coreTL.x, coreBR.y - coreTL.y);
      ctx.strokeRect(coreTL.x, coreTL.y, coreBR.x - coreTL.x, coreBR.y - coreTL.y);

      // 激光入射光束（带外晕光效）
      const entryY = 0.24;
      const alphaInRad = (params.entryAngleDeg * Math.PI) / 180;
      const srcPt = worldToScreen(fiberLeft - 0.68 * Math.cos(alphaInRad), entryY - 0.68 * Math.sin(alphaInRad), viewport);
      const endPt = worldToScreen(fiberLeft, entryY, viewport);

      const drawLaserRay = (pts: Array<{ x: number; y: number }>, color: string) => {
        if (pts.length < 2) return;
        ctx.save();
        ctx.strokeStyle = color === accentRose ? 'rgba(251,113,133,0.34)' : 'rgba(251,191,36,0.34)';
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();

        ctx.strokeStyle = color;
        ctx.lineWidth = 2.8;
        ctx.stroke();
        ctx.restore();
      };

      drawLaserRay([srcPt, endPt], accentAmber);

      // 纤芯内光路追迹 + 反射点光斑
      const coreRad = (state.coreAngleDeg * Math.PI) / 180;
      const slope = Math.tan(coreRad);
      let curX = fiberLeft;
      let curY = entryY;
      let dirY = 1;
      const rayPts: Array<{ x: number; y: number }> = [endPt];
      const hitPts: Array<{ x: number; y: number }> = [];

      for (let bounce = 0; bounce < 8 && curX < fiberRight; bounce++) {
        const targetWallY = dirY > 0 ? centerY + coreHalfH : centerY - coreHalfH;
        const dxToWall = Math.abs(targetWallY - curY) / Math.max(1e-4, slope);
        if (curX + dxToWall >= fiberRight) {
          const exitY = curY + dirY * (fiberRight - curX) * slope;
          rayPts.push(worldToScreen(fiberRight, exitY, viewport));
          break;
        }
        curX += dxToWall;
        curY = targetWallY;
        const hitP = worldToScreen(curX, curY, viewport);
        rayPts.push(hitP);
        hitPts.push(hitP);

        if (!state.isTotalInternalReflection) {
          drawLaserRay(rayPts, accentAmber);
          const refrRad = (state.refractedAngleDeg * Math.PI) / 180;
          const leakDx = 0.45 * Math.sin(refrRad);
          const leakDy = dirY * 0.45 * Math.cos(refrRad);
          const leakP = worldToScreen(curX + leakDx, curY + leakDy, viewport);
          ctx.save();
          ctx.strokeStyle = accentRose;
          ctx.lineWidth = 2.6;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(hitP.x, hitP.y);
          ctx.lineTo(leakP.x, leakP.y);
          ctx.stroke();
          ctx.fillStyle = accentRose;
          ctx.font = labFont(11, viewport, 700, false);
          ctx.fillText('θ_i < C 折射漏光！', hitP.x + 8, hitP.y - dirY * 18);
          ctx.restore();
          break;
        }
        dirY *= -1;
      }
      if (state.isTotalInternalReflection) {
        drawLaserRay(rayPts, accentAmber);
        for (const hp of hitPts) {
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(hp.x, hp.y, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    if (activeLayers.has('law-curve')) {
      const pTL = worldToScreen(-2.68, -0.66, viewport);
      const pBR = worldToScreen(2.68, -1.54, viewport);
      const { innerL, innerT, innerR, innerB } = drawInstrumentPanel(
        ctx,
        pTL.x,
        pTL.y,
        pBR.x - pTL.x,
        pBR.y - pTL.y,
        state.isTotalInternalReflection
          ? `★ 全反射导光成立：θ_i (${state.claddingIncidenceDeg.toFixed(1)}°) ≥ C (${state.criticalAngleDeg.toFixed(1)}°) · α_max=${state.maxAcceptanceDeg.toFixed(1)}°`
          : `✖ 未满足全反射：θ_i (${state.claddingIncidenceDeg.toFixed(1)}°) < C (${state.criticalAngleDeg.toFixed(1)}°) · 光线漏出包层`,
        isPaper,
        viewport
      );

      ctx.save();
      const barL = innerL - 12;
      const barW = Math.max(80, innerR - barL);
      const barY = (innerT + innerB) * 0.5;
      const critFrac = clamp((state.criticalAngleDeg - 45) / 45, 0, 1);

      ctx.fillStyle = isPaper ? 'rgba(225,29,72,0.22)' : 'rgba(251,113,133,0.28)';
      ctx.beginPath();
      ctx.roundRect(barL, barY - 10, critFrac * barW, 20, [5, 0, 0, 5]);
      ctx.fill();

      ctx.fillStyle = isPaper ? 'rgba(21,128,61,0.22)' : 'rgba(74,222,128,0.28)';
      ctx.beginPath();
      ctx.roundRect(barL + critFrac * barW, barY - 10, (1 - critFrac) * barW, 20, [0, 5, 5, 0]);
      ctx.fill();

      // 临界角分界竖线
      const cx = barL + critFrac * barW;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, barY - 14);
      ctx.lineTo(cx, barY + 14);
      ctx.stroke();

      const curFrac = clamp((state.claddingIncidenceDeg - 45) / 45, 0, 1);
      ctx.fillStyle = accentAmber;
      ctx.beginPath();
      ctx.arc(barL + curFrac * barW, barY, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.font = labFont(10.5, viewport, 700, true);
      ctx.fillStyle = accentRose;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('折射漏光区 (45°–C)', barL + 4, barY + 13);
      ctx.fillStyle = accentGreen;
      ctx.textAlign = 'right';
      ctx.fillText('全反射导光区 (C–90°)', barL + barW - 4, barY + 13);
      ctx.restore();
    }
  },
};
export default polarizationFiberPlugin;
