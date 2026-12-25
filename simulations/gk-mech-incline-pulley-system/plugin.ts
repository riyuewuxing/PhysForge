import {
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type DirectScalarGroup,
  type ForceVectorItem,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import {
  drawInfiniteParallaxTrack,
  resolveDeadZoneCamera1D,
  type DeadZoneCamera1DState,
} from '../motionCameraKit.js';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  drawCrispVector,
  drawInstrumentPanel,
  drawLabTrack,
  labFont,
} from '../textbookVisualKit.js';
import {
  inclinePulleyEngine,
  type InclinePulleyParams,
  type InclinePulleyState,
} from './engine.js';
import { inclinePulleyPresets } from './presets.js';

const PUSH_TRACK_L = -2.35;
const PUSH_TRACK_R = 2.35;
const PUSH_TRACK_Y = -0.58;
const PUSH_SEAM_ORIGIN_X = -0.52;
const PUSH_SEAM_DEADZONE_MAX_X = 0.55;
const PUSH_SCALE_WORLD_PER_M = 0.36; // 死区起跑行程 ~2.97 m，之后镜头平稳跟拍
const PUSH_A_WIDTH = 0.82;
const PUSH_B_WIDTH = 0.98;

function getPushBlocksCamera(state: InclinePulleyState): DeadZoneCamera1DState {
  return resolveDeadZoneCamera1D(state.dispM, {
    originWorld: PUSH_SEAM_ORIGIN_X,
    scaleWorldPerM: PUSH_SCALE_WORLD_PER_M,
    deadZoneMaxWorld: PUSH_SEAM_DEADZONE_MAX_X,
  });
}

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
  if (len < 4) return;
  const ux = dx / len;
  const uy = dy / len;
  const head = Math.min(10, Math.max(5, len * 0.28));
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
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

