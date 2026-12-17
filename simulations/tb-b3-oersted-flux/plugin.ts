import {
  getPixelsPerMeter,
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  oerstedFluxEngine,
  type OerstedFluxParams,
  type OerstedFluxState,
} from './engine.js';
import { oerstedFluxPresets } from './presets.js';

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

export const oerstedFluxPlugin: SimulationPluginV2<OerstedFluxParams, OerstedFluxState> = {
  meta: {
    id: 'tb-b3-oersted-flux',
    title: '奥斯特实验、安培定则与磁通量变化',
    textbookRef: '人教版 必修第三册 第十三章 第1–3节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '实验模块',
      defaultValue: 'oersted',
      options: [
        { label: '奥斯特实验与安培定则（直导线+小磁针）', value: 'oersted' },
        { label: '磁通量 Φ = BS cosα 与翻转变化量', value: 'flux' },
      ],
    },
    {
      key: 'currentA',
      kind: 'number',
      label: '导线电流 I（向北为正）',
      unit: 'A',
      min: -15,
      max: 15,
      step: 0.5,
      defaultValue: 6,
    },
    {
      key: 'wireDistCm',
      kind: 'number',
      label: '导线距磁针距离 d',
      unit: 'cm',
      min: 2,
      max: 15,
      step: 0.5,
      defaultValue: 4,
    },
    {
      key: 'bFieldT',
      kind: 'number',
      label: '匀强磁感应强度 B',
      unit: 'T',
      min: 0.1,
      max: 1.5,
      step: 0.1,
      defaultValue: 0.8,
    },
    {
      key: 'coilAreaM2',
      kind: 'number',
      label: '线圈面积 S',
      unit: 'm²',
      min: 0.05,
      max: 0.5,
      step: 0.05,
      defaultValue: 0.25,
    },
    {
      key: 'coilAngleDeg',
      kind: 'number',
      label: '线圈法线与 B 夹角 α',
      unit: '°',
      min: 0,
      max: 180,
      step: 5,
      defaultValue: 0,
    },
    {
      key: 'omegaRadS',
      kind: 'number',
      label: '线圈转动角速度 ω',
      unit: 'rad/s',
      min: 0,
      max: 3.5,
      step: 0.2,
      defaultValue: 0,
    },
  ],

  presets: oerstedFluxPresets,

  layers: [
    { id: 'field-lines', label: '磁场与安培定则磁感线', defaultVisible: true },
    { id: 'vectors', label: '合成磁场/法线矢量', defaultVisible: true },
    { id: 'hud', label: '定量读数标牌', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'wireFieldMicroT', label: '电流磁场 B_I', unit: 'μT', color: '#38bdf8' },
    { key: 'needleAngleDeg', label: '磁针偏角 θ', unit: '°', color: '#fb7185' },
    { key: 'fluxWb', label: '磁通量 Φ', unit: 'Wb', color: '#4ade80' },
    { key: 'deltaFluxWb', label: '变化量 ΔΦ', unit: 'Wb', color: '#fbbf24' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.82, maxX: 2.35, minY: -1.69, maxY: 1.59 }),

  engine: oerstedFluxEngine,

  getControlHandles(state, params): ControlHandle[] {
    if (params.mode === 'oersted') {
      const y = clamp(params.currentA * 0.08, -1.2, 1.2);
      return [
        {
          id: 'drag-current',
          label: `电流 I=${params.currentA >= 0 ? '+' : ''}${params.currentA.toFixed(1)}A`,
          position: { x: -1.9, y },
          origin: { x: -1.9, y: 0 },
          handleKind: 'vector',
          color: '#fbbf24',
          onDrag(worldPos) {
            const nextI = clamp(Math.round((worldPos.y / 0.08) * 2) / 2, -15, 15);
            return { currentA: nextI };
          },
        },
      ];
    }
    const rad = (state.currentAngleDeg * Math.PI) / 180;
    return [
      {
        id: 'drag-coil-angle',
        label: `法线夹角 α=${Math.round(params.coilAngleDeg)}°`,
        position: { x: Math.cos(rad) * 1.15, y: Math.sin(rad) * 1.15 },
        origin: { x: 0, y: 0 },
        handleKind: 'vector',
        color: '#4ade80',
        onDrag(worldPos) {
          let deg = (Math.atan2(worldPos.y, worldPos.x) * 180) / Math.PI;
          if (deg < 0) deg = Math.abs(deg);
          return { omegaRadS: 0, coilAngleDeg: clamp(Math.round(deg / 5) * 5, 0, 180) };
        },
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    if (params.mode === 'oersted') {
      return [
        {
          id: 'oersted-field',
          label: '长直导线周围磁感应强度与磁针偏角',
          latex: 'B_I = \\frac{\\mu_0 I}{2\\pi d},\\quad \\tan\\theta = \\frac{B_I}{B_{\\text{地}}}',
          substitutedLatex: `B_I = ${state.wireFieldMicroT.toFixed(1)}\\,\\mu\\text{T},\\quad \\theta = ${state.needleAngleDeg.toFixed(1)}^\\circ`,
        },
      ];
    }
    return [
      {
        id: 'flux-def',
        label: '磁通量定义（α 为法线与 B 夹角）',
        latex: '\\Phi = B S \\cos\\alpha',
        substitutedLatex: `\\Phi = ${params.bFieldT.toFixed(1)}\\times ${params.coilAreaM2.toFixed(2)}\\times\\cos(${state.currentAngleDeg.toFixed(0)}^\\circ) = ${state.fluxWb.toFixed(3)}\\,\\text{Wb}`,
      },
      {
        id: 'delta-flux',
        label: '磁通量变化量（正反面符号不可忽略）',
        latex: '\\Delta\\Phi = \\Phi - \\Phi_0',
        substitutedLatex: `\\Delta\\Phi = ${state.deltaFluxWb.toFixed(3)}\\,\\text{Wb}\\quad (BS = ${(params.bFieldT * params.coilAreaM2).toFixed(3)}\\,\\text{Wb})`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    return {
      width: 800,
      height: 520,
      viewBox: { minX: -2.6, maxX: 2.6, minY: -1.8, maxY: 1.8 },
      title: params.mode === 'oersted' ? '奥斯特实验与安培定则示意图' : '磁通量 Φ=BS cosα 示意图',
      primitives: [
        { kind: 'circle', cx: 0, cy: 0, r: 0.9 },
        {
          kind: 'text',
          x: 0,
          y: 1.5,
          text:
            params.mode === 'oersted'
              ? `I=${params.currentA}A | B_I=${state.wireFieldMicroT.toFixed(1)}μT | θ=${state.needleAngleDeg.toFixed(1)}°`
              : `B=${params.bFieldT}T, S=${params.coilAreaM2}m² | Φ=${state.fluxWb.toFixed(3)}Wb`,
          align: 'middle',
        },
      ],
    };
  },

  renderCanvas(ctx, state, params, viewport, activeLayers) {
    const isPaper = viewport.theme === 'projector';
    const ppm = getPixelsPerMeter(viewport);
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';

    if (params.mode === 'oersted') {
      const center = worldToScreen(0, 0, viewport);
      const compassR = Math.max(66, 0.92 * ppm);

      ctx.save();
      // 指南针外环金属刻度盘（俯视图：上北下南，强化大屏辨识度）
      ctx.fillStyle = isPaper ? 'rgba(226,232,240,0.9)' : 'rgba(30,41,59,0.85)';
      ctx.strokeStyle = isPaper ? '#475569' : 'rgba(148,163,184,0.65)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(center.x, center.y, compassR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // 360° 罗盘刻度线
      ctx.strokeStyle = muted;
      for (let deg = 0; deg < 360; deg += 15) {
        const a = (deg * Math.PI) / 180;
        const inner = deg % 45 === 0 ? compassR - 11 : compassR - 6;
        ctx.lineWidth = deg % 45 === 0 ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(center.x + Math.cos(a) * inner, center.y + Math.sin(a) * inner);
        ctx.lineTo(center.x + Math.cos(a) * (compassR - 1), center.y + Math.sin(a) * (compassR - 1));
        ctx.stroke();
      }

      ctx.fillStyle = muted;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('北 N (B_地)', center.x, center.y - compassR - 14);
      ctx.fillText('南 S', center.x, center.y + compassR + 14);
      ctx.fillText('东 E', center.x + compassR + 20, center.y);
      ctx.fillText('西 W', center.x - compassR - 20, center.y);

      // 小磁针（偏转角 needleAngleDeg，顺时针偏东为正）
      const rad = (state.needleAngleDeg * Math.PI) / 180;
      const needleLen = compassR * 0.78;
      const nx = Math.sin(rad) * needleLen;
      const ny = -Math.cos(rad) * needleLen;
      // N 极红针
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(center.x, center.y);
      ctx.lineTo(center.x + nx, center.y + ny);
      ctx.stroke();
      // S 极蓝针
      ctx.strokeStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(center.x, center.y);
      ctx.lineTo(center.x - nx, center.y - ny);
      ctx.stroke();

      // 南北走向通电直导线（架在磁针上方）
      const wTop = worldToScreen(0, 1.45, viewport);
      const wBot = worldToScreen(0, -1.45, viewport);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(wTop.x, wTop.y);
      ctx.lineTo(wBot.x, wBot.y);
      ctx.stroke();

      if (Math.abs(params.currentA) > 0.1) {
        const dir = params.currentA > 0 ? -1 : 1; // 屏幕 y 向上为北(-1)
        drawArrow(ctx, center.x, center.y - dir * 24, center.x, center.y + dir * 68, '#f59e0b', 3.2);
      }

      // 右侧安培定则（截面同心磁感线示意）
      if (activeLayers.has('field-lines')) {
        const sc = worldToScreen(1.85, 0, viewport);
        ctx.strokeStyle = isPaper ? 'rgba(2,132,199,0.55)' : 'rgba(56,189,248,0.55)';
        ctx.lineWidth = 1.6;
        for (const rr of [24, 42, 60]) {
          ctx.beginPath();
          ctx.arc(sc.x, sc.y, rr, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(sc.x, sc.y, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.font = '700 13px ui-monospace, monospace';
        ctx.fillText(params.currentA >= 0 ? '⊙' : '⊗', sc.x, sc.y);
        ctx.fillStyle = ink;
        ctx.font = '600 11px system-ui, sans-serif';
        ctx.fillText('安培定则截面磁感线', sc.x, sc.y + 78);
      }

      if (activeLayers.has('hud')) {
        const hud = worldToScreen(-1.75, 1.42, viewport);
        ctx.fillStyle = ink;
        ctx.font = '700 12px ui-monospace, monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`I = ${params.currentA.toFixed(1)} A | B_I = ${state.wireFieldMicroT.toFixed(1)} μT | 偏角 θ = ${state.needleAngleDeg.toFixed(1)}°`, hud.x, hud.y);
      }
      ctx.restore();
    } else {
      // 磁通量模式：水平向右匀强磁场 + 可旋转线圈侧面投影 + 有效投影面积 S_⊥ = S cosα
      if (activeLayers.has('field-lines')) {
        for (const wy of [-1.05, -0.52, 0, 0.52, 1.05]) {
          const pL = worldToScreen(-2.35, wy, viewport);
          const pR = worldToScreen(1.8, wy, viewport);
          drawArrow(ctx, pL.x, pL.y, pR.x, pR.y, isPaper ? 'rgba(2,132,199,0.35)' : 'rgba(56,189,248,0.32)', 2);
        }
      }

      const center = worldToScreen(0, 0, viewport);
      const rad = (state.currentAngleDeg * Math.PI) / 180;
      // 线圈平面与法线垂直：法线沿 (cosα, sinα)，线圈平面沿 (-sinα, cosα)
      const halfL = 0.95;
      const p1 = worldToScreen(-Math.sin(rad) * halfL, Math.cos(rad) * halfL, viewport);
      const p2 = worldToScreen(Math.sin(rad) * halfL, -Math.cos(rad) * halfL, viewport);
      const nEnd = worldToScreen(Math.cos(rad) * 0.9, Math.sin(rad) * 0.9, viewport);

      ctx.save();
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();

      if (activeLayers.has('vectors')) {
        drawArrow(ctx, center.x, center.y, nEnd.x, nEnd.y, '#fbbf24', 2.8);
        ctx.fillStyle = '#fbbf24';
        ctx.font = '700 12px system-ui, sans-serif';
        ctx.fillText('法线 n', nEnd.x + 8, nEnd.y - 6);
      }

      // 有效投影高度（正对磁场的投影 S_⊥ = S|cosα|）
      const projX = worldToScreen(1.35, 0, viewport).x;
      const projTop = worldToScreen(1.35, Math.abs(Math.cos(rad)) * halfL, viewport).y;
      const projBot = worldToScreen(1.35, -Math.abs(Math.cos(rad)) * halfL, viewport).y;
      ctx.strokeStyle = state.fluxWb >= 0 ? '#38bdf8' : '#fb7185';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(projX, projTop);
      ctx.lineTo(projX, projBot);
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.font = '700 12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`S_⊥ = S|cosα|`, projX, projTop - 16);

      if (activeLayers.has('hud')) {
        const hud = worldToScreen(0, -1.52, viewport);
        ctx.fillStyle = ink;
        ctx.fillText(
          `α=${state.currentAngleDeg.toFixed(0)}° | Φ=${state.fluxWb.toFixed(3)} Wb | ΔΦ=${state.deltaFluxWb.toFixed(3)} Wb`,
          hud.x,
          hud.y
        );
      }
      ctx.restore();
    }
  },
};
