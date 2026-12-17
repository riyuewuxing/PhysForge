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
  frictionTransitionEngine,
  type FrictionTransitionParams,
  type FrictionTransitionState,
} from './engine.js';
import { frictionTransitionPresets } from './presets.js';

const BLOCK_VIS_X = -1.25;
const TABLE_Y = -0.35;
const PULL_SCALE = 0.032; // m / N

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function drawBoardRail(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y: number,
  x2: number,
  thickness: number
): void {
  const half = thickness * 0.5;
  const grad = ctx.createLinearGradient(0, y - half, 0, y + half);
  grad.addColorStop(0, '#475569');
  grad.addColorStop(0.35, '#cbd5e1');
  grad.addColorStop(1, '#334155');
  ctx.save();
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(x1, y - half, Math.max(2, x2 - x1), thickness, 2);
  ctx.fill();
  ctx.restore();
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
  const head = Math.min(10, Math.max(6, len * 0.28));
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

export const frictionTransitionPlugin: SimulationPluginV2<FrictionTransitionParams, FrictionTransitionState> = {
  meta: {
    id: 'tb-b1-friction-transition',
    title: '静摩擦力与滑动摩擦力突变实验',
    textbookRef: '人教版 必修第一册 第三章 第2节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'driveMode',
      kind: 'select',
      label: '拉动方式',
      defaultValue: 'ramp',
      options: [
        { label: '传感器匀增拉力（见证突变峰）', value: 'ramp' },
        { label: '手动设定恒定拉力 F_拉', value: 'manual' },
      ],
    },
    {
      key: 'pullForceN',
      kind: 'number',
      label: '手动拉力 F_拉',
      unit: 'N',
      min: 0,
      max: 40,
      step: 0.5,
      defaultValue: 10,
    },
    {
      key: 'rampRateNS',
      kind: 'number',
      label: '自动拉力增速 dF/dt',
      unit: 'N/s',
      min: 1,
      max: 8,
      step: 0.5,
      defaultValue: 3.0,
    },
    {
      key: 'massKg',
      kind: 'number',
      label: '木块总质量 m',
      unit: 'kg',
      min: 1,
      max: 10,
      step: 0.5,
      defaultValue: 3.0,
    },
    {
      key: 'muStatic',
      kind: 'number',
      label: '最大静摩擦因数 μ_s',
      min: 0.2,
      max: 0.8,
      step: 0.05,
      defaultValue: 0.5,
    },
    {
      key: 'muKinetic',
      kind: 'number',
      label: '动摩擦因数 μ_k',
      min: 0.1,
      max: 0.7,
      step: 0.05,
      defaultValue: 0.35,
    },
  ],

  presets: frictionTransitionPresets,

  layers: [
    { id: 'apparatus', label: '长木板与弹簧测力计', defaultVisible: true },
    { id: 'forces', label: '水平受力矢量 (F_拉 与 f)', defaultVisible: true },
    { id: 'curve', label: '实时 f-F_拉 特征突变曲线', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'fPull', label: '外拉力 F_拉', unit: 'N', color: '#38bdf8' },
    { key: 'frictionN', label: '摩擦力 f', unit: 'N', color: '#fb7185' },
    { key: 'v', label: '木块速度 v', unit: 'm/s', color: '#fbbf24' },
    { key: 'a', label: '木块加速度 a', unit: 'm/s²', color: '#4ade80' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.72, maxX: 2.77, minY: -1.07, maxY: 1.57 }),

  engine: frictionTransitionEngine,

  getControlHandles(state, params): ControlHandle[] {
    const baseF = params.driveMode === 'manual' ? params.pullForceN : state.fPull;
    const handleX = BLOCK_VIS_X + 0.45 + clamp(baseF, 0, 40) * PULL_SCALE;
    return [
      {
        id: 'pull-ring',
        label: `F_拉 = ${baseF.toFixed(1)} N`,
        position: { x: handleX, y: TABLE_Y + 0.25 },
        origin: { x: BLOCK_VIS_X + 0.45, y: TABLE_Y + 0.25 },
        handleKind: 'vector',
        color: '#38bdf8',
        onDrag(worldPos) {
          const nextPull = clamp(Math.round(((worldPos.x - (BLOCK_VIS_X + 0.45)) / PULL_SCALE) * 2) / 2, 0, 40);
          return { driveMode: 'manual', pullForceN: nextPull };
        },
      },
    ];
  },

  getForceVectors(state, params): ForceVectorItem[] {
    const normal = params.massKg * 9.8;
    const vectors: ForceVectorItem[] = [
      {
        id: 'gravity',
        label: `G = ${normal.toFixed(1)} N`,
        origin: { x: BLOCK_VIS_X, y: TABLE_Y + 0.25 },
        force: { x: 0, y: -normal },
        color: '#94a3b8',
        category: 'gravity',
      },
      {
        id: 'normal',
        label: `N = ${normal.toFixed(1)} N`,
        origin: { x: BLOCK_VIS_X, y: TABLE_Y + 0.02 },
        force: { x: 0, y: normal },
        color: '#4ade80',
        category: 'normal',
      },
    ];
    if (state.fPull > 0.05) {
      vectors.push({
        id: 'pull',
        label: `F_拉 = ${state.fPull.toFixed(1)} N`,
        origin: { x: BLOCK_VIS_X + 0.35, y: TABLE_Y + 0.25 },
        force: { x: state.fPull, y: 0 },
        color: '#38bdf8',
        category: 'tension',
      });
    }
    if (state.frictionN > 0.05) {
      vectors.push({
        id: 'friction',
        label: `${state.isSliding ? 'f_滑' : 'f_静'} = ${state.frictionN.toFixed(1)} N`,
        origin: { x: BLOCK_VIS_X - 0.35, y: TABLE_Y + 0.06 },
        force: { x: -state.frictionN, y: 0 },
        color: '#fb7185',
        category: 'friction',
      });
    }
    return vectors;
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    const muK = Math.min(params.muStatic, params.muKinetic);
    return [
      {
        id: 'friction-regime',
        label: state.isSliding ? '滑动摩擦力（动摩擦阶段）' : '静摩擦力（二力平衡阶段）',
        latex: state.isSliding ? 'f_{\\text{滑}} = \\mu_k N = \\mu_k m g' : 'f_{\\text{静}} = F_{\\text{拉}} \\le f_{\\max} = \\mu_s m g',
        substitutedLatex: state.isSliding
          ? `f_{\\text{滑}} = ${muK.toFixed(2)}\\times ${(params.massKg * 9.8).toFixed(1)} = ${state.kineticN.toFixed(2)}\\,\\text{N}`
          : `f_{\\text{静}} = ${state.frictionN.toFixed(2)}\\,\\text{N} \\le ${state.maxStaticN.toFixed(2)}\\,\\text{N}`,
      },
      {
        id: 'accel-law',
        label: '木块运动状态判定',
        latex: 'a = \\frac{F_{\\text{拉}} - f}{m}',
        substitutedLatex: `a = ${state.a.toFixed(2)}\\,\\text{m/s}^2,\\quad v = ${state.v.toFixed(2)}\\,\\text{m/s}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    return {
      width: 800,
      height: 550,
      viewBox: { minX: -2.6, maxX: 2.6, minY: -1.6, maxY: 1.6 },
      title: '静摩擦与滑动摩擦突变受力图',
      primitives: [
        { kind: 'hatchedGround', x1: -2.4, y1: TABLE_Y, x2: 1.2, y2: TABLE_Y, depth: 0.16 },
        { kind: 'block', cx: BLOCK_VIS_X, cy: TABLE_Y + 0.25, width: 0.72, height: 0.48, label: `m=${params.massKg.toFixed(1)}kg` },
        { kind: 'arrow', x1: BLOCK_VIS_X + 0.36, y1: TABLE_Y + 0.25, x2: BLOCK_VIS_X + 1.1, y2: TABLE_Y + 0.25, label: `F_拉=${state.fPull.toFixed(1)}N` },
        { kind: 'arrow', x1: BLOCK_VIS_X - 0.36, y1: TABLE_Y + 0.08, x2: BLOCK_VIS_X - 1.0, y2: TABLE_Y + 0.08, label: `f=${state.frictionN.toFixed(1)}N` },
        { kind: 'text', x: 1.3, y: 0.5, text: `${state.isSliding ? '滑动摩擦' : '静摩擦'} | f_max=${state.maxStaticN.toFixed(1)}N`, align: 'middle' },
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
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';

    // 1. 长木板、滚动纹理、木块、弹簧测力计
    if (activeLayers.has('apparatus')) {
      const boardL = -2.6;
      const boardR = 0.55;
      const pBL = worldToScreen(boardL, TABLE_Y, viewport);
      const pBR = worldToScreen(boardR, TABLE_Y, viewport);
      drawBoardRail(ctx, pBL.x, pBL.y, pBR.x, Math.max(8, ppm * 0.07));

      // 滚动表面标记，直观显示木块滑动起来了
      ctx.save();
      const span = 12;
      const minM = Math.floor(state.x - span * 0.5);
      const maxM = Math.ceil(state.x + span * 0.5);
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.fillStyle = muted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (let m = minM; m <= maxM; m += 2) {
        const wx = BLOCK_VIS_X + (m - state.x) * 0.2;
        if (wx < boardL + 0.1 || wx > boardR - 0.1) continue;
        const pt = worldToScreen(wx, TABLE_Y - 0.05, viewport);
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x - 5, pt.y + 8);
        ctx.stroke();
        ctx.fillText(`${m}m`, pt.x, pt.y + 10);
      }

      // 木块主体
      const bTL = worldToScreen(BLOCK_VIS_X - 0.36, TABLE_Y + 0.52, viewport);
      const bBR = worldToScreen(BLOCK_VIS_X + 0.36, TABLE_Y + 0.04, viewport);
      ctx.fillStyle = isPaper ? '#fed7aa' : 'rgba(251,146,60,0.22)';
      ctx.strokeStyle = state.isSliding ? accentRose : accentAmber;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(bTL.x, bTL.y, bBR.x - bTL.x, bBR.y - bTL.y, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${params.massKg.toFixed(1)} kg`, (bTL.x + bBR.x) / 2, (bTL.y + bBR.y) / 2);

      // 状态徽标（木块正上方）
      const badgeP = worldToScreen(BLOCK_VIS_X, TABLE_Y + 0.72, viewport);
      ctx.fillStyle = state.isSliding ? accentRose : accentBlue;
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.fillText(state.isSliding ? '滑动中 (f = f_k 恒定)' : '静止平衡 (f = F_拉)', badgeP.x, badgeP.y);

      // 右侧弹簧测力计拉杆
      const attachP = worldToScreen(BLOCK_VIS_X + 0.36, TABLE_Y + 0.25, viewport);
      const pullEndP = worldToScreen(BLOCK_VIS_X + 0.45 + clamp(state.fPull, 0, 40) * PULL_SCALE, TABLE_Y + 0.25, viewport);
      ctx.strokeStyle = accentBlue;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(attachP.x, attachP.y);
      ctx.lineTo(pullEndP.x, pullEndP.y);
      ctx.stroke();
      ctx.restore();
    }

    // 2. 水平拉力与摩擦力矢量（直观对比等长/失衡）
    if (activeLayers.has('forces')) {
      const fOriginL = worldToScreen(BLOCK_VIS_X - 0.36, TABLE_Y + 0.14, viewport);
      const fTipL = worldToScreen(BLOCK_VIS_X - 0.36 - clamp(state.frictionN * 0.032, 0, 1.15), TABLE_Y + 0.14, viewport);
      const pOriginR = worldToScreen(BLOCK_VIS_X + 0.36, TABLE_Y + 0.36, viewport);
      const pTipR = worldToScreen(BLOCK_VIS_X + 0.36 + clamp(state.fPull * 0.032, 0, 1.15), TABLE_Y + 0.36, viewport);

      ctx.save();
      if (state.frictionN > 0.1) {
        drawArrow(ctx, fOriginL.x, fOriginL.y, fTipL.x, fTipL.y, accentRose, 2.8);
        ctx.fillStyle = accentRose;
        ctx.font = 'bold 11px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`f=${state.frictionN.toFixed(1)}N`, (fOriginL.x + fTipL.x) / 2, fOriginL.y - 12);
      }
      if (state.fPull > 0.1) {
        drawArrow(ctx, pOriginR.x, pOriginR.y, pTipR.x, pTipR.y, accentBlue, 2.8);
        ctx.fillStyle = accentBlue;
        ctx.font = 'bold 11px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`F_拉=${state.fPull.toFixed(1)}N`, (pOriginR.x + pTipR.x) / 2, pOriginR.y - 12);
      }
      ctx.restore();
    }

    // 3. 右侧 f-F_拉 特征曲线（直观呈现先 45° 斜线到 f_max 后骤降为水平 f_k）
    if (activeLayers.has('curve')) {
      const boxL = 0.65;
      const boxR = 2.65;
      const boxT = 1.45;
      const boxB = -0.95;
      const pTL = worldToScreen(boxL, boxT, viewport);
      const pBR = worldToScreen(boxR, boxB, viewport);

      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('f - F_拉 摩擦力突变曲线', pTL.x + 12, pTL.y + 10);

      const gL = boxL + 0.25;
      const gR = boxR - 0.15;
      const gT = boxT - 0.36;
      const gB = boxB + 0.28;
      const ptO = worldToScreen(gL, gB, viewport);
      const ptX = worldToScreen(gR, gB, viewport);
      const ptY = worldToScreen(gL, gT, viewport);

      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ptO.x, ptY.y);
      ctx.lineTo(ptO.x, ptO.y);
      ctx.lineTo(ptX.x, ptO.y);
      ctx.stroke();

      const maxF = 40;
      const maxFric = Math.max(25, state.maxStaticN * 1.25);
      const mapPt = (fp: number, ff: number) => {
        const wx = gL + clamp(fp / maxF, 0, 1) * (gR - gL);
        const wy = gB + clamp(ff / maxFric, 0, 1) * (gT - gB);
        return worldToScreen(wx, wy, viewport);
      };

      // f_max 与 f_k 参考虚线
      const pMax = mapPt(state.maxStaticN, state.maxStaticN);
      const pMaxLeft = mapPt(0, state.maxStaticN);
      const pKLeft = mapPt(0, state.kineticN);
      const pKRight = mapPt(maxF, state.kineticN);
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = accentAmber;
      ctx.beginPath();
      ctx.moveTo(pMaxLeft.x, pMaxLeft.y);
      ctx.lineTo(pMax.x, pMax.y);
      ctx.stroke();

      ctx.strokeStyle = accentRose;
      ctx.beginPath();
      ctx.moveTo(pKLeft.x, pKLeft.y);
      ctx.lineTo(pKRight.x, pKRight.y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = '10px ui-monospace, monospace';
      ctx.fillStyle = accentAmber;
      ctx.textAlign = 'left';
      ctx.fillText(`f_max=${state.maxStaticN.toFixed(1)}`, pMaxLeft.x + 4, pMaxLeft.y - 11);
      ctx.fillStyle = accentRose;
      ctx.fillText(`f_k=${state.kineticN.toFixed(1)}`, pKRight.x - 52, pKRight.y + 11);

      // 实时采样折线
      if (state.samples.length >= 2) {
        ctx.strokeStyle = accentBlue;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        state.samples.forEach((s, idx) => {
          const pt = mapPt(s.fPull, s.fFric);
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();
      }

      const curP = mapPt(state.fPull, state.frictionN);
      ctx.fillStyle = accentRose;
      ctx.beginPath();
      ctx.arc(curP.x, curP.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  },
};
