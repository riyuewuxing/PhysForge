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
  drawLabTrack,
  labFont,
} from '../textbookVisualKit.js';
import {
  ampereForceEngine,
  type AmpereForceParams,
  type AmpereForceState,
} from './engine.js';
import { ampereForcePresets } from './presets.js';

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
  const head = Math.min(11, Math.max(6, len * 0.28));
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

export const ampereForcePlugin: SimulationPluginV2<AmpereForceParams, AmpereForceState> = {
  meta: {
    id: 'tb-x2-ampere-force',
    title: '安培力、左手定则与磁电式电流表原理',
    textbookRef: '人教版 选择性必修二 第一章 第1节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '实验装置',
      defaultValue: 'wire-rail',
      options: [
        { label: '通电导体棒受力（左手定则）', value: 'wire-rail' },
        { label: '磁电式电流表（辐向均匀磁场）', value: 'galvanometer' },
      ],
    },
    {
      key: 'bFieldT',
      kind: 'number',
      label: '磁感应强度 B',
      unit: 'T',
      min: 0.1,
      max: 1.5,
      step: 0.1,
      defaultValue: 0.6,
    },
    {
      key: 'currentA',
      kind: 'number',
      label: '通电电流 I',
      unit: 'A',
      min: -8,
      max: 8,
      step: 0.5,
      defaultValue: 4,
    },
    {
      key: 'wireLengthM',
      kind: 'number',
      label: '导体有效长度 L',
      unit: 'm',
      min: 0.1,
      max: 0.8,
      step: 0.05,
      defaultValue: 0.4,
    },
    {
      key: 'angleDeg',
      kind: 'number',
      label: '电流与磁场夹角 θ',
      unit: '°',
      min: 0,
      max: 90,
      step: 5,
      defaultValue: 90,
    },
    {
      key: 'massKg',
      kind: 'number',
      label: '导体棒质量 m',
      unit: 'kg',
      min: 0.05,
      max: 0.5,
      step: 0.05,
      defaultValue: 0.2,
    },
    {
      key: 'turnsN',
      kind: 'number',
      label: '电流表线圈匝数 N',
      unit: '匝',
      min: 50,
      max: 300,
      step: 25,
      defaultValue: 200,
    },
  ],

  presets: ampereForcePresets,

  layers: [
    { id: 'bfield', label: '匀强/辐向磁场线', defaultVisible: true },
    { id: 'vectors', label: '电流 I 与安培力 F 矢量', defaultVisible: true },
    { id: 'hud', label: '定量公式与刻度读数', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'ampereForceN', label: '安培力 F_安', unit: 'N', color: '#fb7185' },
    { key: 'accelMps2', label: '导体棒加速度 a', unit: 'm/s²', color: '#38bdf8' },
    { key: 'wireV', label: '导体棒速度 v', unit: 'm/s', color: '#4ade80' },
    { key: 'galvoAngleDeg', label: '表针偏转角 α', unit: '°', color: '#fbbf24' },
  ],

  classroomStatic: (params) => params.mode === 'galvanometer',

  defaultView: createSafeDefaultView({ minX: -2.45, maxX: 2.45, minY: -1.62, maxY: 1.62 }),

  engine: ampereForceEngine,

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    if (params.mode === 'galvanometer') {
      return [
        {
          id: 'ampere-specs',
          label: `线圈 N=${params.turnsN}匝 / B=${params.bFieldT.toFixed(1)}T`,
          keys: ['turnsN', 'bFieldT'],
          position: { x: 0.0, y: -1.48 },
          requiredLayer: 'bfield',
        },
      ];
    }
    return [
      {
        id: 'ampere-specs',
        label: `L=${params.wireLengthM.toFixed(2)}m / θ=${params.angleDeg}° / m=${params.massKg.toFixed(2)}kg`,
        keys: ['wireLengthM', 'angleDeg', 'massKg'],
        position: { x: 0.0, y: -1.48 },
        requiredLayer: 'bfield',
      },
    ];
  },

  getControlHandles(state, params): ControlHandle[] {
    const y = clamp(params.currentA * 0.13, -1.1, 1.1);
    const by = clamp((params.bFieldT - 0.8) * 1.2, -1.0, 1.0);
    const handles: ControlHandle[] = [
      {
        id: 'drag-current-i',
        label: `上下拖调电流 I = ${params.currentA >= 0 ? '+' : ''}${params.currentA.toFixed(1)} A`,
        position: { x: -2.05, y },
        origin: { x: -2.05, y: 0 },
        hitSegment: { from: { x: -2.05, y: Math.min(-0.3, y) }, to: { x: -2.05, y: Math.max(0.3, y) } },
        showLabelWhenIdle: false,
        requiredLayer: 'vectors',
        handleKind: 'vector',
        color: '#fbbf24',
        onDrag(worldPos) {
          const nextI = clamp(Math.round((worldPos.y / 0.13) * 2) / 2, -8, 8);
          return { currentA: nextI };
        },
      },
      {
        id: 'drag-bfield',
        label: `上下拖调磁场 B = ${params.bFieldT.toFixed(1)} T`,
        position: { x: 2.05, y: by },
        origin: { x: 2.05, y: -0.96 },
        hitSegment: { from: { x: 2.05, y: -0.96 }, to: { x: 2.05, y: Math.max(-0.4, by) } },
        showLabelWhenIdle: false,
        requiredLayer: 'bfield',
        handleKind: 'vector',
        color: '#38bdf8',
        onDrag(worldPos) {
          const nextB = clamp(Math.round((0.8 + worldPos.y / 1.2) * 10) / 10, 0.1, 1.5);
          return { bFieldT: nextB };
        },
      },
    ];
    if (params.mode === 'wire-rail') {
      const wx = clamp(state.wireX, -1.4, 1.4);
      handles.push({
        id: 'drag-wire-body',
        label: `上下拖导体棒调电流 I = ${params.currentA >= 0 ? '+' : ''}${params.currentA.toFixed(1)} A`,
        position: { x: wx, y: 0 },
        hitSegment: { from: { x: wx, y: -0.82 }, to: { x: wx, y: 0.82 } },
        showWhenIdle: false,
        requiredLayer: 'vectors',
        handleKind: 'vector',
        color: '#fbbf24',
        onDrag(worldPos) {
          const nextI = clamp(Math.round((worldPos.y / 0.13) * 2) / 2, -8, 8);
          return { currentA: nextI };
        },
      });
    }
    return handles;
  },

  getForceVectors(state): ForceVectorItem[] {
    return [
      {
        id: 'ampere-f',
        label: `F_安 = ${state.ampereForceN.toFixed(2)} N`,
        origin: { x: state.wireX, y: 0 },
        force: { x: state.ampereForceN * 8, y: 0 },
        color: '#fb7185',
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    if (params.mode === 'galvanometer') {
      return [
        {
          id: 'galvo-torque',
          label: '辐向磁场磁力矩与游丝平衡',
          latex: 'M = N B I S = k\\alpha \\Rightarrow \\alpha \\propto I',
          substitutedLatex: `M = ${state.torqueMnm.toFixed(2)}\\,\\text{mN}\\cdot\\text{m},\\quad \\alpha = ${state.galvoAngleDeg.toFixed(1)}^\\circ`,
        },
      ];
    }
    return [
      {
        id: 'ampere-law',
        label: '安培力大小与左手定则',
        latex: 'F_{\\text{安}} = B I L \\sin\\theta',
        substitutedLatex: `F_{\\text{安}} = ${params.bFieldT.toFixed(1)}\\times ${params.currentA.toFixed(1)}\\times ${params.wireLengthM.toFixed(2)}\\times\\sin(${params.angleDeg}^\\circ) = ${state.ampereForceN.toFixed(2)}\\,\\text{N}`,
      },
      {
        id: 'wire-accel',
        label: '导体棒加速度',
        latex: 'a = \\frac{F_{\\text{安}}}{m}',
        substitutedLatex: `a = ${state.accelMps2.toFixed(2)}\\,\\text{m/s}^2,\\quad v = ${state.wireV.toFixed(2)}\\,\\text{m/s}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    return {
      width: 800,
      height: 520,
      viewBox: { minX: -2.6, maxX: 2.6, minY: -1.8, maxY: 1.8 },
      title: '安培力与磁电式电流表原理图',
      primitives: [
        { kind: 'rect', x: -1.6, y: -1.0, width: 3.2, height: 2.0 },
        { kind: 'line', x1: state.wireX, y1: -0.9, x2: state.wireX, y2: 0.9 },
        {
          kind: 'arrow',
          x1: state.wireX,
          y1: 0,
          x2: state.wireX + clamp(state.ampereForceN * 0.5, -1.0, 1.0),
          y2: 0,
          label: `F=${state.ampereForceN.toFixed(2)}N`,
        },
        {
          kind: 'text',
          x: 0,
          y: 1.48,
          text: `B=${params.bFieldT}T | I=${params.currentA}A | θ=${params.angleDeg}° | F=${state.ampereForceN.toFixed(2)}N`,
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
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';

    if (params.mode === 'wire-rail') {
      const panelTL = worldToScreen(-1.95, 1.56, viewport);
      const panelBR = worldToScreen(1.95, -1.32, viewport);
      drawInstrumentPanel(
        ctx,
        panelTL.x,
        panelTL.y,
        panelBR.x - panelTL.x,
        panelBR.y - panelTL.y,
        `安培力与左手定则（B 垂直向里 ⊗ · θ=${params.angleDeg}° · F_安 = ${state.ampereForceN.toFixed(2)} N）`,
        isPaper,
        viewport
      );

      // 匀强磁场实验区域（带微光边界与均匀 ⊗ 阵）
      const bTL = worldToScreen(-1.68, 1.06, viewport);
      const bBR = worldToScreen(1.68, -1.12, viewport);
      ctx.save();
      ctx.fillStyle = isPaper ? 'rgba(56,189,248,0.08)' : 'rgba(14,165,233,0.09)';
      ctx.strokeStyle = isPaper ? 'rgba(2,132,199,0.5)' : 'rgba(56,189,248,0.42)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.roundRect(bTL.x, bTL.y, bBR.x - bTL.x, bBR.y - bTL.y, 8);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      if (activeLayers.has('bfield')) {
        ctx.strokeStyle = isPaper ? 'rgba(2,132,199,0.42)' : 'rgba(56,189,248,0.42)';
        ctx.lineWidth = 1.5;
        for (let gx = -1.35; gx <= 1.36; gx += 0.54) {
          for (let gy = -0.82; gy <= 0.83; gy += 0.54) {
            const pt = worldToScreen(gx, gy, viewport);
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(pt.x - 3.6, pt.y - 3.6);
            ctx.lineTo(pt.x + 3.6, pt.y + 3.6);
            ctx.moveTo(pt.x + 3.6, pt.y - 3.6);
            ctx.lineTo(pt.x - 3.6, pt.y + 3.6);
            ctx.stroke();
          }
        }
        ctx.fillStyle = accentBlue;
        ctx.font = labFont(11, viewport, 700, true);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillText(`B = ${params.bFieldT.toFixed(1)} T (⊗)`, bBR.x - 8, bTL.y + 6);
      }

      // 上下双拉丝铝合金光滑金属导轨
      for (const ry of [0.84, -0.84]) {
        const l = worldToScreen(-1.68, ry, viewport);
        const r = worldToScreen(1.68, ry, viewport);
        drawLabTrack(ctx, l.x, l.y, r.x, 9, isPaper, false);
      }

      // 立体高光紫铜导体棒（带运动发光尾迹与上下接触铜滑块）
      const rodTop = worldToScreen(state.wireX, 0.94, viewport);
      const rodBot = worldToScreen(state.wireX, -0.94, viewport);
      const rodMid = worldToScreen(state.wireX, 0, viewport);
      const rodW = Math.max(10, ppm * 0.11);

      if (Math.abs(state.wireV) > 0.08) {
        const wakeDir = state.wireV >= 0 ? -1 : 1;
        const wakeLen = clamp(Math.abs(state.wireV) * 18, 24, 96);
        const wakeGrad = ctx.createLinearGradient(rodMid.x, 0, rodMid.x + wakeDir * wakeLen, 0);
        wakeGrad.addColorStop(0, 'rgba(251,191,36,0.34)');
        wakeGrad.addColorStop(1, 'rgba(251,191,36,0)');
        ctx.fillStyle = wakeGrad;
        ctx.fillRect(Math.min(rodMid.x, rodMid.x + wakeDir * wakeLen), rodTop.y + 8, wakeLen, rodBot.y - rodTop.y - 16);
      }

      const copperGrad = ctx.createLinearGradient(rodMid.x - rodW * 0.5, 0, rodMid.x + rodW * 0.5, 0);
      copperGrad.addColorStop(0, '#92400e');
      copperGrad.addColorStop(0.32, '#fef08a');
      copperGrad.addColorStop(0.68, '#f59e0b');
      copperGrad.addColorStop(1, '#78350f');
      ctx.fillStyle = copperGrad;
      ctx.strokeStyle = isPaper ? '#78350f' : '#fde68a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(rodMid.x - rodW * 0.5, rodTop.y, rodW, rodBot.y - rodTop.y, rodW * 0.45);
      ctx.fill();
      ctx.stroke();

      // 上下导电滑动铜刷块
      for (const ry of [0.84, -0.84]) {
        const bp = worldToScreen(state.wireX, ry, viewport);
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(bp.x - rodW * 0.72, bp.y - 6, rodW * 1.44, 12, 3);
        ctx.fill();
        ctx.stroke();
      }

      if (activeLayers.has('vectors')) {
        if (Math.abs(params.currentA) > 0.1) {
          const dirY = params.currentA > 0 ? -1 : 1;
          drawCrispVector(
            ctx,
            rodMid.x - 18,
            rodMid.y - dirY * 28,
            rodMid.x - 18,
            rodMid.y + dirY * 42,
            accentAmber,
            `I=${params.currentA.toFixed(1)}A`,
            isPaper,
            viewport,
            dirY > 0 ? 18 : -18
          );
        }
        if (Math.abs(state.ampereForceN) > 0.01) {
          const fEnd = worldToScreen(state.wireX + clamp(state.ampereForceN * 0.45, -1.15, 1.15), 0, viewport);
          drawCrispVector(
            ctx,
            rodMid.x + rodW * 0.5,
            rodMid.y,
            fEnd.x,
            fEnd.y,
            accentRose,
            `F_安=${state.ampereForceN.toFixed(2)}N`,
            isPaper,
            viewport,
            -16
          );
        }
      }

      if (activeLayers.has('hud')) {
        const hud = worldToScreen(0, -1.22, viewport);
        ctx.fillStyle = accentGreen;
        ctx.font = labFont(11.5, viewport, 700, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          `v = ${state.wireV.toFixed(2)} m/s  |  a = ${state.accelMps2.toFixed(2)} m/s²  |  F_安 = BIL sin${params.angleDeg}°`,
          hud.x,
          hud.y
        );
      }
      ctx.restore();
    } else {
      // 模式二：磁电式电流表内部构造（精密烤漆弧形 N/S 极靴 + 辐向磁感线 + 软铁圆柱芯 + 漆包铜线圈 + 线性均匀表盘）
      const panelTL = worldToScreen(-2.05, 1.58, viewport);
      const panelBR = worldToScreen(2.05, -1.48, viewport);
      drawInstrumentPanel(
        ctx,
        panelTL.x,
        panelTL.y,
        panelBR.x - panelTL.x,
        panelBR.y - panelTL.y,
        '磁电式电流表原理（辐向磁场 → 磁力矩恒垂直 → 均匀线性刻度）',
        isPaper,
        viewport
      );

      const c = worldToScreen(0, -0.22, viewport);
      const outerR = Math.max(76, 0.96 * ppm);
      const coreR = Math.max(34, 0.43 * ppm);

      ctx.save();
      // 弧形烤漆永磁铁极靴（左红 N 极 / 右蓝 S 极，厚实体环段）
      const poleThick = Math.max(16, outerR * 0.22);
      ctx.lineCap = 'butt';
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = poleThick;
      ctx.beginPath();
      ctx.arc(c.x, c.y, outerR, Math.PI * 0.68, Math.PI * 1.32);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(254,202,202,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(c.x, c.y, outerR - poleThick * 0.36, Math.PI * 0.7, Math.PI * 1.3);
      ctx.stroke();

      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = poleThick;
      ctx.beginPath();
      ctx.arc(c.x, c.y, outerR, -Math.PI * 0.32, Math.PI * 0.32);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(186,230,253,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(c.x, c.y, outerR - poleThick * 0.36, -Math.PI * 0.3, Math.PI * 0.3);
      ctx.stroke();

      // 辐向磁感线（带中心微箭头，直指圆心对称穿过气隙）
      if (activeLayers.has('bfield')) {
        ctx.strokeStyle = isPaper ? 'rgba(71,85,105,0.5)' : 'rgba(148,163,184,0.48)';
        ctx.lineWidth = 1.5;
        for (let k = -2; k <= 2; k++) {
          const ang = k * 0.26;
          const rStart = outerR - poleThick * 0.52;
          const rEnd = coreR + 3;
          ctx.beginPath();
          ctx.moveTo(c.x - Math.cos(ang) * rStart, c.y - Math.sin(ang) * rStart);
          ctx.lineTo(c.x - Math.cos(ang) * rEnd, c.y - Math.sin(ang) * rEnd);
          ctx.moveTo(c.x + Math.cos(ang) * rEnd, c.y + Math.sin(ang) * rEnd);
          ctx.lineTo(c.x + Math.cos(ang) * rStart, c.y + Math.sin(ang) * rStart);
          ctx.stroke();
        }
      }

      // 拉丝圆柱软铁芯
      const coreGrad = ctx.createRadialGradient(c.x - coreR * 0.3, c.y - coreR * 0.3, 4, c.x, c.y, coreR);
      coreGrad.addColorStop(0, isPaper ? '#f8fafc' : '#64748b');
      coreGrad.addColorStop(0.65, isPaper ? '#cbd5e1' : '#334155');
      coreGrad.addColorStop(1, isPaper ? '#64748b' : '#0f172a');
      ctx.fillStyle = coreGrad;
      ctx.strokeStyle = muted;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(c.x, c.y, coreR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 中心螺旋游丝示意
      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let t = 0; t <= 40; t++) {
        const a = (t / 40) * Math.PI * 4;
        const rr = 4 + (t / 40) * (coreR * 0.45);
        const sx = c.x + Math.cos(a) * rr;
        const sy = c.y + Math.sin(a) * rr;
        if (t === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();

      // 偏转漆包铜线圈（带两端电流进出标点）
      const rad = (state.needleAngleDeg * Math.PI) / 180;
      const coilR = (coreR + outerR - poleThick * 0.5) * 0.5;
      const x1 = c.x - Math.cos(rad) * coilR;
      const y1 = c.y - Math.sin(rad) * coilR;
      const x2 = c.x + Math.cos(rad) * coilR;
      const y2 = c.y + Math.sin(rad) * coilR;
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      for (const [px, py, sym] of [[x1, y1, '⊙'], [x2, y2, '⊗']] as const) {
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(px, py, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fde68a';
        ctx.font = labFont(9.5, viewport, 700, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(sym, px, py + 0.5);
      }

      // 上方精密均匀刻度扇弧
      const scaleR = outerR + 30;
      const sStart = -Math.PI * 0.84;
      const sEnd = -Math.PI * 0.16;
      ctx.strokeStyle = isPaper ? '#334155' : '#cbd5e1';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(c.x, c.y, scaleR, sStart, sEnd);
      ctx.stroke();

      for (let k = -4; k <= 4; k++) {
        const a = -Math.PI * 0.5 + (k / 4) * (Math.PI * 0.34);
        const major = k % 2 === 0;
        ctx.strokeStyle = k === 0 ? accentAmber : ink;
        ctx.lineWidth = major ? 2 : 1.1;
        ctx.beginPath();
        ctx.moveTo(c.x + Math.cos(a) * (scaleR - (major ? 9 : 5)), c.y + Math.sin(a) * (scaleR - (major ? 9 : 5)));
        ctx.lineTo(c.x + Math.cos(a) * (scaleR + 3), c.y + Math.sin(a) * (scaleR + 3));
        ctx.stroke();
      }

      // 灵敏红色指针与中心轴承帽
      const needleAng = -Math.PI / 2 + rad;
      ctx.strokeStyle = accentRose;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x + Math.cos(needleAng) * (scaleR - 4), c.y + Math.sin(needleAng) * (scaleR - 4));
      ctx.stroke();
      ctx.fillStyle = accentAmber;
      ctx.beginPath();
      ctx.arc(c.x, c.y, 5.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = labFont(14, viewport, 700, false);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('N', c.x - outerR, c.y);
      ctx.fillText('S', c.x + outerR, c.y);

      ctx.fillStyle = accentGreen;
      ctx.font = labFont(12, viewport, 700, true);
      ctx.textBaseline = 'top';
      ctx.fillText(
        `磁力矩 M = NBIS = ${state.torqueMnm.toFixed(2)} mN·m   |   偏角 α = ${state.galvoAngleDeg.toFixed(1)}° ∝ I`,
        c.x,
        c.y + outerR + 18
      );
      ctx.restore();
    }
  },
};
export default ampereForcePlugin;
