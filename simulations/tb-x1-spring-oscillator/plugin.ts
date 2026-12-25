import {
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type DirectScalarGroup,
  type ForceVectorItem,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  drawCrispVector,
  drawHorizontalHelicalSpring,
  drawInstrumentPanel,
  drawLabTrack,
  labFont,
  labFontScale,
} from '../textbookVisualKit.js';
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

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    return [
      {
        id: 'shm-oscillator-props',
        label: `m=${params.massKg.toFixed(1)}kg / k=${params.springK}N/m / φ₀=${params.phaseDeg}°`,
        keys: ['massKg', 'springK', 'phaseDeg', 'showPhaseCircle'],
        position: { x: 1.45, y: 1.28 },
        requiredLayer: 'oscillator',
      },
    ];
  },

  getControlHandles(_state, params): ControlHandle[] {
    const eqX = -1.35;
    const scaleX = 0.72;
    const handleX = eqX + params.amplitudeM * scaleX;
    return [
      {
        id: 'drag-amplitude',
        label: `左右拉振子/弹簧调振幅 A = ${params.amplitudeM.toFixed(2)} m`,
        position: { x: handleX, y: 0.52 },
        origin: { x: eqX, y: 0.52 },
        hitSegment: { from: { x: eqX, y: 0.52 }, to: { x: handleX + 0.16, y: 0.52 } },
        showLabelWhenIdle: false,
        requiredLayer: 'oscillator',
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
    const fScale = labFontScale(viewport);
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentPurple = isPaper ? '#6d28d9' : '#a78bfa';

    const eqX = -1.35;
    const scaleX = 0.72;
    const trackY = 0.78;
    const wallX = -2.52;
    const bx = eqX + state.xM * scaleX;

    // 1. 精密气垫导轨弹簧振子 + 荧光参考圆投影 + Ek/Ep 能量柱
    if (activeLayers.has('oscillator')) {
      const boxTL = worldToScreen(-2.68, 1.56, viewport);
      const boxBR = worldToScreen(-0.08, -1.52, viewport);
      drawInstrumentPanel(
        ctx,
        boxTL.x,
        boxTL.y,
        boxBR.x - boxTL.x,
        boxBR.y - boxTL.y,
        `水平弹簧振子（周期 T = ${state.periodS.toFixed(3)} s · 与振幅 A 无关）`,
        isPaper,
        viewport
      );

      ctx.save();
      // 刚性金属固定锚壁（含斜线剖面）+ 铝合金气垫导轨
      const wallTop = worldToScreen(wallX, trackY + 0.48, viewport);
      const wallBot = worldToScreen(wallX, trackY - 0.14, viewport);
      const trackR = worldToScreen(-0.2, trackY - 0.14, viewport);
      drawLabTrack(ctx, wallBot.x, wallBot.y, trackR.x, 10, isPaper, false);

      ctx.fillStyle = isPaper ? '#cbd5e1' : '#334155';
      ctx.strokeStyle = isPaper ? '#475569' : '#94a3b8';
      ctx.lineWidth = 1.6;
      ctx.fillRect(wallTop.x - 10, wallTop.y, 10, wallBot.y - wallTop.y + 5);
      ctx.strokeRect(wallTop.x - 10, wallTop.y, 10, wallBot.y - wallTop.y + 5);

      // 平衡位置 O 与左右最大振幅标尺 -A / +A
      const oTop = worldToScreen(eqX, trackY + 0.44, viewport);
      const oBot = worldToScreen(eqX, trackY - 0.25, viewport);
      ctx.strokeStyle = muted;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(oTop.x, oTop.y);
      ctx.lineTo(oBot.x, oBot.y);
      ctx.stroke();

      const leftA = worldToScreen(eqX - params.amplitudeM * scaleX, trackY - 0.22, viewport);
      const rightA = worldToScreen(eqX + params.amplitudeM * scaleX, trackY - 0.22, viewport);
      ctx.beginPath();
      ctx.moveTo(leftA.x, leftA.y + 14);
      ctx.lineTo(leftA.x, leftA.y - 12);
      ctx.moveTo(rightA.x, rightA.y + 14);
      ctx.lineTo(rightA.x, rightA.y - 12);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = muted;
      ctx.font = labFont(11, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('O', oBot.x, oBot.y + 4);
      ctx.fillText('−A', leftA.x, leftA.y + 15);
      ctx.fillText('+A', rightA.x, rightA.y + 15);

      // 水平 3D 金属高光螺旋弹簧
      const spL = worldToScreen(wallX, trackY + 0.14, viewport);
      const spR = worldToScreen(bx - 0.2, trackY + 0.14, viewport);
      drawHorizontalHelicalSpring(ctx, spL.x, spR.x, spL.y, 11, 11, isPaper, accentBlue);

      // 精密铝合金振子滑块（渐变倒角 + 居中刻线 + OLED 质量读数）
      const bTL = worldToScreen(bx - 0.2, trackY + 0.36, viewport);
      const bBR = worldToScreen(bx + 0.2, trackY - 0.14, viewport);
      const bw = bBR.x - bTL.x;
      const bh = bBR.y - bTL.y;
      const bGrad = ctx.createLinearGradient(0, bTL.y, 0, bBR.y);
      if (isPaper) {
        bGrad.addColorStop(0, '#e0f2fe');
        bGrad.addColorStop(0.5, '#38bdf8');
        bGrad.addColorStop(1, '#075985');
      } else {
        bGrad.addColorStop(0, '#38bdf8');
        bGrad.addColorStop(0.45, '#1e3a5f');
        bGrad.addColorStop(1, '#0b1829');
      }
      ctx.fillStyle = bGrad;
      ctx.strokeStyle = accentBlue;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(bTL.x, bTL.y, bw, bh, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      ctx.fillRect(bTL.x + 4, bTL.y + 2, bw - 8, 2.5);

      ctx.fillStyle = '#07101e';
      ctx.beginPath();
      ctx.roundRect(bTL.x + 4, bTL.y + bh * 0.28, bw - 8, Math.max(14, bh * 0.48), 3);
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.font = labFont(10.5, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${params.massKg.toFixed(1)}kg`, bTL.x + bw * 0.5, bTL.y + bh * 0.54);

      // 荧光参考圆投影（圆周运动投影 ⇔ 简谐运动）
      if (params.showPhaseCircle) {
        const circleCenter = worldToScreen(eqX, -0.58, viewport);
        const radiusPx = Math.abs(worldToScreen(eqX + params.amplitudeM * scaleX, -0.58, viewport).x - circleCenter.x);
        ctx.fillStyle = isPaper ? 'rgba(109,40,217,0.06)' : 'rgba(167,139,250,0.08)';
        ctx.strokeStyle = isPaper ? 'rgba(109,40,217,0.45)' : 'rgba(167,139,250,0.5)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(circleCenter.x, circleCenter.y, radiusPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 十字参考轴
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(circleCenter.x - radiusPx, circleCenter.y);
        ctx.lineTo(circleCenter.x + radiusPx, circleCenter.y);
        ctx.moveTo(circleCenter.x, circleCenter.y - radiusPx);
        ctx.lineTo(circleCenter.x, circleCenter.y + radiusPx);
        ctx.stroke();

        const dotX = circleCenter.x + Math.cos(state.phaseRad) * radiusPx;
        const dotY = circleCenter.y - Math.sin(state.phaseRad) * radiusPx;
        ctx.strokeStyle = accentPurple;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(circleCenter.x, circleCenter.y);
        ctx.lineTo(dotX, dotY);
        ctx.stroke();

        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(dotX, dotY);
        ctx.lineTo(dotX, bBR.y);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = accentPurple;
        ctx.beginPath();
        ctx.arc(dotX, dotY, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = muted;
        ctx.font = labFont(11, viewport, 600, false);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(`参考圆投影 ω=${state.omegaRadS.toFixed(1)} rad/s`, circleCenter.x, circleCenter.y + radiusPx + 8);
      }

      // 左侧动能 Ek / 弹性势能 Ep 发光能量柱（带底槽）
      const barBase = worldToScreen(-2.45, -1.3, viewport);
      const barMaxH = Math.round(76 * fScale);
      const eTotal = Math.max(1e-5, state.totalEnergyJ);
      const ekH = (state.kineticEnergyJ / eTotal) * barMaxH;
      const epH = (state.potentialEnergyJ / eTotal) * barMaxH;
      const bwBar = Math.round(18 * fScale);

      ctx.fillStyle = isPaper ? 'rgba(148,163,184,0.22)' : 'rgba(51,65,85,0.55)';
      ctx.fillRect(barBase.x, barBase.y - barMaxH, bwBar, barMaxH);
      ctx.fillRect(barBase.x + bwBar + 10, barBase.y - barMaxH, bwBar, barMaxH);

      ctx.fillStyle = accentAmber;
      ctx.fillRect(barBase.x, barBase.y - ekH, bwBar, ekH);
      ctx.fillStyle = accentPurple;
      ctx.fillRect(barBase.x + bwBar + 10, barBase.y - epH, bwBar, epH);

      ctx.fillStyle = ink;
      ctx.font = labFont(10.5, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('Ek', barBase.x + bwBar * 0.5, barBase.y + 4);
      ctx.fillText('Ep', barBase.x + bwBar * 1.5 + 10, barBase.y + 4);
      ctx.restore();
    }

    // 2. 带清晰胶囊读数的速度 v 与回复力 F 矢量
    if (activeLayers.has('vectors')) {
      const bCenter = worldToScreen(bx, trackY + 0.14, viewport);
      const maxV = Math.max(0.1, params.amplitudeM * state.omegaRadS);
      const maxF = Math.max(0.1, params.springK * params.amplitudeM);
      const vPx = (state.vMs / maxV) * 62;
      const fPx = (state.forceN / maxF) * 62;
      if (Math.abs(vPx) > 6) {
        drawCrispVector(ctx, bCenter.x, bCenter.y - 28, bCenter.x + vPx, bCenter.y - 28, accentGreen, `v=${state.vMs.toFixed(1)}`, isPaper, viewport, -14);
      }
      if (Math.abs(fPx) > 6) {
        drawCrispVector(ctx, bCenter.x, bCenter.y + 28, bCenter.x + fPx, bCenter.y + 28, accentRose, `F=${state.forceN.toFixed(1)}N`, isPaper, viewport, 14);
      }
    }

    // 3. 右侧仪器级 x-t / v-t / a-t 三同步相位波形面板
    if (activeLayers.has('phase-plots')) {
      const pTL = worldToScreen(0.08, 1.56, viewport);
      const pBR = worldToScreen(2.74, -1.52, viewport);
      const { innerL, innerT, innerR, innerB } = drawInstrumentPanel(
        ctx,
        pTL.x,
        pTL.y,
        pBR.x - pTL.x,
        pBR.y - pTL.y,
        'x(t) / v(t) / a(t) 实时同步相位演化',
        isPaper,
        viewport
      );

      ctx.save();
      const curves = [
        { title: `位移 x(t) = ${state.xM.toFixed(2)} m`, color: accentBlue, evalFn: (ph: number) => Math.cos(ph) },
        { title: `速度 v(t) = ${state.vMs.toFixed(2)} m/s`, color: accentGreen, evalFn: (ph: number) => -Math.sin(ph) },
        { title: `加速度 a(t) = ${state.aMs2.toFixed(2)} m/s²`, color: accentRose, evalFn: (ph: number) => -Math.cos(ph) },
      ];

      const ox = innerL - Math.round(14 * fScale);
      const pw = Math.max(40, innerR - ox);
      const totalH = Math.max(60, innerB - innerT + 10);
      const slotH = totalH / 3;
      const windowT = Math.max(state.periodS * 1.6, 2.5);
      const tStart = Math.max(0, state.t - windowT * 0.72);
      const phi0 = (params.phaseDeg * Math.PI) / 180;

      // 竖向时间网格线
      ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.28)' : 'rgba(148,163,184,0.14)';
      ctx.lineWidth = 1;
      for (let g = 1; g <= 3; g++) {
        const gx = ox + (pw * g) / 4;
        ctx.beginPath();
        ctx.moveTo(gx, innerT);
        ctx.lineTo(gx, innerB + 6);
        ctx.stroke();
      }

      curves.forEach((curve, idx) => {
        const slotTop = innerT + idx * slotH;
        const cy = slotTop + slotH * 0.58;
        const ampPx = slotH * 0.28;

        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(ox, cy);
        ctx.lineTo(ox + pw, cy);
        ctx.stroke();

        ctx.fillStyle = curve.color;
        ctx.font = labFont(11.5, viewport, 700, true);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(curve.title, ox, slotTop + 2);

        ctx.strokeStyle = curve.color;
        ctx.lineWidth = 2.6;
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

        const curFrac = (state.t - tStart) / windowT;
        const curX = ox + clamp(curFrac, 0, 1) * pw;
        const curY = cy - curve.evalFn(state.phaseRad) * ampPx;
        ctx.fillStyle = curve.color;
        ctx.beginPath();
        ctx.arc(curX, curY, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      });

      ctx.restore();
    }
  },
};
export default springOscillatorPlugin;