export const inclinePulleyPlugin: SimulationPluginV2<InclinePulleyParams, InclinePulleyState> = {
  meta: {
    id: 'gk-mech-incline-pulley-system',
    title: '连接体动力学（斜面滑轮与整体法/隔离法内力分配）',
    textbookRef: '人教版 必修第一册 第四章 高考核心专题',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '高三一轮',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '连接体模型',
      defaultValue: 'incline-pulley',
      options: [
        { label: '斜面 + 定滑轮悬挂连接体', value: 'incline-pulley' },
        { label: '水平双物块外力推动（内力分配）', value: 'two-blocks-push' },
      ],
    },
    {
      key: 'massAKg',
      kind: 'number',
      label: '物体 A 质量 m_A',
      unit: 'kg',
      min: 0.5,
      max: 8,
      step: 0.5,
      defaultValue: 2,
    },
    {
      key: 'massBKg',
      kind: 'number',
      label: '物体 B 质量 m_B',
      unit: 'kg',
      min: 0.5,
      max: 8,
      step: 0.5,
      defaultValue: 3,
    },
    {
      key: 'inclineDeg',
      kind: 'number',
      label: '斜面倾角 θ',
      unit: '°',
      min: 15,
      max: 60,
      step: 5,
      defaultValue: 30,
    },
    {
      key: 'frictionMu',
      kind: 'number',
      label: '动摩擦因数 μ',
      unit: '',
      min: 0,
      max: 0.5,
      step: 0.05,
      defaultValue: 0.2,
    },
    {
      key: 'externalForceN',
      kind: 'number',
      label: '水平外推力 F',
      unit: 'N',
      min: 5,
      max: 80,
      step: 5,
      defaultValue: 40,
    },
  ],

  presets: inclinePulleyPresets,

  layers: [
    { id: 'system', label: '连接体装置与实时运动', defaultVisible: true },
    { id: 'forces', label: '内力 T / N_AB 矢量标注', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'accelMps2', label: '公共加速度 a', unit: 'm/s²', color: '#4ade80' },
    { key: 'internalForceN', label: '内力 T / N_AB', unit: 'N', color: '#fb7185' },
    { key: 'speedMps', label: '系统速度 v', unit: 'm/s', color: '#38bdf8' },
    { key: 'massRatioB', label: '质量分配比 m_B/(m_A+m_B)', unit: '', color: '#fbbf24' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.52, maxX: 2.52, minY: -1.27, maxY: 1.69 }),

  engine: inclinePulleyEngine,

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    if (params.mode === 'two-blocks-push') {
      return [
        {
          id: 'push-blocks-props',
          label: `m_A=${params.massAKg}kg / m_B=${params.massBKg}kg / μ=${params.frictionMu.toFixed(2)}`,
          keys: ['massAKg', 'massBKg', 'frictionMu'],
          position: { x: 1.45, y: 1.25 },
          requiredLayer: 'system',
        },
      ];
    }
    return [
      {
        id: 'incline-pulley-props',
        label: `m_A=${params.massAKg}kg / θ=${params.inclineDeg}° / μ=${params.frictionMu.toFixed(2)}`,
        keys: ['massAKg', 'inclineDeg', 'frictionMu'],
        position: { x: -1.65, y: 1.28 },
        requiredLayer: 'system',
      },
    ];
  },

  getControlHandles(state, params): ControlHandle[] {
    if (params.mode === 'two-blocks-push') {
      const aLeftX = getPushBlocksCamera(state).bodyWorld - PUSH_A_WIDTH;
      const originX = aLeftX - 0.95;
      const fx = originX + clamp(params.externalForceN / 80, 0.1, 1) * 0.9;
      return [
        {
          id: 'drag-push-f',
          label: `左右拖推力矢量调 F = ${params.externalForceN} N`,
          position: { x: fx, y: -0.15 },
          origin: { x: originX, y: -0.15 },
          hitSegment: { from: { x: originX, y: -0.15 }, to: { x: Math.max(fx, originX + 0.55), y: -0.15 } },
          showLabelWhenIdle: false,
          handleKind: 'vector',
          color: '#fbbf24',
          onDrag(worldPos) {
            const f = clamp((worldPos.x - originX) / 0.9, 0.1, 1);
            return { externalForceN: clamp(Math.round((f * 80) / 5) * 5, 5, 80) };
          },
        },
      ];
    }
    const y = -0.8 + clamp((params.massBKg - 0.5) / 7.5, 0, 1) * 1.3;
    return [
      {
        id: 'drag-mass-b',
        label: `上下拖悬挂物 B 调质量 m_B = ${params.massBKg.toFixed(1)} kg`,
        position: { x: 1.55, y },
        origin: { x: 1.55, y: -0.8 },
        hitSegment: { from: { x: 1.55, y: -0.8 }, to: { x: 1.55, y: Math.max(y, 0.25) } },
        showLabelWhenIdle: false,
        handleKind: 'point',
        color: '#fb7185',
        onDrag(worldPos) {
          const f = clamp((worldPos.y + 0.8) / 1.3, 0, 1);
          return { massBKg: clamp(Math.round((0.5 + f * 7.5) * 2) / 2, 0.5, 8) };
        },
      },
    ];
  },

  getForceVectors(state, params): ForceVectorItem[] {
    return [
      {
        id: 'internal-force',
        label: params.mode === 'incline-pulley' ? `T = ${state.internalForceN.toFixed(1)} N` : `N_AB = ${state.internalForceN.toFixed(1)} N`,
        origin: { x: 0, y: 0.2 },
        force: { x: state.internalForceN, y: 0 },
        color: '#fb7185',
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    if (params.mode === 'two-blocks-push') {
      return [
        {
          id: 'whole-isolate',
          label: '整体法求加速度 + 隔离法内力分配（与 μ 无关）',
          latex: 'a = \\frac{F - \\mu(m_A+m_B)g}{m_A+m_B},\\quad N_{AB} = \\frac{m_B}{m_A+m_B}F',
          substitutedLatex: `a = ${state.accelMps2.toFixed(2)}\\,\\text{m/s}^2,\\quad N_{AB} = ${state.internalForceN.toFixed(1)}\\,\\text{N}\\ (\\mu=${params.frictionMu.toFixed(2)})`,
        },
      ];
    }
    return [
      {
        id: 'incline-whole',
        label: '整体法求加速度 & 隔离 B 求绳张力',
        latex: 'a = \\frac{m_B g - m_A g\\sin\\theta - f}{m_A + m_B},\\quad T = m_B(g - a)',
        substitutedLatex: `a = ${state.accelMps2.toFixed(2)}\\,\\text{m/s}^2,\\quad T = ${state.internalForceN.toFixed(1)}\\,\\text{N}\\ (m_B g = ${(params.massBKg * 9.8).toFixed(1)}\\,\\text{N})`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    return {
      width: 820,
      height: 520,
      viewBox: { minX: -2.6, maxX: 2.6, minY: -1.8, maxY: 1.8 },
      title: '连接体整体法与隔离法示意图',
      primitives: [
        { kind: 'line', x1: -2.2, y1: -1.0, x2: 2.2, y2: -1.0 },
        { kind: 'block', cx: -0.4, cy: 0.0, width: 0.5, height: 0.4, label: `A:${params.massAKg}kg` },
        { kind: 'block', cx: 1.1, cy: 0.0, width: 0.5, height: 0.4, label: `B:${params.massBKg}kg` },
        {
          kind: 'text',
          x: 0,
          y: 1.5,
          text: `a=${state.accelMps2.toFixed(2)}m/s² | 内力=${state.internalForceN.toFixed(1)}N | μ=${params.frictionMu}`,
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
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';

    if (!activeLayers.has('system')) return;

    if (params.mode === 'incline-pulley') {
      const panelTL = worldToScreen(-2.35, 1.62, viewport);
      const panelBR = worldToScreen(1.85, -1.35, viewport);
      const rad = (params.inclineDeg * Math.PI) / 180;
      const baseLeft = -2.0;
      const baseY = -1.15;
      const apexX = 0.72;
      const apexY = baseY + Math.min(2.1, (apexX - baseLeft) * Math.tan(rad));
      const slopeLen = Math.hypot(apexX - baseLeft, apexY - baseY);

      const inclinePanel = drawInstrumentPanel(
        ctx,
        panelTL.x,
        panelTL.y,
        panelBR.x - panelTL.x,
        panelBR.y - panelTL.y,
        `斜面滑轮连接体（θ=${params.inclineDeg}° · a=${state.accelMps2.toFixed(2)} m/s² · T=${state.internalForceN.toFixed(1)} N${state.hitEndStop ? ' · 已抵终点' : ''}）`,
        isPaper,
        viewport
      );

      const pL = worldToScreen(baseLeft, baseY, viewport);
      const pR = worldToScreen(apexX, baseY, viewport);
      const pTop = worldToScreen(apexX, apexY, viewport);

      ctx.save();
      // 水平实验桌面
      const floorL = worldToScreen(-2.22, baseY, viewport);
      const floorR = worldToScreen(1.65, baseY, viewport);
      drawLabTrack(ctx, floorL.x, floorL.y + 4, floorR.x, 8, isPaper, false);

      // 工业质感斜劈主体（拉丝暗钢渐变 + 倾角弧标注）
      const wedgeGrad = ctx.createLinearGradient(pL.x, pTop.y, pR.x, pR.y);
      if (isPaper) {
        wedgeGrad.addColorStop(0, '#e2e8f0');
        wedgeGrad.addColorStop(1, '#94a3b8');
      } else {
        wedgeGrad.addColorStop(0, '#334155');
        wedgeGrad.addColorStop(1, '#1e293b');
      }
      ctx.fillStyle = wedgeGrad;
      ctx.strokeStyle = isPaper ? '#475569' : '#64748b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(pL.x, pL.y);
      ctx.lineTo(pR.x, pR.y);
      ctx.lineTo(pTop.x, pTop.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 斜面顶面光滑金属导轨边
      ctx.strokeStyle = accentBlue;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(pL.x, pL.y);
      ctx.lineTo(pTop.x, pTop.y);
      ctx.stroke();

      // 倾角扇弧标识 θ
      const sDx = pTop.x - pL.x;
      const sDy = pTop.y - pL.y;
      const screenSlopeAng = Math.atan2(sDy, sDx);
      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(pL.x, pL.y, 32, screenSlopeAng, 0);
      ctx.stroke();
      ctx.fillStyle = accentAmber;
      ctx.font = labFont(11, viewport, 700, true);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${params.inclineDeg}°`, pL.x + 36, pL.y - 4);

      // 顶部固定定滑轮（金属支架 + 实转轮辐 + 中心黄铜轴）
      const pulley = worldToScreen(apexX + 0.12, apexY + 0.12, viewport);
      const pr = 17;
      ctx.strokeStyle = muted;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(pTop.x, pTop.y);
      ctx.lineTo(pulley.x, pulley.y);
      ctx.stroke();

      // A 在斜面上的贴合中心与 B 悬挂中心按 dispM ∈ [-1.2, +1.2] 严格 1:1 线性同步，绝不出现一方先卡死另一方仍动
      const normS = clamp(state.dispM / 1.2, -1, 1);
      const fracA = 0.48 + normS * 0.28;
      const baseAx = pL.x + sDx * fracA;
      const baseAy = pL.y + sDy * fracA;
      const sLenPx = Math.hypot(sDx, sDy) || 1;
      const tx = sDx / sLenPx;
      const ty = sDy / sLenPx;
      const nx = ty; // 垂直斜面朝上外法向 (因为 sDx>0, sDy<0 -> nx<0, ny<0 朝左上)
      const ny = -tx;
      const bwA = 62;
      const bhA = 36;
      const pA = { x: baseAx + nx * (bhA * 0.5 + 2), y: baseAy + ny * (bhA * 0.5 + 2) };

      const bx = apexX + 0.12;
      const bHighY = apexY - 0.36;
      const bLowY = baseY + 0.28;
      const by = (bHighY + bLowY) * 0.5 - normS * ((bHighY - bLowY) * 0.46);
      const pB = worldToScreen(bx, by, viewport);
      pB.x = pulley.x + pr;

      // 高光张紧细绳（精准切过滑轮外缘）
      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(pA.x + tx * (bwA * 0.5), pA.y + ty * (bwA * 0.5));
      ctx.lineTo(pulley.x + nx * pr, pulley.y + ny * pr);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pulley.x + pr, pulley.y);
      ctx.lineTo(pB.x, pB.y - 20);
      ctx.stroke();

      // 定滑轮本体与随位移实转辐条
      const pGrad = ctx.createRadialGradient(pulley.x - 4, pulley.y - 4, 2, pulley.x, pulley.y, pr);
      pGrad.addColorStop(0, '#f8fafc');
      pGrad.addColorStop(0.65, '#94a3b8');
      pGrad.addColorStop(1, '#334155');
      ctx.fillStyle = pGrad;
      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(pulley.x, pulley.y, pr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      const rotP = state.dispM * 4.2;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.6;
      for (let s = 0; s < 3; s++) {
        const a = rotP + (s * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(pulley.x - Math.cos(a) * (pr - 4), pulley.y - Math.sin(a) * (pr - 4));
        ctx.lineTo(pulley.x + Math.cos(a) * (pr - 4), pulley.y + Math.sin(a) * (pr - 4));
        ctx.stroke();
      }
      ctx.fillStyle = accentAmber;
      ctx.beginPath();
      ctx.arc(pulley.x, pulley.y, 4, 0, Math.PI * 2);
      ctx.fill();

      // 沿斜面倾角贴合绘制的拉丝金属物块 A（显式 4 顶点避免录制变换偏移）
      const c0 = { x: pA.x - tx * bwA * 0.5 + nx * bhA * 0.5, y: pA.y - ty * bwA * 0.5 + ny * bhA * 0.5 };
      const c1 = { x: pA.x + tx * bwA * 0.5 + nx * bhA * 0.5, y: pA.y + ty * bwA * 0.5 + ny * bhA * 0.5 };
      const c2 = { x: pA.x + tx * bwA * 0.5 - nx * bhA * 0.5, y: pA.y + ty * bwA * 0.5 - ny * bhA * 0.5 };
      const c3 = { x: pA.x - tx * bwA * 0.5 - nx * bhA * 0.5, y: pA.y - ty * bwA * 0.5 - ny * bhA * 0.5 };
      const aGrad = ctx.createLinearGradient(c0.x, c0.y, c2.x, c2.y);
      aGrad.addColorStop(0, isPaper ? '#bae6fd' : '#38bdf8');
      aGrad.addColorStop(1, isPaper ? '#0369a1' : '#0f2744');
      ctx.fillStyle = aGrad;
      ctx.strokeStyle = accentBlue;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(c0.x, c0.y);
      ctx.lineTo(c1.x, c1.y);
      ctx.lineTo(c2.x, c2.y);
      ctx.lineTo(c3.x, c3.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = labFont(11, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`A ${params.massAKg}kg`, pA.x, pA.y);

      // 竖直悬挂立体金属物块 B（带顶部吊环）
      const bwB = 56;
      const bhB = 40;
      const bGrad = ctx.createLinearGradient(pB.x - bwB * 0.5, pB.y - bhB * 0.5, pB.x + bwB * 0.5, pB.y + bhB * 0.5);
      bGrad.addColorStop(0, isPaper ? '#fecdd3' : '#fb7185');
      bGrad.addColorStop(1, isPaper ? '#9f1239' : '#4c0519');
      ctx.fillStyle = bGrad;
      ctx.strokeStyle = accentRose;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(pB.x - bwB * 0.5, pB.y - bhB * 0.5, bwB, bhB, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`B ${params.massBKg}kg`, pB.x, pB.y);

      if (activeLayers.has('forces')) {
        drawCrispVector(ctx, pB.x, pB.y - bhB * 0.5, pB.x, pB.y - bhB * 0.5 - 48, accentGreen, `T=${state.internalForceN.toFixed(1)}N`, isPaper, viewport, -16);
        drawCrispVector(ctx, pB.x, pB.y + bhB * 0.5, pB.x, pB.y + bhB * 0.5 + 44, accentAmber, `m_Bg=${(params.massBKg * 9.8).toFixed(0)}N`, isPaper, viewport, 16);
      }

      ctx.fillStyle = muted;
      ctx.font = labFont(10.5, viewport, 600, true);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      // Place slope readout in the open upper-left bay, clear of the aluminum rail at baseY.
      ctx.fillText(`斜长=${slopeLen.toFixed(1)}m · μ=${params.frictionMu.toFixed(2)}`, panelTL.x + 14, inclinePanel.innerT + 2);
      ctx.restore();
    } else {
      // 模式二：水平双物块推动模型（死区跟拍 + 无支腿无红挡板开放视差无限水平面 + 紧贴挤压 A/B 立体金属块）
      const panelTL = worldToScreen(-2.55, 1.48, viewport);
      const panelBR = worldToScreen(2.55, -1.15, viewport);
      drawInstrumentPanel(
        ctx,
        panelTL.x,
        panelTL.y,
        panelBR.x - panelTL.x,
        panelBR.y - panelTL.y,
        `双物块整体法/隔离法（μ=${params.frictionMu.toFixed(2)} · a=${state.accelMps2.toFixed(2)} m/s² · 内力 N_AB=${state.internalForceN.toFixed(1)} N · s=${state.dispM.toFixed(1)} m）`,
        isPaper,
        viewport
      );

      ctx.save();
      const cam = getPushBlocksCamera(state);
      const { railTopY } = drawInfiniteParallaxTrack(ctx, viewport, cam, {
        leftWorldX: PUSH_TRACK_L,
        rightWorldX: PUSH_TRACK_R,
        trackWorldY: PUSH_TRACK_Y,
        thicknessPx: 10,
        parallaxHeightWorld: 0.92,
        surfaceStyle: 'lab',
        isPaper,
        originLabel: '0m',
        bodyPosM: state.dispM,
      });

      const seamX = cam.bodyWorld;
      const aTL = worldToScreen(seamX - PUSH_A_WIDTH, 0.28, viewport);
      const aBR = worldToScreen(seamX, PUSH_TRACK_Y, viewport);
      const bTL = worldToScreen(seamX, 0.28, viewport);
      const bBR = worldToScreen(seamX + PUSH_B_WIDTH, PUSH_TRACK_Y, viewport);
      const ah = railTopY - aTL.y;

      // 立体拉丝物块 A
      const aG = ctx.createLinearGradient(0, aTL.y, 0, railTopY);
      aG.addColorStop(0, isPaper ? '#bae6fd' : '#38bdf8');
      aG.addColorStop(1, isPaper ? '#0369a1' : '#0f2744');
      ctx.fillStyle = aG;
      ctx.strokeStyle = accentBlue;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(aTL.x, aTL.y, aBR.x - aTL.x, ah, [6, 2, 2, 4]);
      ctx.fill();
      ctx.stroke();

      // 立体拉丝物块 B
      const bG = ctx.createLinearGradient(0, bTL.y, 0, railTopY);
      bG.addColorStop(0, isPaper ? '#fecdd3' : '#fb7185');
      bG.addColorStop(1, isPaper ? '#9f1239' : '#4c0519');
      ctx.fillStyle = bG;
      ctx.strokeStyle = accentRose;
      ctx.beginPath();
      ctx.roundRect(bTL.x, bTL.y, bBR.x - bTL.x, ah, [2, 6, 4, 2]);
      ctx.fill();
      ctx.stroke();

      // A/B 挤压接触面内力高光条
      ctx.strokeStyle = accentGreen;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(bTL.x, bTL.y + 4);
      ctx.lineTo(bTL.x, railTopY - 4);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = labFont(12, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`A (${params.massAKg}kg)`, (aTL.x + aBR.x) / 2, aTL.y + ah * 0.5);
      ctx.fillText(`B (${params.massBKg}kg)`, (bTL.x + bBR.x) / 2, bTL.y + ah * 0.5);

      if (activeLayers.has('forces')) {
        const midY = aTL.y + ah * 0.5;
        drawCrispVector(ctx, aTL.x - 74, midY, aTL.x - 4, midY, accentAmber, `F=${params.externalForceN}N`, isPaper, viewport, -18);
        drawCrispVector(ctx, bTL.x, midY, bTL.x + 62, midY, accentGreen, `N_AB=${state.internalForceN.toFixed(1)}N`, isPaper, viewport, -20);
      }
      ctx.restore();
    }
  },
};
export default inclinePulleyPlugin;
