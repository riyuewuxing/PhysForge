import {
  getPixelsPerMeter,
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
  drawInstrumentPanel,
  labFont,
  labFontScale,
} from '../textbookVisualKit.js';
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

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    return [
      {
        id: 'vehicle-mass-accel',
        label: `机车 m=${params.massKg}kg${params.mode === 'const-accel' ? ` / a₀=${params.initAccel}` : ''}`,
        keys: params.mode === 'const-accel' ? ['massKg', 'initAccel'] : ['massKg'],
        position: { x: -1.85, y: 1.18 },
        requiredLayer: 'dashboard',
      },
    ];
  },

  getControlHandles(_state, params): ControlHandle[] {
    const pTip = { x: 0.75 + (params.ratedPowerKw / 160) * 1.4, y: 1.1 };
    const fOrigin = { x: CAR_X - 0.5, y: ROAD_Y + 0.16 };
    const fTip = { x: fOrigin.x - (params.dragForceN / 5000) * 0.9, y: fOrigin.y };
    return [
      {
        id: 'rated-power-handle',
        label: `左右拖功率条调 P_额 = ${params.ratedPowerKw.toFixed(0)} kW`,
        position: pTip,
        origin: { x: 0.75, y: 1.1 },
        hitSegment: { from: { x: 0.75, y: 1.1 }, to: pTip },
        showLabelWhenIdle: false,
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
        label: `左右拖阻力矢量调 f = ${params.dragForceN.toFixed(0)} N`,
        position: fTip,
        origin: fOrigin,
        hitSegment: { from: fOrigin, to: fTip },
        showLabelWhenIdle: false,
        handleKind: 'vector',
        color: '#fb7185',
        onDrag(worldPos) {
          const frac = clamp((fOrigin.x - worldPos.x) / 0.9, 1000 / 5000, 1);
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
    const fScale = labFontScale(viewport);
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';

    ctx.save();
    // 1. 无限延伸渐变沥青公路与滚动车道虚线 + 路桩标尺 + 车载跟拍视角标识
    const roadL = worldToScreen(-2.65, ROAD_Y, viewport);
    const roadR = worldToScreen(0.48, ROAD_Y, viewport);
    const roadH = Math.max(16, ppm * 0.14);
    const roadGrad = ctx.createLinearGradient(roadL.x, 0, roadR.x, 0);
    const roadMid = isPaper ? '#cbd5e1' : '#1e293b';
    const roadFade = isPaper ? 'rgba(203,213,225,0)' : 'rgba(30,41,59,0)';
    roadGrad.addColorStop(0, roadFade);
    roadGrad.addColorStop(0.1, roadMid);
    roadGrad.addColorStop(0.9, roadMid);
    roadGrad.addColorStop(1, roadFade);
    ctx.fillStyle = roadGrad;
    ctx.fillRect(roadL.x, roadL.y, roadR.x - roadL.x, roadH);
    const edgeGrad = ctx.createLinearGradient(roadL.x, 0, roadR.x, 0);
    const edgeMid = isPaper ? '#475569' : '#64748b';
    const edgeFade = isPaper ? 'rgba(71,85,105,0)' : 'rgba(100,116,139,0)';
    edgeGrad.addColorStop(0, edgeFade);
    edgeGrad.addColorStop(0.1, edgeMid);
    edgeGrad.addColorStop(0.9, edgeMid);
    edgeGrad.addColorStop(1, edgeFade);
    ctx.strokeStyle = edgeGrad;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(roadL.x, roadL.y);
    ctx.lineTo(roadR.x, roadR.y);
    ctx.stroke();

    // 高速后掠气流速度线（随真实车速 state.v 增强）
    if (state.v > 1.2) {
      const windAlpha = clamp(state.v / 55, 0.12, 0.45);
      const windLen = clamp(state.v * 1.3, 18, 64);
      ctx.strokeStyle = isPaper ? `rgba(3,105,161,${windAlpha})` : `rgba(125,211,252,${windAlpha})`;
      ctx.lineWidth = 1.3;
      const roadW = roadR.x - roadL.x;
      for (let i = 0; i < 4; i++) {
        const phase = ((state.x * 16 + i * 97) % Math.max(80, roadW - 40));
        const wx = roadR.x - 20 - phase;
        const wy = roadL.y - 26 - i * 16;
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx - windLen, wy);
        ctx.stroke();
      }
    }

    // 左上「车载跟拍视角」说明角标
    const camTip = worldToScreen(-1.12, 0.72, viewport);
    ctx.fillStyle = muted;
    ctx.font = labFont(10.5, viewport, 600, false);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('车载跟拍视角 · 公路路桩随真实位移后掠', camTip.x, camTip.y);

    const span = 30;
    const minM = Math.floor(state.x - span * 0.5);
    const maxM = Math.ceil(state.x + span * 0.5);
    ctx.font = labFont(11, viewport, 600, true);
    ctx.fillStyle = muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let m = minM; m <= maxM; m += 5) {
      const wx = CAR_X + (m - state.x) * 0.1;
      if (wx < -2.55 || wx > 0.38) continue;
      const pt = worldToScreen(wx, ROAD_Y, viewport);
      // 沥青白色滚动虚线
      ctx.fillStyle = isPaper ? '#ffffff' : 'rgba(226,232,240,0.45)';
      ctx.fillRect(pt.x - 10, pt.y + roadH * 0.42, 20, 3);
      ctx.fillStyle = muted;
      ctx.fillText(`${m}m`, pt.x, pt.y + roadH + 4);
    }

    // 2. 流线型高速测试机车（斜挡风玻璃 + 金属烤漆车身 + 前大灯光束 + 实转铝合金辐条轮毂）
    const carPt = worldToScreen(CAR_X, ROAD_Y, viewport);
    const carW = Math.max(118, ppm * 1.12);
    const carH = Math.max(46, ppm * 0.44);
    const wheelR = clamp(carH * 0.31, 10, 18);
    const wheelY = carPt.y - wheelR;
    const chassisBot = wheelY - wheelR * 0.08;
    const leftX = carPt.x - carW * 0.5;
    const rightX = carPt.x + carW * 0.5;
    const bodyTop = chassisBot - carH * 0.58;
    const roofTop = chassisBot - carH;
    const phaseAccent = state.phase === 1 ? accentAmber : accentBlue;

    // 车底阴影
    ctx.fillStyle = isPaper ? 'rgba(15,23,42,0.22)' : 'rgba(2,6,23,0.62)';
    ctx.beginPath();
    ctx.ellipse(carPt.x, carPt.y + 1, carW * 0.46, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // 前大灯微光锥（功率越大越亮）
    if (state.powerWatts > 1000) {
      const beamLen = 36 + clamp(state.v * 1.4, 0, 48);
      const beamGrad = ctx.createLinearGradient(rightX, bodyTop + 10, rightX + beamLen, bodyTop + 10);
      beamGrad.addColorStop(0, 'rgba(250, 204, 21, 0.42)');
      beamGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(rightX - 2, bodyTop + 6);
      ctx.lineTo(rightX + beamLen, bodyTop - 6);
      ctx.lineTo(rightX + beamLen, chassisBot + 4);
      ctx.lineTo(rightX - 2, chassisBot - 4);
      ctx.closePath();
      ctx.fill();
    }

    // 上部流线型座舱与斜挡风玻璃
    const cabGrad = ctx.createLinearGradient(0, roofTop, 0, bodyTop);
    cabGrad.addColorStop(0, isPaper ? '#bae6fd' : '#38bdf8');
    cabGrad.addColorStop(1, isPaper ? '#0369a1' : '#0f2744');
    ctx.fillStyle = cabGrad;
    ctx.strokeStyle = phaseAccent;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(leftX + carW * 0.16, bodyTop + 2);
    ctx.lineTo(leftX + carW * 0.28, roofTop);
    ctx.lineTo(leftX + carW * 0.64, roofTop);
    ctx.lineTo(leftX + carW * 0.82, bodyTop + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 挡风玻璃高光反射窗
    ctx.fillStyle = isPaper ? 'rgba(255,255,255,0.68)' : 'rgba(186,230,253,0.34)';
    ctx.beginPath();
    ctx.moveTo(leftX + carW * 0.52, roofTop + 3);
    ctx.lineTo(leftX + carW * 0.63, roofTop + 3);
    ctx.lineTo(leftX + carW * 0.77, bodyTop);
    ctx.lineTo(leftX + carW * 0.52, bodyTop);
    ctx.closePath();
    ctx.fill();

    // 下部金属烤漆主车身
    const hullGrad = ctx.createLinearGradient(0, bodyTop, 0, chassisBot);
    if (isPaper) {
      hullGrad.addColorStop(0, '#e0f2fe');
      hullGrad.addColorStop(0.45, '#38bdf8');
      hullGrad.addColorStop(1, '#075985');
    } else {
      hullGrad.addColorStop(0, '#38bdf8');
      hullGrad.addColorStop(0.4, '#1e3a5f');
      hullGrad.addColorStop(1, '#0b1829');
    }
    ctx.fillStyle = hullGrad;
    ctx.strokeStyle = phaseAccent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(leftX, bodyTop, carW, chassisBot - bodyTop, [6, 12, 4, 4]);
    ctx.fill();
    ctx.stroke();

    // 侧腰高亮饰条 + 尾红灯/前黄灯
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillRect(leftX + 8, bodyTop + 4, carW - 18, 2);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(leftX, bodyTop + 5, 4, 8);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(rightX - 5, bodyTop + 6, 5, 7);

    // 车身中央质量与实时速率 OLED 读数
    ctx.fillStyle = '#07101e';
    ctx.beginPath();
    ctx.roundRect(carPt.x - carW * 0.28, bodyTop + 6, carW * 0.56, Math.max(15, (chassisBot - bodyTop) * 0.62), 4);
    ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    ctx.font = labFont(11, viewport, 700, true);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${params.massKg.toFixed(0)}kg · ${state.v.toFixed(1)}m/s`, carPt.x, bodyTop + 6 + Math.max(15, (chassisBot - bodyTop) * 0.62) * 0.52);

    // 双轴承高速旋转铝合金辐条轮毂
    const wheelAngle = state.x * 2.8;
    for (const dx of [-carW * 0.3, carW * 0.3]) {
      const wx = carPt.x + dx;
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(wx, wheelY, wheelR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const rimGrad = ctx.createRadialGradient(wx - 2, wheelY - 2, 1, wx, wheelY, wheelR * 0.72);
      rimGrad.addColorStop(0, '#f8fafc');
      rimGrad.addColorStop(0.65, '#94a3b8');
      rimGrad.addColorStop(1, '#334155');
      ctx.fillStyle = rimGrad;
      ctx.beginPath();
      ctx.arc(wx, wheelY, wheelR * 0.68, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.6;
      for (let s = 0; s < 3; s++) {
        const ang = wheelAngle + (s * Math.PI) / 3;
        const rx = Math.cos(ang) * wheelR * 0.62;
        const ry = Math.sin(ang) * wheelR * 0.62;
        ctx.beginPath();
        ctx.moveTo(wx - rx, wheelY - ry);
        ctx.lineTo(wx + rx, wheelY + ry);
        ctx.stroke();
      }
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(wx, wheelY, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. 带清晰胶囊标签的牵引力与阻力矢量
    if (activeLayers.has('forces')) {
      const fScale = 0.0001;
      const pFStart = worldToScreen(CAR_X + 0.56, ROAD_Y + 0.32, viewport);
      const pFTip = worldToScreen(CAR_X + 0.56 + clamp(state.tractionForceN * fScale, 0.2, 1.05), ROAD_Y + 0.32, viewport);
      const pDStart = worldToScreen(CAR_X - 0.56, ROAD_Y + 0.22, viewport);
      const pDTip = worldToScreen(CAR_X - 0.56 - clamp(params.dragForceN * fScale, 0.2, 0.9), ROAD_Y + 0.22, viewport);
      drawCrispVector(ctx, pFStart.x, pFStart.y, pFTip.x, pFTip.y, accentGreen, `F=${(state.tractionForceN / 1000).toFixed(2)}kN`, isPaper, viewport, -16);
      drawCrispVector(ctx, pDStart.x, pDStart.y, pDTip.x, pDTip.y, accentRose, `f=${(params.dragForceN / 1000).toFixed(2)}kN`, isPaper, viewport, -16);
    }

    // 4. 右侧仪器级驾驶舱仪表盘（功率条、速度条含 v₁/v_m 转折标尺、大字号清晰读数）
    if (activeLayers.has('dashboard')) {
      const cardTL = worldToScreen(0.62, 1.42, viewport);
      const cardBR = worldToScreen(2.74, -0.96, viewport);
      const title =
        params.mode === 'const-accel'
          ? state.phase === 1
            ? '阶段 ①：恒定加速度启动'
            : '阶段 ②：已达额功，变加速至 v_m'
          : '恒定功率启动（a 渐减小至 0）';
      const { innerL, innerT, innerR } = drawInstrumentPanel(
        ctx,
        cardTL.x,
        cardTL.y,
        cardBR.x - cardTL.x,
        cardBR.y - cardTL.y,
        title,
        isPaper,
        viewport
      );

      const lx = innerL - Math.round(20 * fScale);
      const bw = Math.max(40, innerR - lx);
      let cy = innerT + 4;
      const barH = Math.round(13 * fScale);

      // 功率进度条
      const pRatio = clamp(state.powerWatts / Math.max(1, state.ratedPowerWatts), 0, 1);
      ctx.font = labFont(12, viewport, 700, true);
      ctx.fillStyle = accentAmber;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`瞬时功率 P: ${(state.powerWatts / 1000).toFixed(1)} / ${params.ratedPowerKw.toFixed(0)} kW`, lx, cy);
      cy += Math.round(20 * fScale);
      ctx.fillStyle = isPaper ? 'rgba(148,163,184,0.3)' : 'rgba(51,65,85,0.85)';
      ctx.beginPath();
      ctx.roundRect(lx, cy, bw, barH, 6);
      ctx.fill();
      ctx.fillStyle = accentAmber;
      ctx.beginPath();
      ctx.roundRect(lx, cy, Math.max(4, bw * pRatio), barH, 6);
      ctx.fill();
      cy += barH + Math.round(18 * fScale);

      // 速度进度条（标出 v₁ 转折红线与极速 v_m）
      const vRatio = clamp(state.v / Math.max(1, state.maxSpeedMps), 0, 1);
      ctx.fillStyle = accentBlue;
      ctx.fillText(`实时车速 v: ${state.v.toFixed(1)} / v_m=${state.maxSpeedMps.toFixed(1)} m/s`, lx, cy);
      cy += Math.round(20 * fScale);
      ctx.fillStyle = isPaper ? 'rgba(148,163,184,0.3)' : 'rgba(51,65,85,0.85)';
      ctx.beginPath();
      ctx.roundRect(lx, cy, bw, barH, 6);
      ctx.fill();
      ctx.fillStyle = accentBlue;
      ctx.beginPath();
      ctx.roundRect(lx, cy, Math.max(4, bw * vRatio), barH, 6);
      ctx.fill();

      if (params.mode === 'const-accel') {
        const v1Frac = clamp(state.phase1EndSpeedMps / Math.max(1, state.maxSpeedMps), 0, 1);
        const mx = lx + bw * v1Frac;
        ctx.strokeStyle = accentRose;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(mx, cy - 4);
        ctx.lineTo(mx, cy + barH + 4);
        ctx.stroke();
        cy += barH + Math.round(10 * fScale);
        ctx.fillStyle = accentRose;
        ctx.font = labFont(11.5, viewport, 700, true);
        ctx.fillText(`▲ 达额功转折速度 v₁ = ${state.phase1EndSpeedMps.toFixed(1)} m/s (< v_m)`, lx, cy);
        cy += Math.round(20 * fScale);
      } else {
        cy += barH + Math.round(16 * fScale);
      }

      ctx.fillStyle = ink;
      ctx.font = labFont(12, viewport, 700, true);
      ctx.fillText(`瞬时加速度 a = ${state.a.toFixed(2)} m/s²`, lx, cy);
    }
    ctx.restore();
  },
};
