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
  bulletBlockEngine,
  type BulletBlockParams,
  type BulletBlockState,
} from './engine.js';
import { bulletBlockPresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const bulletBlockPlugin: SimulationPluginV2<BulletBlockParams, BulletBlockState> = {
  meta: {
    id: 'gk-mech-bullet-block-momentum',
    title: '子弹打木块与滑块-木板动量守恒及生热临界',
    textbookRef: '人教版 选择性必修一 第一章 高考核心专题',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '压轴专题',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'bulletMassKg',
      kind: 'number',
      label: '滑块/子弹质量 m',
      unit: 'kg',
      min: 0.2,
      max: 4.0,
      step: 0.1,
      defaultValue: 1.0,
    },
    {
      key: 'blockMassKg',
      kind: 'number',
      label: '木板/木块质量 M',
      unit: 'kg',
      min: 1.0,
      max: 12.0,
      step: 0.5,
      defaultValue: 3.0,
    },
    {
      key: 'v0Mps',
      kind: 'number',
      label: '入射初速度 v₀',
      unit: 'm/s',
      min: 2,
      max: 20,
      step: 1,
      defaultValue: 10,
    },
    {
      key: 'frictionN',
      kind: 'number',
      label: '恒定滑动阻力 f',
      unit: 'N',
      min: 5,
      max: 50,
      step: 1,
      defaultValue: 15,
    },
    {
      key: 'blockLengthM',
      kind: 'number',
      label: '木板长度 L',
      unit: 'm',
      min: 0.6,
      max: 5.0,
      step: 0.1,
      defaultValue: 3.2,
    },
  ],

  presets: bulletBlockPresets,

  layers: [
    { id: 'track', label: '光滑地面与双体位移标尺', defaultVisible: true },
    { id: 'energy-bars', label: '动能与摩擦生热 Q = f·d_相 账本', defaultVisible: true },
    { id: 'vt-mini', label: '共速/穿出 v-t 面积（相对位移）', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'vBullet', label: '滑块速度 v₁', unit: 'm/s', color: '#fb7185' },
    { key: 'vBlock', label: '木板速度 v₂', unit: 'm/s', color: '#38bdf8' },
    { key: 'relDispM', label: '相对位移 d_相', unit: 'm', color: '#fbbf24' },
    { key: 'heatQJ', label: '摩擦生热 Q', unit: 'J', color: '#f97316' },
    { key: 'totalMomentum', label: '系统总动量 p', unit: 'kg·m/s', color: '#4ade80' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.62, maxX: 2.62, minY: -1.74, maxY: 1.65 }),

  engine: bulletBlockEngine,

  getControlHandles(_state, params): ControlHandle[] {
    const vHandleX = -2.1 + clamp(params.v0Mps / 20, 0.1, 1) * 1.4;
    const lenHandleX = -1.2 + clamp(params.blockLengthM * 0.45, 0.25, 2.3);
    return [
      {
        id: 'drag-v0',
        label: `初速度 v₀=${params.v0Mps.toFixed(0)} m/s`,
        position: { x: vHandleX, y: 0.92 },
        origin: { x: -2.1, y: 0.92 },
        handleKind: 'vector',
        color: '#fb7185',
        onDrag(worldPos) {
          const f = clamp((worldPos.x + 2.1) / 1.4, 0.1, 1);
          return { v0Mps: clamp(Math.round(f * 20), 2, 20) };
        },
      },
      {
        id: 'drag-length',
        label: `木板长 L=${params.blockLengthM.toFixed(1)} m`,
        position: { x: lenHandleX, y: -0.05 },
        handleKind: 'point',
        color: '#38bdf8',
        onDrag(worldPos) {
          const nextL = clamp(Math.round(((worldPos.x + 1.2) / 0.45) * 10) / 10, 0.6, 5.0);
          return { blockLengthM: nextL };
        },
      },
    ];
  },

  getForceVectors(state, params): ForceVectorItem[] {
    if (state.phase !== 0) return [];
    return [
      {
        id: 'friction-on-bullet',
        label: `f = -${params.frictionN} N`,
        origin: { x: 0, y: 0.4 },
        force: { x: -params.frictionN, y: 0 },
        color: '#fb7185',
      },
      {
        id: 'friction-on-block',
        label: `f' = +${params.frictionN} N`,
        origin: { x: 0, y: -0.05 },
        force: { x: params.frictionN, y: 0 },
        color: '#38bdf8',
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    return [
      {
        id: 'momentum-cons',
        label: '系统水平动量守恒与共速公式',
        latex: 'm v_0 = (m + M) v_{\\text{共}}',
        substitutedLatex: `p = ${state.totalMomentum.toFixed(1)}\\,\\text{kg}\\cdot\\text{m/s},\\quad v_{\\text{共}} = ${state.vCommonMps.toFixed(2)}\\,\\text{m/s}`,
      },
      {
        id: 'heat-min-len',
        label: '摩擦生热与最小不滑落板长',
        latex: 'Q = f\\cdot d_{\\text{相}} = \\frac{1}{2}\\frac{mM}{m+M}v_0^2 \\Rightarrow L_{\\min} = \\frac{Q_{\\max}}{f}',
        substitutedLatex: `d_{\\text{相}} = ${state.relDispM.toFixed(2)}\\,\\text{m},\\quad Q = ${state.heatQJ.toFixed(1)}\\,\\text{J},\\quad L_{\\min} = ${state.minLengthM.toFixed(2)}\\,\\text{m}\\ (L=${params.blockLengthM.toFixed(1)}\\,\\text{m})`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    return {
      width: 820,
      height: 520,
      viewBox: { minX: -2.6, maxX: 2.6, minY: -1.8, maxY: 1.8 },
      title: '子弹打木块与滑块-木板模型',
      primitives: [
        { kind: 'line', x1: -2.4, y1: -0.25, x2: 2.4, y2: -0.25 },
        { kind: 'rect', x: -1.2, y: -0.25, width: clamp(params.blockLengthM * 0.45, 0.3, 2.2), height: 0.36 },
        { kind: 'block', cx: -1.2 + state.relDispM * 0.45, cy: 0.28, width: 0.32, height: 0.32, label: 'm' },
        {
          kind: 'text',
          x: 0,
          y: 1.5,
          text: `v1=${state.vBullet.toFixed(2)} | v2=${state.vBlock.toFixed(2)} | d相=${state.relDispM.toFixed(2)}m | Q=${state.heatQJ.toFixed(1)}J`,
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

    const worldScale = 0.45;
    // 跟随木板左端居中显示，防止滑出视野
    const camShift = Math.max(0, state.xBlock * worldScale - 0.8);
    const blockL = -1.2 + state.xBlock * worldScale - camShift;
    const blockW = clamp(params.blockLengthM * worldScale, 0.28, 2.4);
    const bulletX = -1.2 + state.xBullet * worldScale - camShift;

    // 1. 光滑水平面与木板/滑块
    if (activeLayers.has('track')) {
      const gL = worldToScreen(-2.5, -0.25, viewport);
      const gR = worldToScreen(2.5, -0.25, viewport);
      ctx.save();
      ctx.strokeStyle = muted;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(gL.x, gL.y);
      ctx.lineTo(gR.x, gR.y);
      ctx.stroke();

      // 长木板 M
      const bTL = worldToScreen(blockL, 0.14, viewport);
      const bBR = worldToScreen(blockL + blockW, -0.25, viewport);
      ctx.fillStyle = isPaper ? '#dbeafe' : 'rgba(56,189,248,0.22)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.fillRect(bTL.x, bTL.y, bBR.x - bTL.x, bBR.y - bTL.y);
      ctx.strokeRect(bTL.x, bTL.y, bBR.x - bTL.x, bBR.y - bTL.y);

      // 摩擦划痕（相对位移 d_rel）
      const scratchEnd = worldToScreen(blockL + state.relDispM * worldScale, 0.14, viewport);
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(bTL.x, bTL.y);
      ctx.lineTo(scratchEnd.x, bTL.y);
      ctx.stroke();

      // 滑块/子弹 m
      const mTL = worldToScreen(bulletX - 0.16, 0.52, viewport);
      const mBR = worldToScreen(bulletX + 0.16, 0.14, viewport);
      ctx.fillStyle = isPaper ? '#ffe4e6' : 'rgba(251,113,133,0.28)';
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 2.2;
      ctx.fillRect(mTL.x, mTL.y, mBR.x - mTL.x, mBR.y - mTL.y);
      ctx.strokeRect(mTL.x, mTL.y, mBR.x - mTL.x, mBR.y - mTL.y);

      ctx.fillStyle = ink;
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`m=${params.bulletMassKg}kg`, (mTL.x + mBR.x) / 2, (mTL.y + mBR.y) / 2);
      ctx.fillText(`M=${params.blockMassKg}kg (L=${params.blockLengthM}m, L_min=${state.minLengthM.toFixed(2)}m)`, (bTL.x + bBR.x) / 2, (bTL.y + bBR.y) / 2);

      const statusPt = worldToScreen(0, 1.48, viewport);
      const statusText =
        state.phase === 1
          ? `已共速！v₁ = v₂ = ${state.vCommonMps.toFixed(2)} m/s（未穿出）`
          : state.phase === 2
            ? `已穿出木板！v₁=${state.vBullet.toFixed(2)} m/s > v₂=${state.vBlock.toFixed(2)} m/s`
            : `相对滑动中：v₁=${state.vBullet.toFixed(2)} m/s ↓ | v₂=${state.vBlock.toFixed(2)} m/s ↑`;
      ctx.fillStyle = state.phase === 2 ? '#fb7185' : state.phase === 1 ? '#4ade80' : '#fbbf24';
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.fillText(statusText, statusPt.x, statusPt.y);
      ctx.restore();
    }

    // 2. 左下：能量转化柱状对账（E_k1 + E_k2 + Q = E_k0）
    if (activeLayers.has('energy-bars')) {
      const eTL = worldToScreen(-2.45, -0.55, viewport);
      const eBR = worldToScreen(-0.1, -1.62, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(eTL.x, eTL.y, eBR.x - eTL.x, eBR.y - eTL.y, 10);
      ctx.fill();
      ctx.stroke();

      const maxE = Math.max(1, state.initEkJ);
      const bars = [
        { label: 'E_k0', val: state.initEkJ, col: '#94a3b8' },
        { label: 'E_k总', val: state.totalEkJ, col: '#38bdf8' },
        { label: '生热Q', val: state.heatQJ, col: '#f97316' },
      ];
      const barBaseY = eBR.y - 24;
      const barMaxH = eBR.y - eTL.y - 48;
      bars.forEach((b, idx) => {
        const bx = eTL.x + 28 + idx * ((eBR.x - eTL.x - 56) / 3);
        const h = clamp((b.val / maxE) * barMaxH, 2, barMaxH);
        ctx.fillStyle = b.col;
        ctx.fillRect(bx, barBaseY - h, 36, h);
        ctx.fillStyle = ink;
        ctx.font = '600 10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(b.label, bx + 18, barBaseY + 13);
        ctx.fillText(`${b.val.toFixed(1)}J`, bx + 18, barBaseY - h - 7);
      });
      ctx.restore();
    }

    // 3. 右下：v-t 图像（阴影三角形面积 = 相对位移 d_相）
    if (activeLayers.has('vt-mini')) {
      const vTL = worldToScreen(0.15, -0.55, viewport);
      const vBR = worldToScreen(2.45, -1.62, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(vTL.x, vTL.y, vBR.x - vTL.x, vBR.y - vTL.y, 10);
      ctx.fill();
      ctx.stroke();

      const ox = vTL.x + 28;
      const oy = vBR.y - 22;
      const pw = vBR.x - vTL.x - 44;
      const ph = vBR.y - vTL.y - 44;
      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(ox, oy - ph);
      ctx.lineTo(ox, oy);
      ctx.lineTo(ox + pw, oy);
      ctx.stroke();

      const tCom = (params.v0Mps - state.vCommonMps) / (params.frictionN / params.bulletMassKg);
      const tAxis = Math.max(0.5, tCom * 1.35);
      const vAxis = Math.max(2, params.v0Mps * 1.1);
      const xCom = ox + (tCom / tAxis) * pw;
      const yV0 = oy - (params.v0Mps / vAxis) * ph;
      const yCom = oy - (state.vCommonMps / vAxis) * ph;

      // 阴影三角形 = 最大相对位移 L_min
      ctx.fillStyle = isPaper ? 'rgba(249,115,22,0.18)' : 'rgba(249,115,22,0.22)';
      ctx.beginPath();
      ctx.moveTo(ox, yV0);
      ctx.lineTo(xCom, yCom);
      ctx.lineTo(ox, oy);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(ox, yV0);
      ctx.lineTo(xCom, yCom);
      ctx.lineTo(ox + pw, yCom);
      ctx.stroke();

      ctx.strokeStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(xCom, yCom);
      ctx.lineTo(ox + pw, yCom);
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`v-t 阴影面积 = 相对位移 d_相 (${state.relDispM.toFixed(2)}m)`, vTL.x + 10, vTL.y + 14);
      ctx.restore();
    }
  },
};
