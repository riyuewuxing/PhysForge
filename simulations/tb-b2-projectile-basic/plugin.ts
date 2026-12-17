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
  projectileBasicEngine,
  type ProjectileBasicParams,
  type ProjectileBasicState,
} from './engine.js';
import { projectileBasicPresets } from './presets.js';

const ORIGIN_X = -1.95;
const GROUND_Y = -1.15;
const MAX_VIS_H = 2.4;
const MAX_VIS_X = 4.2;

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

export const projectileBasicPlugin: SimulationPluginV2<ProjectileBasicParams, ProjectileBasicState> = {
  meta: {
    id: 'tb-b2-projectile-basic',
    title: '平抛运动规律与双球对比实验',
    textbookRef: '人教版 必修第二册 第五章 第3–4节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'v0',
      kind: 'number',
      label: '水平初速度 v₀',
      unit: 'm/s',
      min: 2,
      max: 16,
      step: 1,
      defaultValue: 8,
    },
    {
      key: 'heightM',
      kind: 'number',
      label: '抛出点高度 h',
      unit: 'm',
      min: 5,
      max: 40,
      step: 1,
      defaultValue: 20,
    },
    {
      key: 'gravityG',
      kind: 'number',
      label: '重力加速度 g',
      unit: 'm/s²',
      min: 1.6,
      max: 12.0,
      step: 0.2,
      defaultValue: 9.8,
    },
    {
      key: 'strobeDtS',
      kind: 'number',
      label: '频闪时间间隔 Δt',
      unit: 's',
      min: 0.1,
      max: 0.5,
      step: 0.05,
      defaultValue: 0.2,
    },
    {
      key: 'showReferenceBalls',
      kind: 'boolean',
      label: '显示自由落体 B 球与水平匀速 C 球',
      defaultValue: true,
    },
  ],

  presets: projectileBasicPresets,

  layers: [
    { id: 'strobe', label: '频闪轨迹点与投影对齐虚线', defaultVisible: true },
    { id: 'vectors', label: '瞬时速度分解与偏角线', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'xA', label: '水平位移 x', unit: 'm', color: '#38bdf8' },
    { key: 'yA', label: '当前高度 y', unit: 'm', color: '#4ade80' },
    { key: 'vyA', label: '竖直分速度 v_y', unit: 'm/s', color: '#f472b6' },
    { key: 'speed', label: '合速度 v', unit: 'm/s', color: '#fbbf24' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.57, maxX: 2.77, minY: -1.43, maxY: 1.65 }),

  engine: projectileBasicEngine,

  getControlHandles(_state, params): ControlHandle[] {
    const scaleY = MAX_VIS_H / 40;
    const launchY = GROUND_Y + params.heightM * scaleY;
    const vLen = params.v0 * 0.08;
    return [
      {
        id: 'launch-v0',
        label: `v₀ = ${params.v0.toFixed(0)} m/s`,
        position: { x: ORIGIN_X + vLen, y: launchY },
        origin: { x: ORIGIN_X, y: launchY },
        handleKind: 'vector',
        color: '#fbbf24',
        onDrag(worldPos) {
          const nextV0 = clamp(Math.round((worldPos.x - ORIGIN_X) / 0.08), 2, 16);
          return { v0: nextV0 };
        },
      },
      {
        id: 'launch-height',
        label: `h = ${params.heightM.toFixed(0)} m`,
        position: { x: ORIGIN_X - 0.25, y: launchY },
        origin: { x: ORIGIN_X - 0.25, y: GROUND_Y },
        handleKind: 'point',
        color: '#38bdf8',
        onDrag(worldPos) {
          const nextH = clamp(Math.round((worldPos.y - GROUND_Y) / scaleY), 5, 40);
          return { heightM: nextH };
        },
      },
    ];
  },

  getForceVectors(state, params): ForceVectorItem[] {
    const rangeRef = Math.max(25, params.v0 * Math.sqrt((2 * params.heightM) / Math.max(1, params.gravityG)));
    const sX = MAX_VIS_X / rangeRef;
    const sY = MAX_VIS_H / Math.max(10, params.heightM);
    return [
      {
        id: 'gravity-a',
        label: `mg (g=${params.gravityG.toFixed(1)})`,
        origin: { x: ORIGIN_X + state.xA * sX, y: GROUND_Y + state.yA * sY },
        force: { x: 0, y: -params.gravityG },
        color: '#fbbf24',
        category: 'gravity',
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    const g = Math.max(0.5, params.gravityG);
    const tTotal = Math.sqrt((2 * params.heightM) / g);
    const dropDist = Math.max(0, params.heightM - state.yA);
    const tanA = state.vxA > 1e-6 ? Math.abs(state.vyA) / state.vxA : 0;
    const tanT = state.xA > 1e-6 ? dropDist / state.xA : 0;
    return [
      {
        id: 'proj-time-range',
        label: '飞行时间（仅由高度决定）与水平射程',
        latex: 't = \\sqrt{\\frac{2h}{g}},\\quad x = v_0 t',
        substitutedLatex: `t = ${tTotal.toFixed(2)}\\,\\text{s},\\quad x_{\\max} = ${(params.v0 * tTotal).toFixed(2)}\\,\\text{m}`,
      },
      {
        id: 'proj-angle-rule',
        label: '速度偏角与位移偏角关系',
        latex: '\\tan\\alpha = \\frac{gt}{v_0} = 2\\tan\\theta',
        substitutedLatex: `\\tan\\alpha = ${tanA.toFixed(2)},\\quad 2\\tan\\theta = ${(2 * tanT).toFixed(2)}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    const rangeRef = Math.max(20, params.v0 * Math.sqrt((2 * params.heightM) / Math.max(1, params.gravityG)));
    const sX = MAX_VIS_X / rangeRef;
    const sY = MAX_VIS_H / Math.max(10, params.heightM);
    return {
      width: 800,
      height: 550,
      viewBox: { minX: -2.5, maxX: 2.8, minY: -1.6, maxY: 1.8 },
      title: '平抛运动规律与三球同步实验图',
      primitives: [
        { kind: 'hatchedGround', x1: -2.3, y1: GROUND_Y, x2: 2.6, y2: GROUND_Y, depth: 0.16 },
        { kind: 'trajectory', points: state.strobes.map((s) => ({ x: ORIGIN_X + s.xA * sX, y: GROUND_Y + s.yA * sY })) },
        { kind: 'circle', cx: ORIGIN_X + state.xA * sX, cy: GROUND_Y + state.yA * sY, r: 0.08, fill: true },
        { kind: 'text', x: 0.3, y: 1.45, text: `v0=${params.v0}m/s | h=${params.heightM}m | x=${state.xA.toFixed(2)}m`, align: 'middle' },
      ],
    };
  },

  renderCanvas(ctx, state, params, viewport, activeLayers) {
    const isPaper = viewport.theme === 'projector';
    const ppm = getPixelsPerMeter(viewport);
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';

    const g = Math.max(0.5, params.gravityG);
    const rangeRef = Math.max(24, params.v0 * Math.sqrt((2 * params.heightM) / g) * 1.05);
    const sX = MAX_VIS_X / rangeRef;
    const sY = MAX_VIS_H / Math.max(10, params.heightM);
    const toW = (xM: number, yM: number) => ({ x: ORIGIN_X + xM * sX, y: GROUND_Y + yM * sY });

    const gL = worldToScreen(-2.45, GROUND_Y, viewport);
    const gR = worldToScreen(2.65, GROUND_Y, viewport);
    const topP = worldToScreen(ORIGIN_X, GROUND_Y + params.heightM * sY, viewport);
    const baseP = worldToScreen(ORIGIN_X, GROUND_Y, viewport);

    ctx.save();
    // 高台实体填充 + 底座剖面斜线 + 光滑水平轨道
    const platL = worldToScreen(-2.45, GROUND_Y + params.heightM * sY, viewport);
    const platBR = worldToScreen(ORIGIN_X, GROUND_Y, viewport);
    ctx.fillStyle = isPaper ? 'rgba(148,163,184,0.26)' : 'rgba(30,41,59,0.82)';
    ctx.fillRect(platL.x, platL.y, platBR.x - platL.x, platBR.y - platL.y);
    ctx.strokeStyle = isPaper ? 'rgba(100,116,139,0.35)' : 'rgba(148,163,184,0.22)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let hx = platL.x; hx < platBR.x + (platBR.y - platL.y); hx += 12) {
      ctx.moveTo(Math.max(platL.x, hx), platL.y);
      ctx.lineTo(Math.max(platL.x, hx - (platBR.y - platL.y)), platBR.y);
    }
    ctx.stroke();

    // 地面基底带与刻度
    const gBot = worldToScreen(2.65, GROUND_Y - 0.16, viewport);
    ctx.fillStyle = isPaper ? 'rgba(100,116,139,0.2)' : 'rgba(30,41,59,0.72)';
    ctx.fillRect(gL.x, gL.y, gR.x - gL.x, gBot.y - gL.y);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(gL.x, gL.y);
    ctx.lineTo(gR.x, gR.y);
    ctx.moveTo(platL.x, platL.y);
    ctx.lineTo(topP.x, topP.y);
    ctx.lineTo(baseP.x, baseP.y);
    ctx.stroke();

    // 抛物线背景参考区域与虚线理论轨道
    const tFlight = Math.sqrt((2 * params.heightM) / g);
    ctx.fillStyle = isPaper ? 'rgba(2,132,199,0.06)' : 'rgba(56,189,248,0.08)';
    ctx.beginPath();
    ctx.moveTo(topP.x, baseP.y);
    ctx.lineTo(topP.x, topP.y);
    for (let i = 0; i <= 32; i++) {
      const tt = (tFlight * i) / 32;
      const w = toW(params.v0 * tt, params.heightM - 0.5 * g * tt * tt);
      const sp = worldToScreen(w.x, w.y, viewport);
      ctx.lineTo(sp.x, sp.y);
    }
    ctx.closePath();
    ctx.fill();

    // 竖直等高 1:3:5 参照水平虚线与高度标尺
    ctx.strokeStyle = isPaper ? 'rgba(100,116,139,0.25)' : 'rgba(148,163,184,0.18)';
    ctx.setLineDash([3, 4]);
    ctx.lineWidth = 1.2;
    for (const frac of [0.25, 0.5, 0.75, 1.0]) {
      const hy = GROUND_Y + params.heightM * sY * frac;
      const hl = worldToScreen(ORIGIN_X, hy, viewport);
      const hr = worldToScreen(2.45, hy, viewport);
      ctx.beginPath();
      ctx.moveTo(hl.x, hl.y);
      ctx.lineTo(hr.x, hr.y);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    ctx.strokeStyle = isPaper ? 'rgba(2,132,199,0.72)' : 'rgba(56,189,248,0.68)';
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i <= 32; i++) {
      const tt = (tFlight * i) / 32;
      const w = toW(params.v0 * tt, params.heightM - 0.5 * g * tt * tt);
      const sp = worldToScreen(w.x, w.y, viewport);
      if (i === 0) ctx.moveTo(sp.x, sp.y);
      else ctx.lineTo(sp.x, sp.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // 频闪点与对齐线
    if (activeLayers.has('strobe')) {
      for (const s of state.strobes) {
        const wA = toW(s.xA, s.yA);
        const pA = worldToScreen(wA.x, wA.y, viewport);
        ctx.fillStyle = isPaper ? 'rgba(2,132,199,0.45)' : 'rgba(56,189,248,0.5)';
        ctx.beginPath();
        ctx.arc(pA.x, pA.y, Math.max(3, ppm * 0.032), 0, Math.PI * 2);
        ctx.fill();

        if (params.showReferenceBalls) {
          const wB = toW(0, s.yB);
          const pB = worldToScreen(wB.x, wB.y, viewport);
          ctx.fillStyle = isPaper ? 'rgba(190,24,93,0.35)' : 'rgba(244,114,182,0.4)';
          ctx.beginPath();
          ctx.arc(pB.x, pB.y, Math.max(2.5, ppm * 0.025), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 三球实时对齐虚线与三球实体
    const wA = toW(state.xA, state.yA);
    const pA = worldToScreen(wA.x, wA.y, viewport);
    const rBall = Math.max(7, ppm * 0.072);

    if (params.showReferenceBalls) {
      const wB = toW(0, state.yB);
      const pB = worldToScreen(wB.x, wB.y, viewport);
      const wC = toW(state.xC, 0);
      const pC = worldToScreen(wC.x, wC.y, viewport);

      ctx.strokeStyle = borderCol;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(pB.x, pB.y);
      ctx.lineTo(pA.x, pA.y);
      ctx.lineTo(pC.x, pC.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // B 球（自由落体）
      ctx.fillStyle = accentRose;
      ctx.beginPath();
      ctx.arc(pB.x, pB.y, rBall * 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('B(落体)', pB.x - rBall - 4, pB.y + 3);

      // C 球（水平匀速）
      ctx.fillStyle = accentGreen;
      ctx.beginPath();
      ctx.arc(pC.x, pC.y, rBall * 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillText('C(匀速)', pC.x, pC.y + 18);
    }

    // A 球（平抛）
    ctx.fillStyle = accentBlue;
    ctx.beginPath();
    ctx.arc(pA.x, pA.y, rBall, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('A(平抛)', pA.x + rBall + 5, pA.y - 6);

    // 速度分量矢量
    if (activeLayers.has('vectors')) {
      const vScale = 0.045;
      const pVx = worldToScreen(wA.x + state.vxA * vScale, wA.y, viewport);
      const pVy = worldToScreen(wA.x, wA.y + state.vyA * vScale, viewport);
      const pV = worldToScreen(wA.x + state.vxA * vScale, wA.y + state.vyA * vScale, viewport);
      drawArrow(ctx, pA.x, pA.y, pVx.x, pVx.y, accentGreen, 2.2);
      if (Math.abs(state.vyA) > 0.1) {
        drawArrow(ctx, pA.x, pA.y, pVy.x, pVy.y, accentRose, 2.2);
      }
      drawArrow(ctx, pA.x, pA.y, pV.x, pV.y, accentAmber, 2.6);
    }

    // 顶部数据提示条
    const infoP = worldToScreen(0.25, 1.48, viewport);
    ctx.fillStyle = muted;
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      `t=${state.t.toFixed(2)}s | x=${state.xA.toFixed(2)}m | y=${state.yA.toFixed(2)}m | v_x=${state.vxA.toFixed(1)} | v_y=${state.vyA.toFixed(1)}`,
      infoP.x,
      infoP.y
    );
    ctx.restore();
  },
};
