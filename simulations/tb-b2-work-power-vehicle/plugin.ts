import {
  getPixelsPerMeter,
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type ForceVectorItem,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  workPowerVehicleEngine,
  type WorkPowerVehicleParams,
  type WorkPowerVehicleState,
} from './engine.js';
import { workPowerVehiclePresets } from './presets.js';

const ROAD_Y = -0.55;
const CAR_X = -0.85;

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
  width = 2.6
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 3) return;
  const ux = dx / len;
  const uy = dy / len;
  const head = Math.min(10, Math.max(6, len * 0.25));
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

export const workPowerVehiclePlugin: SimulationPluginV2<WorkPowerVehicleParams, WorkPowerVehicleState> = {
  meta: {
    id: 'tb-b2-work-power-vehicle',
    title: '功、功率与机车两种启动方式',
    textbookRef: '人教版 必修第二册 第八章 第1–2节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '机车启动方式',
      defaultValue: 'const-power',
      options: [
        { label: '恒定功率启动（变加速至 v_m）', value: 'const-power' },
        { label: '恒定加速度启动（先匀加至 v₁ 再变加）', value: 'const-accel' },
      ],
    },
    {
      key: 'ratedPowerKw',
      kind: 'number',
      label: '额定功率 P_额',
      unit: 'kW',
      min: 40,
      max: 160,
      step: 10,
      defaultValue: 80,
    },
    {
      key: 'massKg',
      kind: 'number',
      label: '机车质量 m',
      unit: 'kg',
      min: 1000,
      max: 3000,
      step: 200,
      defaultValue: 2000,
    },
    {
      key: 'dragForceN',
      kind: 'number',
      label: '行驶阻力 f',
      unit: 'N',
      min: 1000,
      max: 5000,
      step: 250,
      defaultValue: 2000,
    },
    {
      key: 'initAccel',
      kind: 'number',
      label: '匀加阶段加速度 a₀',
      unit: 'm/s²',
      min: 0.5,
      max: 3.0,
      step: 0.25,
      defaultValue: 1.0,
    },
  ],

  presets: workPowerVehiclePresets,

  layers: [
    { id: 'forces', label: '牵引力 F 与阻力 f 矢量对比', defaultVisible: true },
    { id: 'dashboard', label: '功率进度条与 v₁ / v_m 仪表盘', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'v', label: '瞬时速度 v', unit: 'm/s', color: '#38bdf8' },
    { key: 'powerKw', label: '瞬时功率 P', unit: 'kW', color: '#fbbf24' },
    { key: 'tractionForceKn', label: '牵引力 F', unit: 'kN', color: '#4ade80' },
    { key: 'a', label: '加速度 a', unit: 'm/s²', color: '#fb7185' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.77, maxX: 2.84, minY: -1.04, maxY: 1.5 }),

  engine: workPowerVehicleEngine,

  getControlHandles(_state, params): ControlHandle[] {
    return [
      {
        id: 'rated-power-handle',
        label: `P_额 = ${params.ratedPowerKw.toFixed(0)} kW`,
        position: { x: 0.75 + (params.ratedPowerKw / 160) * 1.4, y: 1.1 },
        origin: { x: 0.75, y: 1.1 },
        handleKind: 'vector',
        color: '#fbbf24',
        onDrag(worldPos) {
          const frac = clamp((worldPos.x - 0.75) / 1.4, 40 / 160, 1);
          const nextP = clamp(Math.round((frac * 160) / 10) * 10, 40, 160);
          return { ratedPowerKw: nextP };
        },
      },
      {
        id: 'drag-force-handle',
        label: `阻力 f = ${params.dragForceN.toFixed(0)} N`,
        position: { x: CAR_X - 0.5 - (params.dragForceN / 5000) * 0.9, y: ROAD_Y + 0.16 },
        origin: { x: CAR_X - 0.5, y: ROAD_Y + 0.16 },
        handleKind: 'vector',
        color: '#fb7185',
        onDrag(worldPos) {
          const frac = clamp((CAR_X - 0.5 - worldPos.x) / 0.9, 1000 / 5000, 1);
          const nextF = clamp(Math.round((frac * 5000) / 250) * 250, 1000, 5000);
          return { dragForceN: nextF };
        },
      },
    ];
  },

  getForceVectors(state, params): ForceVectorItem[] {
    return [
      {
        id: 'traction',
        label: `F_牵 = ${(state.tractionForceN / 1000).toFixed(2)} kN`,
        origin: { x: CAR_X + 0.45, y: ROAD_Y + 0.25 },
        force: { x: state.tractionForceN * 0.01, y: 0 },
        color: '#4ade80',
      },
      {
        id: 'drag',
        label: `f_阻 = ${(params.dragForceN / 1000).toFixed(2)} kN`,
        origin: { x: CAR_X - 0.45, y: ROAD_Y + 0.14 },
        force: { x: -params.dragForceN * 0.01, y: 0 },
        color: '#fb7185',
        category: 'friction',
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    const pKw = state.powerWatts / 1000;
    return [
      {
        id: 'power-eq',
        label: '瞬时功率与牵引力关系',
        latex: 'P = F v,\\quad a = \\frac{F - f}{m}',
        substitutedLatex: `P = ${pKw.toFixed(1)}\\,\\text{kW},\\quad F = ${(state.tractionForceN / 1000).toFixed(2)}\\,\\text{kN},\\quad a = ${state.a.toFixed(2)}\\,\\text{m/s}^2`,
      },
      {
        id: 'max-speed',
        label: params.mode === 'const-accel' ? '匀加转折速度 v₁ 与最大速度 v_m' : '机车最终收尾最大速度',
        latex: params.mode === 'const-accel' ? 'v_1 = \\frac{P_{\\text{额}}}{f + m a_0} < v_m = \\frac{P_{\\text{额}}}{f}' : 'v_m = \\frac{P_{\\text{额}}}{f}',
        substitutedLatex:
          params.mode === 'const-accel'
            ? `v_1 = ${state.phase1EndSpeedMps.toFixed(1)}\\,\\text{m/s},\\quad v_m = ${state.maxSpeedMps.toFixed(1)}\\,\\text{m/s}`
            : `v = ${state.v.toFixed(1)}\\,\\text{m/s},\\quad v_m = ${state.maxSpeedMps.toFixed(1)}\\,\\text{m/s}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    return {
      width: 800,
      height: 550,
      viewBox: { minX: -2.6, maxX: 2.6, minY: -1.5, maxY: 1.5 },
      title: '机车启动受力与功率特性图',
      primitives: [
        { kind: 'hatchedGround', x1: -2.4, y1: ROAD_Y, x2: 1.4, y2: ROAD_Y, depth: 0.16 },
        { kind: 'block', cx: CAR_X, cy: ROAD_Y + 0.25, width: 0.9, height: 0.42, label: `v=${state.v.toFixed(1)}m/s` },
        { kind: 'arrow', x1: CAR_X + 0.45, y1: ROAD_Y + 0.25, x2: CAR_X + 1.25, y2: ROAD_Y + 0.25, label: `F=${(state.tractionForceN / 1000).toFixed(1)}kN` },
        { kind: 'arrow', x1: CAR_X - 0.45, y1: ROAD_Y + 0.12, x2: CAR_X - 1.15, y2: ROAD_Y + 0.12, label: `f=${(params.dragForceN / 1000).toFixed(1)}kN` },
        { kind: 'text', x: 0, y: 1.15, text: `P_额=${params.ratedPowerKw}kW | v_m=${state.maxSpeedMps.toFixed(1)}m/s`, align: 'middle' },
      ],
    };
  },

  renderCanvas(ctx, state, params, viewport, activeLayers) {
    const isPaper = viewport.theme === 'projector';
    const ppm = getPixelsPerMeter(viewport);
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const panelFill = isPaper ? 'rgba(241,245,249,0.92)' : 'rgba(15,23,42,0.78)';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';

    ctx.save();
    // 1. 公路路面与滚动路标（体现高速飞驰）
    const roadL = worldToScreen(-2.65, ROAD_Y, viewport);
    const roadR = worldToScreen(0.45, ROAD_Y, viewport);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(roadL.x, roadL.y);
    ctx.lineTo(roadR.x, roadR.y);
    ctx.stroke();

    const span = 30;
    const minM = Math.floor(state.x - span * 0.5);
    const maxM = Math.ceil(state.x + span * 0.5);
    ctx.font = '10px ui-monospace, monospace';
    ctx.fillStyle = muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let m = minM; m <= maxM; m += 5) {
      const wx = CAR_X + (m - state.x) * 0.1;
      if (wx < -2.55 || wx > 0.35) continue;
      const pt = worldToScreen(wx, ROAD_Y, viewport);
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y + 2);
      ctx.lineTo(pt.x, pt.y + 9);
      ctx.stroke();
      ctx.fillText(`${m}m`, pt.x, pt.y + 11);
    }

    // 2. 机车车身
    const cTL = worldToScreen(CAR_X - 0.45, ROAD_Y + 0.5, viewport);
    const cBR = worldToScreen(CAR_X + 0.45, ROAD_Y + 0.08, viewport);
    ctx.fillStyle = isPaper ? '#dbeafe' : 'rgba(56,189,248,0.22)';
    ctx.strokeStyle = state.phase === 1 ? accentAmber : accentBlue;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(cTL.x, cTL.y, cBR.x - cTL.x, cBR.y - cTL.y, 8);
    ctx.fill();
    ctx.stroke();

    const wR = Math.max(5, ppm * 0.06);
    const w1 = worldToScreen(CAR_X - 0.25, ROAD_Y + 0.06, viewport);
    const w2 = worldToScreen(CAR_X + 0.25, ROAD_Y + 0.06, viewport);
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(w1.x, w1.y, wR, 0, Math.PI * 2);
    ctx.arc(w2.x, w2.y, wR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = ink;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${params.massKg.toFixed(0)} kg`, (cTL.x + cBR.x) / 2, (cTL.y + cBR.y) / 2);

    // 3. 牵引力与阻力矢量
    if (activeLayers.has('forces')) {
      const fScale = 0.0001;
      const pFStart = worldToScreen(CAR_X + 0.45, ROAD_Y + 0.3, viewport);
      const pFTip = worldToScreen(CAR_X + 0.45 + clamp(state.tractionForceN * fScale, 0.12, 1.05), ROAD_Y + 0.3, viewport);
      const pDStart = worldToScreen(CAR_X - 0.45, ROAD_Y + 0.18, viewport);
      const pDTip = worldToScreen(CAR_X - 0.45 - clamp(params.dragForceN * fScale, 0.12, 0.9), ROAD_Y + 0.18, viewport);
      drawArrow(ctx, pFStart.x, pFStart.y, pFTip.x, pFTip.y, accentGreen, 2.8);
      drawArrow(ctx, pDStart.x, pDStart.y, pDTip.x, pDTip.y, accentRose, 2.8);
      ctx.font = 'bold 11px ui-monospace, monospace';
      ctx.fillStyle = accentGreen;
      ctx.textAlign = 'left';
      ctx.fillText(`F=${(state.tractionForceN / 1000).toFixed(2)}kN`, pFTip.x + 6, pFStart.y);
      ctx.fillStyle = accentRose;
      ctx.textAlign = 'right';
      ctx.fillText(`f=${(params.dragForceN / 1000).toFixed(2)}kN`, pDTip.x - 6, pDStart.y - 12);
    }

    // 4. 右侧仪表盘（速度进展、额定功率进度条、阶段标注）
    if (activeLayers.has('dashboard')) {
      const cardTL = worldToScreen(0.65, 1.38, viewport);
      const cardBR = worldToScreen(2.72, -0.92, viewport);
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(cardTL.x, cardTL.y, cardBR.x - cardTL.x, cardBR.y - cardTL.y, 10);
      ctx.fill();
      ctx.stroke();

      const lx = cardTL.x + 14;
      const bw = cardBR.x - cardTL.x - 28;
      ctx.fillStyle = ink;
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(
        params.mode === 'const-accel'
          ? state.phase === 1
            ? '阶段 ①：恒定加速度启动'
            : '阶段 ②：已达额定功率，变加速'
          : '恒定功率启动（a 渐减小至 0）',
        lx,
        cardTL.y + 14
      );

      // 功率进度条
      const pRatio = clamp(state.powerWatts / Math.max(1, state.ratedPowerWatts), 0, 1);
      ctx.font = '600 11px ui-monospace, monospace';
      ctx.fillStyle = accentAmber;
      ctx.fillText(`功率 P: ${(state.powerWatts / 1000).toFixed(1)} / ${params.ratedPowerKw.toFixed(0)} kW`, lx, cardTL.y + 46);
      ctx.fillStyle = borderCol;
      ctx.fillRect(lx, cardTL.y + 66, bw, 10);
      ctx.fillStyle = accentAmber;
      ctx.fillRect(lx, cardTL.y + 66, bw * pRatio, 10);

      // 速度进度条（标出 v₁ 与 v_m）
      const vRatio = clamp(state.v / Math.max(1, state.maxSpeedMps), 0, 1);
      ctx.fillStyle = accentBlue;
      ctx.fillText(`速度 v: ${state.v.toFixed(1)} / v_m=${state.maxSpeedMps.toFixed(1)} m/s`, lx, cardTL.y + 92);
      ctx.fillStyle = borderCol;
      ctx.fillRect(lx, cardTL.y + 112, bw, 10);
      ctx.fillStyle = accentBlue;
      ctx.fillRect(lx, cardTL.y + 112, bw * vRatio, 10);

      if (params.mode === 'const-accel') {
        const v1Frac = clamp(state.phase1EndSpeedMps / Math.max(1, state.maxSpeedMps), 0, 1);
        const mx = lx + bw * v1Frac;
        ctx.strokeStyle = accentRose;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(mx, cardTL.y + 109);
        ctx.lineTo(mx, cardTL.y + 125);
        ctx.stroke();
        ctx.fillStyle = accentRose;
        ctx.fillText(`v₁=${state.phase1EndSpeedMps.toFixed(1)}m/s`, lx, cardTL.y + 132);
      }
      ctx.fillStyle = muted;
      ctx.fillText(`加速度 a = ${state.a.toFixed(2)} m/s²`, lx, cardTL.y + 156);
    }
    ctx.restore();
  },
};
