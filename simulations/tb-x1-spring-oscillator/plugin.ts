import {
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type ForceVectorItem,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  springOscillatorEngine,
  type SpringOscillatorParams,
  type SpringOscillatorState,
} from './engine.js';
import { springOscillatorPresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width = 2.4
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 3) return;
  const ux = dx / len;
  const uy = dy / len;
  const head = Math.min(10, Math.max(5, len * 0.28));
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - ux * head * 0.7, y2 - uy * head * 0.7);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - ux * head - uy * head * 0.45, y2 - uy * head + ux * head * 0.45);
  ctx.lineTo(x2 - ux * head + uy * head * 0.45, y2 - uy * head - ux * head * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export const springOscillatorPlugin: SimulationPluginV2<SpringOscillatorParams, SpringOscillatorState> = {
  meta: {
    id: 'tb-x1-spring-oscillator',
    title: '简谐运动与弹簧振子全物理量演化',
    textbookRef: '人教版 选择性必修一 第二章 第1–2节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'massKg',
      kind: 'number',
      label: '振子质量 m',
      unit: 'kg',
      min: 0.2,
      max: 4.0,
      step: 0.1,
      defaultValue: 1.0,
    },
    {
      key: 'springK',
      kind: 'number',
      label: '弹簧劲度系数 k',
      unit: 'N/m',
      min: 5,
      max: 80,
      step: 1,
      defaultValue: 16,
    },
    {
      key: 'amplitudeM',
      kind: 'number',
      label: '振幅 A',
      unit: 'm',
      min: 0.2,
      max: 1.2,
      step: 0.05,
      defaultValue: 0.6,
    },
    {
      key: 'phaseDeg',
      kind: 'number',
      label: '初相位 φ₀',
      unit: '°',
      min: 0,
      max: 360,
      step: 15,
      defaultValue: 0,
    },
    {
      key: 'showPhaseCircle',
      kind: 'boolean',
      label: '显示参考圆投影',
      defaultValue: true,
    },
  ],

  presets: springOscillatorPresets,

  layers: [
    { id: 'oscillator', label: '水平弹簧振子与平衡位置 O', defaultVisible: true },
    { id: 'phase-plots', label: 'x-t / v-t / a-t 同屏相位图与能量柱', defaultVisible: true },
    { id: 'vectors', label: '位移/速度/回复力矢量', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'xM', label: '位移 x', unit: 'm', color: '#38bdf8' },
    { key: 'vMs', label: '速度 v', unit: 'm/s', color: '#4ade80' },
    { key: 'aMs2', label: '加速度 a', unit: 'm/s²', color: '#fb7185' },
    { key: 'kineticEnergyJ', label: '动能 Ek', unit: 'J', color: '#fbbf24' },
    { key: 'potentialEnergyJ', label: '弹性势能 Ep', unit: 'J', color: '#a78bfa' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.8, maxX: 2.86, minY: -1.7, maxY: 1.68 }),

  engine: springOscillatorEngine,

  getControlHandles(_state, params): ControlHandle[] {
    const eqX = -1.35;
    const scaleX = 0.72;
    const handleX = eqX + params.amplitudeM * scaleX;
    return [
      {
        id: 'drag-amplitude',
        label: `振幅 A = ${params.amplitudeM.toFixed(2)} m`,
        position: { x: handleX, y: 0.52 },
        origin: { x: eqX, y: 0.52 },
        handleKind: 'vector',
        color: '#38bdf8',
        onDrag(worldPos) {
          const nextA = clamp(Math.round(((worldPos.x - eqX) / scaleX) * 20) / 20, 0.2, 1.2);
          return { amplitudeM: nextA };
        },
      },
    ];
  },

  getForceVectors(state, params): ForceVectorItem[] {
    const eqX = -1.35;
    const scaleX = 0.72;
    const bx = eqX + state.xM * scaleX;
    const mg = params.massKg * 9.8;
    return [
      {
        id: 'restoring-force',
        label: `F = −kx = ${state.forceN.toFixed(1)} N`,
        origin: { x: bx, y: 0.92 },
        force: { x: state.forceN, y: 0 },
        color: '#fb7185',
        category: 'tension',
      },
      {
        id: 'gravity',
        label: `mg = ${mg.toFixed(1)} N`,
        origin: { x: bx, y: 0.92 },
        force: { x: 0, y: -mg },
        color: '#fbbf24',
        category: 'gravity',
      },
      {
        id: 'normal',
        label: `N = ${mg.toFixed(1)} N`,
        origin: { x: bx, y: 0.74 },
        force: { x: 0, y: mg },
        color: '#38bdf8',
        category: 'normal',
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    return [
      {
        id: 'shm-kinematics',
        label: '简谐运动规律（x、v、a 相位关系）',
        latex: 'x = A\\cos(\\omega t + \\varphi_0),\\quad a = -\\omega^2 x,\\quad T = 2\\pi\\sqrt{\\frac{m}{k}}',
        substitutedLatex: `T = ${state.periodS.toFixed(3)}\\,\\text{s},\\quad x = ${state.xM.toFixed(2)}\\,\\text{m},\\quad v = ${state.vMs.toFixed(2)}\\,\\text{m/s},\\quad a = ${state.aMs2.toFixed(2)}\\,\\text{m/s}^2`,
      },
      {
        id: 'shm-energy',
        label: '简谐运动机械能守恒',
        latex: 'E = E_k + E_p = \\frac{1}{2}mv^2 + \\frac{1}{2}kx^2 \\equiv \\frac{1}{2}kA^2',
        substitutedLatex: `E_k = ${state.kineticEnergyJ.toFixed(2)}\\,\\text{J},\\quad E_p = ${state.potentialEnergyJ.toFixed(2)}\\,\\text{J},\\quad E = \\frac{1}{2}(${params.springK})(${params.amplitudeM.toFixed(2)})^2 = ${state.totalEnergyJ.toFixed(2)}\\,\\text{J}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    const eqX = -1.2;
    const bx = eqX + state.xM * 0.7;
    return {
      width: 820,
      height: 520,
      viewBox: { minX: -2.8, maxX: 2.8, minY: -1.8, maxY: 1.8 },
      title: '水平弹簧振子简谐运动示意图',
      primitives: [
        { kind: 'line', x1: -2.5, y1: 0.25, x2: -2.5, y2: 1.25 },
        { kind: 'hatchedGround', x1: -2.5, y1: 0.25, x2: 0.0, y2: 0.25, depth: 0.12 },
        { kind: 'spring', x1: -2.5, y1: 0.65, x2: bx - 0.22, y2: 0.65, coils: 8, amplitude: 0.12 },
        { kind: 'block', cx: bx, cy: 0.65, width: 0.44, height: 0.44, label: `m=${params.massKg}kg` },
        { kind: 'line', x1: eqX, y1: 0.15, x2: eqX, y2: 1.2, dashed: true },
        {
          kind: 'text',
          x: 0,
          y: 1.6,
          text: `A=${params.amplitudeM.toFixed(2)}m | T=${state.periodS.toFixed(3)}s | x=${state.xM.toFixed(2)}m | F=${state.forceN.toFixed(1)}N`,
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

    const eqX = -1.35;
    const scaleX = 0.72;
    const trackY = 0.78;
    const wallX = -2.52;
    const bx = eqX + state.xM * scaleX;

    // 1. 水平弹簧振子 + 参考圆投影
    if (activeLayers.has('oscillator')) {
      const boxTL = worldToScreen(-2.68, 1.56, viewport);
      const boxBR = worldToScreen(-0.08, -1.52, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(boxTL.x, boxTL.y, boxBR.x - boxTL.x, boxBR.y - boxTL.y, 12);
      ctx.fill();
      ctx.stroke();

      // 导轨与墙面
      const wallTop = worldToScreen(wallX, trackY + 0.55, viewport);
      const wallBot = worldToScreen(wallX, trackY - 0.14, viewport);
      const trackR = worldToScreen(-0.22, trackY - 0.14, viewport);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(wallTop.x, wallTop.y);
      ctx.lineTo(wallBot.x, wallBot.y);
      ctx.lineTo(trackR.x, trackR.y);
      ctx.stroke();

      // 平衡位置 O 与左右端点 -A, +A
      const oTop = worldToScreen(eqX, trackY + 0.48, viewport);
      const oBot = worldToScreen(eqX, trackY - 0.25, viewport);
      ctx.strokeStyle = muted;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(oTop.x, oTop.y);
      ctx.lineTo(oBot.x, oBot.y);
      ctx.stroke();

      const leftA = worldToScreen(eqX - params.amplitudeM * scaleX, trackY - 0.24, viewport);
      const rightA = worldToScreen(eqX + params.amplitudeM * scaleX, trackY - 0.24, viewport);
      ctx.beginPath();
      ctx.moveTo(leftA.x, leftA.y + 18);
      ctx.lineTo(leftA.x, leftA.y - 10);
      ctx.moveTo(rightA.x, rightA.y + 18);
      ctx.lineTo(rightA.x, rightA.y - 10);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = muted;
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('O', oBot.x, oBot.y + 12);
      ctx.fillText('−A', leftA.x, leftA.y + 28);
      ctx.fillText('+A', rightA.x, rightA.y + 28);

      // 弹簧
      const spL = worldToScreen(wallX, trackY + 0.14, viewport);
      const spR = worldToScreen(bx - 0.18, trackY + 0.14, viewport);
      ctx.strokeStyle = isPaper ? '#0369a1' : '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      const coils = 10;
      ctx.moveTo(spL.x, spL.y);
      for (let i = 1; i <= coils; i++) {
        const cx = spL.x + ((spR.x - spL.x) * i) / (coils + 1);
        const cy = spL.y + (i % 2 === 0 ? -10 : 10);
        ctx.lineTo(cx, cy);
      }
      ctx.lineTo(spR.x, spR.y);
      ctx.stroke();

      // 振子滑块
      const bTL = worldToScreen(bx - 0.18, trackY + 0.36, viewport);
      const bBR = worldToScreen(bx + 0.18, trackY - 0.12, viewport);
      ctx.fillStyle = isPaper ? '#dbeafe' : 'rgba(56,189,248,0.28)';
      ctx.strokeStyle = isPaper ? '#1d4ed8' : '#7dd3fc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(bTL.x, bTL.y, bBR.x - bTL.x, bBR.y - bTL.y, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.font = '700 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${params.massKg.toFixed(1)}kg`, (bTL.x + bBR.x) / 2, (bTL.y + bBR.y) / 2);

      // 参考圆投影（可选）
      if (params.showPhaseCircle) {
        const circleCenter = worldToScreen(eqX, -0.58, viewport);
        const radiusPx = Math.abs(worldToScreen(eqX + params.amplitudeM * scaleX, -0.58, viewport).x - circleCenter.x);
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(circleCenter.x, circleCenter.y, radiusPx, 0, Math.PI * 2);
        ctx.stroke();

        const dotX = circleCenter.x + Math.cos(state.phaseRad) * radiusPx;
        const dotY = circleCenter.y - Math.sin(state.phaseRad) * radiusPx;
        ctx.strokeStyle = '#a78bfa';
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(circleCenter.x, circleCenter.y);
        ctx.lineTo(dotX, dotY);
        ctx.lineTo(dotX, (bTL.y + bBR.y) / 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#a78bfa';
        ctx.beginPath();
        ctx.arc(dotX, dotY, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = muted;
        ctx.font = '600 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`参考圆投影 (T = ${state.periodS.toFixed(3)} s)`, circleCenter.x, circleCenter.y + radiusPx + 14);
      }

      // 动能 Ek / 弹性势能 Ep 能量柱
      const barBase = worldToScreen(-2.35, -1.32, viewport);
      const barMaxH = 72;
      const eTotal = Math.max(1e-5, state.totalEnergyJ);
      const ekH = (state.kineticEnergyJ / eTotal) * barMaxH;
      const epH = (state.potentialEnergyJ / eTotal) * barMaxH;
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(barBase.x, barBase.y - ekH, 16, ekH);
      ctx.fillStyle = '#a78bfa';
      ctx.fillRect(barBase.x + 24, barBase.y - epH, 16, epH);
      ctx.fillStyle = ink;
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('Ek', barBase.x + 8, barBase.y + 11);
      ctx.fillText('Ep', barBase.x + 32, barBase.y + 11);
      ctx.restore();
    }

    // 2. 矢量箭头（速度 v 与 回复力 F）
    if (activeLayers.has('vectors')) {
      const bCenter = worldToScreen(bx, trackY + 0.14, viewport);
      const maxV = Math.max(0.1, params.amplitudeM * state.omegaRadS);
      const maxF = Math.max(0.1, params.springK * params.amplitudeM);
      const vPx = (state.vMs / maxV) * 58;
      const fPx = (state.forceN / maxF) * 58;
      if (Math.abs(vPx) > 4) {
        drawArrow(ctx, bCenter.x, bCenter.y - 24, bCenter.x + vPx, bCenter.y - 24, isPaper ? '#15803d' : '#4ade80', 2.4);
      }
      if (Math.abs(fPx) > 4) {
        drawArrow(ctx, bCenter.x, bCenter.y + 24, bCenter.x + fPx, bCenter.y + 24, isPaper ? '#be123c' : '#fb7185', 2.4);
      }
    }

    // 3. 右侧 x-t / v-t / a-t 三同步相位波形图
    if (activeLayers.has('phase-plots')) {
      const pTL = worldToScreen(0.08, 1.56, viewport);
      const pBR = worldToScreen(2.74, -1.52, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y, 12);
      ctx.fill();
      ctx.stroke();

      const curves = [
        {
          title: `位移 x(t) = ${state.xM.toFixed(2)} m`,
          color: isPaper ? '#0369a1' : '#38bdf8',
          evalFn: (ph: number) => Math.cos(ph),
        },
        {
          title: `速度 v(t) = ${state.vMs.toFixed(2)} m/s`,
          color: isPaper ? '#15803d' : '#4ade80',
          evalFn: (ph: number) => -Math.sin(ph),
        },
        {
          title: `加速度 a(t) = ${state.aMs2.toFixed(2)} m/s²`,
          color: isPaper ? '#be123c' : '#fb7185',
          evalFn: (ph: number) => -Math.cos(ph),
        },
      ];

      const panelW = pBR.x - pTL.x;
      const panelH = pBR.y - pTL.y;
      const slotH = (panelH - 28) / 3;
      const ox = pTL.x + 22;
      const pw = panelW - 40;
      const windowT = Math.max(state.periodS * 1.6, 2.5);
      const tStart = Math.max(0, state.t - windowT * 0.72);
      const phi0 = (params.phaseDeg * Math.PI) / 180;

      curves.forEach((curve, idx) => {
        const cy = pTL.y + 20 + slotH * (idx + 0.56);
        const ampPx = slotH * 0.3;

        // 零线
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(ox, cy);
        ctx.lineTo(ox + pw, cy);
        ctx.stroke();

        // 标题
        ctx.fillStyle = curve.color;
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.textAlign = 'left';
        ctx.fillText(curve.title, ox, pTL.y + 18 + idx * slotH);

        // 波形
        ctx.strokeStyle = curve.color;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let i = 0; i <= 72; i++) {
          const frac = i / 72;
          const tt = tStart + frac * windowT;
          const ph = state.omegaRadS * tt + phi0;
          const val = curve.evalFn(ph);
          const px = ox + frac * pw;
          const py = cy - val * ampPx;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        // 当前时刻同步点
        const curFrac = (state.t - tStart) / windowT;
        const curX = ox + clamp(curFrac, 0, 1) * pw;
        const curY = cy - curve.evalFn(state.phaseRad) * ampPx;
        ctx.fillStyle = curve.color;
        ctx.beginPath();
        ctx.arc(curX, curY, 4.5, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.restore();
    }
  },
};
