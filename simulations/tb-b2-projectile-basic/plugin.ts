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
  drawChromeBall,
  drawCrispVector,
  labFont,
} from '../textbookVisualKit.js';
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

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    return [
      {
        id: 'projectile-env',
        label: `重力 g=${params.gravityG.toFixed(1)} / Δt=${params.strobeDtS.toFixed(2)}s`,
        keys: ['gravityG', 'strobeDtS', 'showReferenceBalls'],
        position: { x: 1.85, y: 1.05 },
        requiredLayer: 'strobe',
      },
    ];
  },

  getControlHandles(_state, params): ControlHandle[] {
    const scaleY = MAX_VIS_H / 40;
    const launchY = GROUND_Y + params.heightM * scaleY;
    const vLen = params.v0 * 0.08;
    return [
      {
        id: 'launch-v0',
        label: `左右拖初速度矢量 v₀ = ${params.v0.toFixed(0)} m/s`,
        position: { x: ORIGIN_X + vLen, y: launchY },
        origin: { x: ORIGIN_X, y: launchY },
        hitSegment: { from: { x: ORIGIN_X, y: launchY }, to: { x: ORIGIN_X + Math.max(0.32, vLen), y: launchY } },
        nearestAnchorGroup: 'launch-pad',
        showLabelWhenIdle: false,
        handleKind: 'vector',
        color: '#fbbf24',
        onDrag(worldPos) {
          const nextV0 = clamp(Math.round((worldPos.x - ORIGIN_X) / 0.08), 2, 16);
          return { v0: nextV0 };
        },
      },
      {
        id: 'launch-height',
        label: `上下拖高台顶面调高度 h = ${params.heightM.toFixed(0)} m`,
        position: { x: ORIGIN_X - 0.25, y: launchY },
        origin: { x: ORIGIN_X - 0.25, y: GROUND_Y },
        hitSegment: { from: { x: ORIGIN_X - 0.52, y: launchY }, to: { x: ORIGIN_X, y: launchY } },
        nearestAnchorGroup: 'launch-pad',
        showLabelWhenIdle: false,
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
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';

    const g = Math.max(0.5, params.gravityG);
    const tFlight = Math.sqrt((2 * params.heightM) / g);
    const rangeRef = Math.max(24, params.v0 * tFlight * 1.05);
    const sX = MAX_VIS_X / rangeRef;
    const sY = MAX_VIS_H / Math.max(10, params.heightM);
    const toW = (xM: number, yM: number) => ({ x: ORIGIN_X + xM * sX, y: GROUND_Y + yM * sY });

    const gL = worldToScreen(-2.48, GROUND_Y, viewport);
    const gR = worldToScreen(2.68, GROUND_Y, viewport);
    const topP = worldToScreen(ORIGIN_X, GROUND_Y + params.heightM * sY, viewport);
    const baseP = worldToScreen(ORIGIN_X, GROUND_Y, viewport);

    ctx.save();
    // 1. 精密实验发射高台（拉丝铝合金支架 + 高度刻度立柱 + 电磁同步释放槽）
    const platL = worldToScreen(-2.48, GROUND_Y + params.heightM * sY, viewport);
    const platBR = worldToScreen(ORIGIN_X, GROUND_Y, viewport);
    const towerGrad = ctx.createLinearGradient(platL.x, 0, platBR.x, 0);
    towerGrad.addColorStop(0, isPaper ? '#cbd5e1' : '#1e293b');
    towerGrad.addColorStop(0.55, isPaper ? '#e2e8f0' : '#334155');
    towerGrad.addColorStop(1, isPaper ? '#94a3b8' : '#1e293b');
    ctx.fillStyle = towerGrad;
    ctx.strokeStyle = isPaper ? '#64748b' : 'rgba(148,163,184,0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(platL.x, platL.y, platBR.x - platL.x, platBR.y - platL.y, [5, 2, 0, 0]);
    ctx.fill();
    ctx.stroke();

    // 高台立柱斜撑结构纹理
    ctx.strokeStyle = isPaper ? 'rgba(71,85,105,0.28)' : 'rgba(148,163,184,0.2)';
    ctx.lineWidth = 1.2;
    const towerH = platBR.y - platL.y;
    const braceCount = Math.max(2, Math.floor(towerH / 38));
    for (let i = 0; i < braceCount; i++) {
      const yA = platL.y + (towerH * i) / braceCount;
      const yB = platL.y + (towerH * (i + 1)) / braceCount;
      ctx.beginPath();
      ctx.moveTo(platL.x + 4, yA);
      ctx.lineTo(platBR.x - 4, yB);
      ctx.moveTo(platBR.x - 4, yA);
      ctx.lineTo(platL.x + 4, yB);
      ctx.stroke();
    }

    // 顶部水平抛射金属导轨条
    ctx.fillStyle = isPaper ? '#475569' : '#94a3b8';
    ctx.fillRect(platL.x - 2, platL.y - 4, platBR.x - platL.x + 6, 6);

    // 高度标尺刻度线 (h)
    ctx.strokeStyle = accentBlue;
    ctx.lineWidth = 1.4;
    const rulerX = platL.x + 8;
    ctx.beginPath();
    ctx.moveTo(rulerX, platL.y + 4);
    ctx.lineTo(rulerX, platBR.y - 4);
    ctx.stroke();
    ctx.fillStyle = accentBlue;
    ctx.font = labFont(10.5, viewport, 700, true);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`h=${params.heightM}m`, rulerX + 5, (platL.y + platBR.y) * 0.5);

    // 2. 拉丝水平落球实验台底座 + 距离刻度尺
    const gBot = worldToScreen(2.68, GROUND_Y - 0.18, viewport);
    const gGrad = ctx.createLinearGradient(0, gL.y, 0, gBot.y);
    gGrad.addColorStop(0, isPaper ? '#94a3b8' : '#334155');
    gGrad.addColorStop(1, isPaper ? '#cbd5e1' : '#0f172a');
    ctx.fillStyle = gGrad;
    ctx.fillRect(gL.x, gL.y, gR.x - gL.x, gBot.y - gL.y);
    ctx.strokeStyle = isPaper ? '#334155' : '#94a3b8';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(gL.x, gL.y);
    ctx.lineTo(gR.x, gR.y);
    ctx.stroke();

    // 地面水平刻度 (m)
    const tickStepM = rangeRef > 32 ? 10 : 5;
    ctx.strokeStyle = muted;
    ctx.fillStyle = muted;
    ctx.lineWidth = 1.2;
    ctx.font = labFont(9.5, viewport, 600, true);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let xm = tickStepM; xm <= rangeRef * 0.98; xm += tickStepM) {
      const tx = worldToScreen(ORIGIN_X + xm * sX, GROUND_Y, viewport).x;
      ctx.beginPath();
      ctx.moveTo(tx, gL.y);
      ctx.lineTo(tx, gL.y + 6);
      ctx.stroke();
      ctx.fillText(`${xm}m`, tx, gL.y + 7);
    }

    // 3. 抛物线包络柔光区域 + 理论抛物虚线 + 竖直等高网格
    ctx.fillStyle = isPaper ? 'rgba(2,132,199,0.06)' : 'rgba(56,189,248,0.08)';
    ctx.beginPath();
    ctx.moveTo(topP.x, baseP.y);
    ctx.lineTo(topP.x, topP.y);
    for (let i = 0; i <= 36; i++) {
      const tt = (tFlight * i) / 36;
      const w = toW(params.v0 * tt, params.heightM - 0.5 * g * tt * tt);
      const sp = worldToScreen(w.x, w.y, viewport);
      ctx.lineTo(sp.x, sp.y);
    }
    ctx.closePath();
    ctx.fill();

    // 竖直 1:3:5 落差参照水平虚线
    ctx.strokeStyle = isPaper ? 'rgba(100,116,139,0.24)' : 'rgba(148,163,184,0.16)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.1;
    for (const frac of [0.25, 0.5, 0.75, 1.0] as const) {
      const hy = GROUND_Y + params.heightM * sY * frac;
      const hl = worldToScreen(ORIGIN_X, hy, viewport);
      const hr = worldToScreen(2.52, hy, viewport);
      ctx.beginPath();
      ctx.moveTo(hl.x, hl.y);
      ctx.lineTo(hr.x, hr.y);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // 理论抛物轨道虚线
    ctx.strokeStyle = isPaper ? 'rgba(2,132,199,0.72)' : 'rgba(56,189,248,0.7)';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i <= 36; i++) {
      const tt = (tFlight * i) / 36;
      const w = toW(params.v0 * tt, params.heightM - 0.5 * g * tt * tt);
      const sp = worldToScreen(w.x, w.y, viewport);
      if (i === 0) ctx.moveTo(sp.x, sp.y);
      else ctx.lineTo(sp.x, sp.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // 4. 频闪轨迹点与 B 球落体对照频闪点
    if (activeLayers.has('strobe')) {
      for (const s of state.strobes) {
        const wA = toW(s.xA, s.yA);
        const pA = worldToScreen(wA.x, wA.y, viewport);
        ctx.fillStyle = isPaper ? 'rgba(2,132,199,0.5)' : 'rgba(56,189,248,0.58)';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(pA.x, pA.y, Math.max(3.6, ppm * 0.036), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (params.showReferenceBalls) {
          const wB = toW(0, s.yB);
          const pB = worldToScreen(wB.x, wB.y, viewport);
          ctx.fillStyle = isPaper ? 'rgba(190,24,93,0.45)' : 'rgba(251,113,133,0.48)';
          ctx.beginPath();
          ctx.arc(pB.x, pB.y, Math.max(3, ppm * 0.028), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 5. 三球实时投影对齐线 + 镜面金属钢球（A 平抛 / B 落体 / C 水平匀速）
    const wA = toW(state.xA, state.yA);
    const pA = worldToScreen(wA.x, wA.y, viewport);
    const rBall = Math.max(9.5, ppm * 0.09);

    if (params.showReferenceBalls) {
      const wB = toW(0, state.yB);
      const pB = worldToScreen(wB.x, wB.y, viewport);
      const wC = toW(state.xC, 0);
      const pC = worldToScreen(wC.x, wC.y, viewport);

      // 水平等高线（A-B）与竖直等距线（A-C）
      ctx.strokeStyle = isPaper ? 'rgba(15,23,42,0.35)' : 'rgba(226,232,240,0.35)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pB.x, pB.y);
      ctx.lineTo(pA.x, pA.y);
      ctx.lineTo(pC.x, pC.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // B 球（自由落体 · 玫红镜面钢球）
      drawChromeBall(ctx, pB.x, pB.y, rBall * 0.9, '#fb7185', isPaper, 'B', viewport);
      ctx.fillStyle = accentRose;
      ctx.font = labFont(10.5, viewport, 700, false);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText('自由落体 B', pB.x - rBall - 6, pB.y);

      // C 球（水平匀速 · 翠绿镜面钢球）
      drawChromeBall(ctx, pC.x, pC.y, rBall * 0.9, '#4ade80', isPaper, 'C', viewport);
      ctx.fillStyle = accentGreen;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('水平匀速 C', pC.x, pC.y + rBall + 5);
    }

    // A 球（平抛主球 · 湛蓝镜面钢球）
    drawChromeBall(ctx, pA.x, pA.y, rBall, '#38bdf8', isPaper, 'A', viewport);
    ctx.fillStyle = ink;
    ctx.font = labFont(11, viewport, 700, false);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('平抛 A', pA.x + rBall + 6, pA.y - 4);

    // 6. 高清速度分量矢量（v_x、v_y、合速度 v）
    if (activeLayers.has('vectors')) {
      const vScale = 0.048;
      const pVx = worldToScreen(wA.x + state.vxA * vScale, wA.y, viewport);
      const pVy = worldToScreen(wA.x, wA.y + state.vyA * vScale, viewport);
      const pV = worldToScreen(wA.x + state.vxA * vScale, wA.y + state.vyA * vScale, viewport);

      // 速度合成矩形虚线
      if (Math.abs(state.vyA) > 0.2) {
        ctx.strokeStyle = muted;
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(pVx.x, pVx.y);
        ctx.lineTo(pV.x, pV.y);
        ctx.lineTo(pVy.x, pVy.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      drawCrispVector(ctx, pA.x, pA.y, pVx.x, pVx.y, accentGreen, `v_x=${state.vxA.toFixed(1)}`, isPaper, viewport, -12);
      if (Math.abs(state.vyA) > 0.2) {
        drawCrispVector(ctx, pA.x, pA.y, pVy.x, pVy.y, accentRose, `v_y=${Math.abs(state.vyA).toFixed(1)}`, isPaper, viewport, 14);
      }
      drawCrispVector(ctx, pA.x, pA.y, pV.x, pV.y, accentAmber, `v=${Math.hypot(state.vxA, state.vyA).toFixed(1)}`, isPaper, viewport, 14);
    }

    // 7. 顶部精密玻璃读数条胶囊
    const infoP = worldToScreen(0.28, 1.48, viewport);
    const hudText = `t=${state.t.toFixed(2)}s · x=${state.xA.toFixed(2)}m · y=${state.yA.toFixed(2)}m · 射程 x_max=${(params.v0 * tFlight).toFixed(1)}m`;
    ctx.font = labFont(11, viewport, 700, true);
    const hw = ctx.measureText(hudText).width + 22;
    ctx.fillStyle = isPaper ? 'rgba(248,250,252,0.94)' : 'rgba(15,23,42,0.84)';
    ctx.strokeStyle = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.38)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(infoP.x - hw * 0.5, infoP.y - 13, hw, 26, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hudText, infoP.x, infoP.y);
    ctx.restore();
  },
};
export default projectileBasicPlugin;
