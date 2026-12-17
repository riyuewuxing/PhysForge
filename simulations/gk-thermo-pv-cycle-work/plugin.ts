import {
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  getCycleVertices,
  thermoPvCycleEngine,
  type ThermoPvCycleParams,
  type ThermoPvCycleState,
} from './engine.js';
import { thermoPvCyclePresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const thermoPvCyclePlugin: SimulationPluginV2<ThermoPvCycleParams, ThermoPvCycleState> = {
  meta: {
    id: 'gk-thermo-pv-cycle-work',
    title: '理想气体 P-V / P-T 三图互译与循环做功吸放热专题',
    textbookRef: '人教版 选择性必修三 第三章 高考核心专题',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '压轴专题',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'shape',
      kind: 'select',
      label: '循环拓扑形状',
      defaultValue: 'rect-pv',
      options: [
        { label: '矩形循环（等压 + 等容）', value: 'rect-pv' },
        { label: '三角形斜线循环（含温度先升后降）', value: 'triangle-pv' },
      ],
    },
    { key: 'pA_atm', kind: 'number', label: '基准压强 P₁', unit: '×10⁵Pa', min: 0.6, max: 2.0, step: 0.2, defaultValue: 1.0 },
    { key: 'vA_L', kind: 'number', label: '基准体积 V₁', unit: 'L', min: 1.0, max: 3.0, step: 0.5, defaultValue: 2.0 },
    { key: 'pRatio', kind: 'number', label: '压强倍率 P₂/P₁', unit: '倍', min: 1.5, max: 3.5, step: 0.25, defaultValue: 2.5 },
    { key: 'vRatio', kind: 'number', label: '体积倍率 V₂/V₁', unit: '倍', min: 1.5, max: 3.5, step: 0.25, defaultValue: 2.5 },
    { key: 'moles', kind: 'number', label: '气体物质的量 n', unit: 'mol', min: 0.5, max: 2.0, step: 0.1, defaultValue: 1.0 },
    {
      key: 'direction',
      kind: 'select',
      label: '循环方向',
      defaultValue: 'cw',
      options: [
        { label: '顺时针（热机：净对外做正功、净吸热）', value: 'cw' },
        { label: '逆时针（制冷：外界净做功、净放热）', value: 'ccw' },
      ],
    },
  ],

  presets: thermoPvCyclePresets,

  layers: [
    { id: 'pv-plot', label: '左图：P-V 闭合循环与做功阴影面积', defaultVisible: true },
    { id: 'pt-plot', label: '右图：同步映射 P-T 图像（等容过原点）', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'pAtm', label: '压强 P', unit: '×10⁵Pa', color: '#38bdf8' },
    { key: 'vL', label: '体积 V', unit: 'L', color: '#4ade80' },
    { key: 'tempK', label: '温度 T', unit: 'K', color: '#fb7185' },
    { key: 'internalEnergyJ', label: '内能 U', unit: 'J', color: '#fbbf24' },
    { key: 'netWorkCycleJ', label: '循环净功 W_净', unit: 'J', color: '#a78bfa' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.95, maxX: 2.72, minY: -1.44, maxY: 1.64 }),

  engine: thermoPvCycleEngine,

  getControlHandles(_state, params): ControlHandle[] {
    const x = -2.25 + clamp((params.vRatio - 1.5) / 2.0, 0, 1) * 1.8;
    const y = -0.75 + clamp((params.pRatio - 1.5) / 2.0, 0, 1) * 1.8;
    return [
      {
        id: 'drag-cycle-corner',
        label: `拉大循环 (P×${params.pRatio.toFixed(1)}, V×${params.vRatio.toFixed(1)})`,
        position: { x, y },
        handleKind: 'point',
        color: '#fbbf24',
        onDrag(worldPos) {
          const vf = clamp((worldPos.x + 2.25) / 1.8, 0, 1);
          const pf = clamp((worldPos.y + 0.75) / 1.8, 0, 1);
          return {
            vRatio: clamp(Math.round((1.5 + vf * 2.0) * 4) / 4, 1.5, 3.5),
            pRatio: clamp(Math.round((1.5 + pf * 2.0) * 4) / 4, 1.5, 3.5),
          };
        },
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    return [
      {
        id: 'first-law-cycle',
        label: '热力学第一定律闭合循环对账（ΔU = 0）',
        latex: '\\Delta U = Q - W_{\\text{外}} \\xrightarrow{\\text{整循环}\\ \\Delta U=0} Q_{\\text{净}} = W_{\\text{净}} = \\oint P\\,dV',
        substitutedLatex: `W_{\\text{净}} = Q_{\\text{净}} = ${state.netWorkCycleJ >= 0 ? '+' : ''}${state.netWorkCycleJ.toFixed(0)}\\,\\text{J}\\ (${params.direction === 'cw' ? '\\text{净吸热对外做功}' : '\\text{净放热外界做功}'})`,
      },
      {
        id: 'state-temp',
        label: '理想气体状态方程与当前内能',
        latex: 'PV = nRT,\\quad U = \\frac{3}{2}PV',
        substitutedLatex: `T = ${state.tempK.toFixed(0)}\\,\\text{K},\\quad U = ${state.internalEnergyJ.toFixed(0)}\\,\\text{J}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    return {
      width: 820,
      height: 520,
      viewBox: { minX: -2.6, maxX: 2.6, minY: -1.8, maxY: 1.8 },
      title: `理想气体 P-V 与 P-T 双图互译 (${params.shape})`,
      primitives: [
        { kind: 'rect', x: -2.45, y: -1.2, width: 2.3, height: 2.5 },
        { kind: 'rect', x: 0.15, y: -1.2, width: 2.3, height: 2.5 },
        {
          kind: 'text',
          x: 0,
          y: 1.55,
          text: `W净=${state.netWorkCycleJ.toFixed(0)}J | T=${state.tempK.toFixed(0)}K | U=${state.internalEnergyJ.toFixed(0)}J`,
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
    const verts = getCycleVertices(params);
    const nR = params.moles * 8.314;

    const pMaxAxis = Math.max(...verts.map((v) => v.p)) * 1.2;
    const vMaxAxis = Math.max(...verts.map((v) => v.v)) * 1.2;
    const tMaxAxis = Math.max(state.maxTempK * 1.18, 200);

    // 1. 左图：P-V 闭合循环与阴影做功面积
    if (activeLayers.has('pv-plot')) {
      const tl = worldToScreen(-2.6, 1.52, viewport);
      const br = worldToScreen(-0.1, -1.32, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y, 12);
      ctx.fill();
      ctx.stroke();

      const ox = tl.x + 36;
      const oy = br.y - 30;
      const pw = br.x - tl.x - 52;
      const ph = br.y - tl.y - 62;

      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ox, oy - ph);
      ctx.lineTo(ox, oy);
      ctx.lineTo(ox + pw, oy);
      ctx.stroke();

      // 阴影面积 = 循环净功 W_net
      ctx.fillStyle = state.netWorkCycleJ >= 0 ? 'rgba(74,222,128,0.18)' : 'rgba(251,113,133,0.18)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      verts.forEach((vt, idx) => {
        const px = ox + (vt.v / vMaxAxis) * pw;
        const py = oy - (vt.p / pMaxAxis) * ph;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 顶点标签
      ctx.fillStyle = ink;
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.textAlign = 'center';
      verts.forEach((vt) => {
        const px = ox + (vt.v / vMaxAxis) * pw;
        const py = oy - (vt.p / pMaxAxis) * ph;
        ctx.fillText(vt.label, px, py - 10);
      });

      // 当前状态红点
      const cx = ox + (state.vL / vMaxAxis) * pw;
      const cy = oy - (state.pAtm / pMaxAxis) * ph;
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = ink;
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`P-V 图（面积 = W_净 = ${state.netWorkCycleJ >= 0 ? '+' : ''}${state.netWorkCycleJ.toFixed(0)} J）`, tl.x + 12, tl.y + 18);
      ctx.restore();
    }

    // 2. 右图：同步映射的 P-T 图（过原点虚线即等容线！）
    if (activeLayers.has('pt-plot')) {
      const tl = worldToScreen(0.1, 1.52, viewport);
      const br = worldToScreen(2.6, -1.32, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y, 12);
      ctx.fill();
      ctx.stroke();

      const ox = tl.x + 36;
      const oy = br.y - 30;
      const pw = br.x - tl.x - 52;
      const ph = br.y - tl.y - 62;

      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ox, oy - ph);
      ctx.lineTo(ox, oy);
      ctx.lineTo(ox + pw, oy);
      ctx.stroke();

      // 绘制高密采样映射曲线（斜线段在 P-T 图上呈现明显抛物弧，凸显温度先升后降！）
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      const totalSamples = 120;
      for (let i = 0; i <= totalSamples; i++) {
        const s = (i / totalSamples) * verts.length;
        const seg = Math.min(verts.length - 1, Math.floor(s));
        const f = s - seg;
        const a = verts[seg]!;
        const b = verts[(seg + 1) % verts.length]!;
        const pp = a.p + (b.p - a.p) * f;
        const vv = a.v + (b.v - a.v) * f;
        const tt = (pp * vv * 100) / nR;
        const px = ox + (tt / tMaxAxis) * pw;
        const py = oy - (pp / pMaxAxis) * ph;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();

      // 顶点映射标注与原点等容射线
      ctx.strokeStyle = isPaper ? 'rgba(100,116,139,0.28)' : 'rgba(148,163,184,0.24)';
      ctx.setLineDash([4, 4]);
      verts.forEach((vt) => {
        const tt = (vt.p * vt.v * 100) / nR;
        const px = ox + (tt / tMaxAxis) * pw;
        const py = oy - (vt.p / pMaxAxis) * ph;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(px, py);
        ctx.stroke();
        ctx.fillStyle = ink;
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(vt.label, px, py - 10);
      });
      ctx.setLineDash([]);

      // 当前同步状态红点
      const curX = ox + (state.tempK / tMaxAxis) * pw;
      const curY = oy - (state.pAtm / pMaxAxis) * ph;
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc(curX, curY, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = ink;
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`P-T 同步互译图（当前 T=${state.tempK.toFixed(0)}K, 过原点虚线=等容）`, tl.x + 12, tl.y + 18);
      ctx.restore();
    }
  },
};
