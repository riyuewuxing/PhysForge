import {
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type DirectScalarGroup,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  drawInstrumentPanel,
  labFont,
} from '../textbookVisualKit.js';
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

function drawCycleArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 16) return;
  const ux = dx / len;
  const uy = dy / len;
  const mx = (x1 + x2) * 0.5;
  const my = (y1 + y2) * 0.5;
  const h = 7.5;
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(mx + ux * h * 0.55, my + uy * h * 0.55);
  ctx.lineTo(mx - ux * h * 0.65 - uy * h * 0.45, my - uy * h * 0.65 + ux * h * 0.45);
  ctx.lineTo(mx - ux * h * 0.65 + uy * h * 0.45, my - uy * h * 0.65 - ux * h * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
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

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    return [
      {
        id: 'thermo-cycle-base',
        label: `基准 P₁=${params.pA_atm} / V₁=${params.vA_L}L / ${params.direction === 'cw' ? '热机' : '制冷'}`,
        keys: ['pA_atm', 'vA_L', 'moles', 'direction'],
        position: { x: 1.35, y: -1.32 },
        requiredLayer: 'pv-plot',
      },
    ];
  },

  getControlHandles(_state, params): ControlHandle[] {
    const x = -2.25 + clamp((params.vRatio - 1.5) / 2.0, 0, 1) * 1.8;
    const y = -0.75 + clamp((params.pRatio - 1.5) / 2.0, 0, 1) * 1.8;
    return [
      {
        id: 'drag-cycle-corner',
        label: `拖循环顶边/角点缩放 (P×${params.pRatio.toFixed(1)}, V×${params.vRatio.toFixed(1)})`,
        position: { x, y },
        hitSegment: { from: { x: -2.25, y }, to: { x, y } },
        showLabelWhenIdle: false,
        requiredLayer: 'pv-plot',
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
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentViolet = isPaper ? '#6d28d9' : '#a78bfa';

    const verts = getCycleVertices(params);
    const nR = params.moles * 8.314;
    const pMaxAxis = Math.max(...verts.map((v) => v.p)) * 1.22;
    const vMaxAxis = Math.max(...verts.map((v) => v.v)) * 1.22;
    const tMaxAxis = Math.max(state.maxTempK * 1.18, 220);
    const isEngine = state.netWorkCycleJ >= 0;

    // 1. 左图：精密热力学 P-V 循环示功仪（含等温参考双曲线、过程方向箭头与净功阴影面积）
    if (activeLayers.has('pv-plot')) {
      const tl = worldToScreen(-2.82, 1.56, viewport);
      const br = worldToScreen(-0.08, -1.36, viewport);
      const panel = drawInstrumentPanel(
        ctx,
        tl.x,
        tl.y,
        br.x - tl.x,
        br.y - tl.y,
        `P-V 示功图 · ${isEngine ? '顺时针热机' : '逆时针制冷'} W_净=${state.netWorkCycleJ >= 0 ? '+' : ''}${state.netWorkCycleJ.toFixed(0)}J`,
        isPaper,
        viewport
      );

      ctx.save();
      const ox = panel.innerL + 8;
      const oy = panel.innerB - 14;
      const pw = Math.max(80, panel.innerR - ox - 6);
      const ph = Math.max(80, oy - panel.innerT - 20);

      // 仪器网格
      ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.26)' : 'rgba(148,163,184,0.14)';
      ctx.lineWidth = 1;
      for (let i = 1; i <= 4; i++) {
        const gx = ox + (pw * i) / 4;
        const gy = oy - (ph * i) / 4;
        ctx.beginPath();
        ctx.moveTo(gx, oy - ph);
        ctx.lineTo(gx, oy);
        ctx.moveTo(ox, gy);
        ctx.lineTo(ox + pw, gy);
        ctx.stroke();
      }

      // 当前等温参考双曲线 PV = P_cur * V_cur（帮助直观判断温度升降）
      const pvCur = state.pAtm * state.vL;
      ctx.strokeStyle = isPaper ? 'rgba(109,40,217,0.34)' : 'rgba(167,139,250,0.34)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      let isoStarted = false;
      for (let i = 4; i <= 80; i++) {
        const vv = (vMaxAxis * i) / 80;
        const pp = pvCur / Math.max(0.05, vv);
        if (pp > pMaxAxis * 1.02) continue;
        const px = ox + (vv / vMaxAxis) * pw;
        const py = oy - (pp / pMaxAxis) * ph;
        if (!isoStarted) {
          ctx.moveTo(px, py);
          isoStarted = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // 坐标轴
      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ox, oy - ph);
      ctx.lineTo(ox, oy);
      ctx.lineTo(ox + pw, oy);
      ctx.stroke();

      // 闭合循环阴影面积 = 循环净功 W_净
      const pts = verts.map((vt) => ({
        x: ox + (vt.v / vMaxAxis) * pw,
        y: oy - (vt.p / pMaxAxis) * ph,
        label: vt.label,
      }));
      ctx.fillStyle = isEngine
        ? isPaper
          ? 'rgba(34,197,94,0.22)'
          : 'rgba(74,222,128,0.22)'
        : isPaper
          ? 'rgba(244,63,94,0.2)'
          : 'rgba(251,113,133,0.2)';
      ctx.strokeStyle = accentBlue;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      pts.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 各边过程方向箭头（区分顺时针/逆时针）
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i]!;
        const b = pts[(i + 1) % pts.length]!;
        drawCycleArrow(ctx, a.x, a.y, b.x, b.y, isEngine ? accentGreen : accentRose);
      }

      // 面积中心净功标识（避让默认位于中心附近的缩放拖拽角点手柄）
      const cenX = pts.reduce((s, p) => s + p.x, 0) / pts.length;
      const cenY = pts.reduce((s, p) => s + p.y, 0) / pts.length;
      const handleWorldX = -2.25 + clamp((params.vRatio - 1.5) / 2.0, 0, 1) * 1.8;
      const handleWorldY = -0.75 + clamp((params.pRatio - 1.5) / 2.0, 0, 1) * 1.8;
      const handleScreen = worldToScreen(handleWorldX, handleWorldY, viewport);
      const labelY = Math.hypot(handleScreen.x - cenX, handleScreen.y - cenY) < 28 ? Math.min(oy - 14, cenY + 24) : cenY;
      ctx.fillStyle = isEngine ? accentGreen : accentRose;
      ctx.font = labFont(10.5, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isEngine ? `净做功 +${state.netWorkCycleJ.toFixed(0)}J` : `净放热 ${state.netWorkCycleJ.toFixed(0)}J`, cenX, labelY);

      // 顶点标牌
      ctx.font = labFont(11, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      pts.forEach((pt) => {
        ctx.fillStyle = accentBlue;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = ink;
        ctx.fillText(pt.label, pt.x, pt.y - 6);
      });

      // 当前运动状态红点 + 坐标虚线投影
      const cx = ox + (state.vL / vMaxAxis) * pw;
      const cy = oy - (state.pAtm / pMaxAxis) * ph;
      ctx.strokeStyle = accentRose;
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, oy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(ox, cy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = accentRose;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 轴标尺与等温线图例（独立置于绘图区上方图例带，避免压边/重叠）
      ctx.fillStyle = muted;
      ctx.font = labFont(10, viewport, 600, true);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText('V (L)', ox + pw, oy + 4);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText('P (×10⁵Pa)', ox, oy - ph - 5);
      ctx.fillStyle = accentViolet;
      ctx.textAlign = 'right';
      ctx.fillText(`-- 等温 T=${state.tempK.toFixed(0)}K`, ox + pw, oy - ph - 5);
      ctx.restore();
    }

    // 2. 右图：精密同步映射 P-T 互译仪（过原点等容射线 + 最高温 T_max 抛物弧极值标尺）
    if (activeLayers.has('pt-plot')) {
      const tl = worldToScreen(0.08, 1.56, viewport);
      const br = worldToScreen(2.68, -1.36, viewport);
      const panel = drawInstrumentPanel(
        ctx,
        tl.x,
        tl.y,
        br.x - tl.x,
        br.y - tl.y,
        `P-T 同步互译图 · T=${state.tempK.toFixed(0)}K | U=${state.internalEnergyJ.toFixed(0)}J`,
        isPaper,
        viewport
      );

      ctx.save();
      const ox = panel.innerL + 8;
      const oy = panel.innerB - 14;
      const pw = Math.max(80, panel.innerR - ox - 6);
      const ph = Math.max(80, oy - panel.innerT - 20);

      // 仪器网格
      ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.26)' : 'rgba(148,163,184,0.14)';
      ctx.lineWidth = 1;
      for (let i = 1; i <= 4; i++) {
        const gx = ox + (pw * i) / 4;
        const gy = oy - (ph * i) / 4;
        ctx.beginPath();
        ctx.moveTo(gx, oy - ph);
        ctx.lineTo(gx, oy);
        ctx.moveTo(ox, gy);
        ctx.lineTo(ox + pw, gy);
        ctx.stroke();
      }

      // 坐标轴
      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ox, oy - ph);
      ctx.lineTo(ox, oy);
      ctx.lineTo(ox + pw, oy);
      ctx.stroke();

      // 过原点等容参考射线（P ∝ T）
      ctx.strokeStyle = isPaper ? 'rgba(100,116,139,0.34)' : 'rgba(148,163,184,0.28)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.3;
      const seenV = new Set<string>();
      verts.forEach((vt) => {
        const key = vt.v.toFixed(2);
        if (seenV.has(key)) return;
        seenV.add(key);
        const tt = (vt.p * vt.v * 100) / nR;
        const px = ox + (tt / tMaxAxis) * pw;
        const py = oy - (vt.p / pMaxAxis) * ph;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(px, py);
        ctx.stroke();
      });
      ctx.setLineDash([]);

      // 高密采样 P-T 闭合映射轨迹（自动定位斜线段抛物弧最高温 T_max）
      let peakT = -1;
      let peakPx = ox;
      let peakPy = oy;
      const sampled: Array<{ x: number; y: number }> = [];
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
        sampled.push({ x: px, y: py });
        if (tt > peakT) {
          peakT = tt;
          peakPx = px;
          peakPy = py;
        }
      }

      ctx.fillStyle = isPaper ? 'rgba(245,158,11,0.12)' : 'rgba(251,191,36,0.14)';
      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      sampled.forEach((pt, i) => {
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 采样过程箭头（每段中点画 1 枚）
      for (let seg = 0; seg < verts.length; seg++) {
        const idx1 = Math.floor(((seg + 0.45) / verts.length) * totalSamples);
        const idx2 = Math.floor(((seg + 0.55) / verts.length) * totalSamples);
        const p1 = sampled[idx1];
        const p2 = sampled[idx2];
        if (p1 && p2) drawCycleArrow(ctx, p1.x, p1.y, p2.x, p2.y, accentAmber);
      }

      // 标注顶点
      ctx.font = labFont(11, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      verts.forEach((vt) => {
        const tt = (vt.p * vt.v * 100) / nR;
        const px = ox + (tt / tMaxAxis) * pw;
        const py = oy - (vt.p / pMaxAxis) * ph;
        ctx.fillStyle = accentAmber;
        ctx.beginPath();
        ctx.arc(px, py, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = ink;
        ctx.fillText(vt.label, px, py - 6);
      });

      // 最高温 T_max 竖直标尺（在三角形斜线模式下直击“先升后降”极值点）
      ctx.strokeStyle = accentGreen;
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(peakPx, peakPy);
      ctx.lineTo(peakPx, oy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = accentGreen;
      ctx.font = labFont(10, viewport, 700, true);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`T_max=${peakT.toFixed(0)}K`, ox + pw, oy - ph - 5);

      // 当前同步状态发光红点
      const curX = ox + (state.tempK / tMaxAxis) * pw;
      const curY = oy - (state.pAtm / pMaxAxis) * ph;
      ctx.fillStyle = accentRose;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(curX, curY, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 轴标尺说明（图例带左右分离，避免“过原点虚线=等容”与“T_max”重叠）
      ctx.fillStyle = muted;
      ctx.font = labFont(10, viewport, 600, true);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText('T (K)', ox + pw, oy + 4);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText('过原点虚线=等容', ox, oy - ph - 5);
      ctx.restore();
    }
  },
};
export default thermoPvCyclePlugin;
