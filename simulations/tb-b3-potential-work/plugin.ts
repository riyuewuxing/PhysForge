import {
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
} from '../textbookVisualKit.js';
import {
  evalFieldAt,
  evalPathPoint,
  potentialWorkEngine,
  START_A,
  type PotentialWorkParams,
  type PotentialWorkState,
} from './engine.js';
import { potentialWorkPresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function drawSubtleFieldArrow(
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
  if (len < 12) return;
  const ux = dx / len;
  const uy = dy / len;
  const mx = (x1 + x2) * 0.5;
  const my = (y1 + y2) * 0.5;
  const head = 8;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  // 中段与末端双箭头更易辨认电场线方向
  for (const [ax, ay] of [
    [mx, my],
    [x2, y2],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax - ux * head - uy * head * 0.42, ay - uy * head + ux * head * 0.42);
    ctx.lineTo(ax - ux * head + uy * head * 0.42, ay - uy * head - ux * head * 0.42);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export const potentialWorkPlugin: SimulationPluginV2<PotentialWorkParams, PotentialWorkState> = {
  meta: {
    id: 'tb-b3-potential-work',
    title: '电场力做功、电势能与等势面',
    textbookRef: '人教版 必修第三册 第十章 第1–3节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '电场类型',
      defaultValue: 'uniform-field',
      options: [
        { label: '匀强电场（竖直等势面）', value: 'uniform-field' },
        { label: '正点电荷电场（同心圆等势面）', value: 'point-charge' },
      ],
    },
    {
      key: 'fieldStrength',
      kind: 'number',
      label: '场强标度 E / kQ',
      unit: 'V/m',
      min: 100,
      max: 1000,
      step: 50,
      defaultValue: 500,
    },
    {
      key: 'testChargeMicroC',
      kind: 'number',
      label: '检验电荷 q',
      unit: 'μC',
      min: -5,
      max: 5,
      step: 0.5,
      defaultValue: 4,
    },
    {
      key: 'endX',
      kind: 'number',
      label: '终点 B 横坐标 x_B',
      unit: 'm',
      min: -1.8,
      max: 1.8,
      step: 0.1,
      defaultValue: 1.4,
    },
    {
      key: 'endY',
      kind: 'number',
      label: '终点 B 纵坐标 y_B',
      unit: 'm',
      min: -1.2,
      max: 1.2,
      step: 0.1,
      defaultValue: 0.4,
    },
    {
      key: 'pathDetourM',
      kind: 'number',
      label: '路径弯折偏离量',
      unit: 'm',
      min: -1.2,
      max: 1.2,
      step: 0.05,
      defaultValue: 1.0,
    },
  ],

  presets: potentialWorkPresets,

  layers: [
    { id: 'field-lines', label: '电场线方向', defaultVisible: true },
    { id: 'equipotential', label: '等势面标尺', defaultVisible: true },
    { id: 'energy-bars', label: '电势能与做功对照', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'phiCurrent', label: '当前电势 φ', unit: 'V', color: '#a78bfa' },
    { key: 'epCurrentMj', label: '电势能 E_p', unit: 'mJ', color: '#fb923c' },
    { key: 'deltaEkMj', label: '电场力已做功 W', unit: 'mJ', color: '#38bdf8' },
    { key: 'uAB', label: '电势差 U_AB', unit: 'V', color: '#4ade80' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.65, maxX: 2.35, minY: -1.92, maxY: 1.62 }),

  engine: potentialWorkEngine,

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    return [
      {
        id: 'potential-field-charge',
        label: `场强 E=${params.fieldStrength} / q=${params.testChargeMicroC >= 0 ? '+' : ''}${params.testChargeMicroC.toFixed(1)}μC`,
        keys: ['fieldStrength', 'testChargeMicroC'],
        position: { x: -1.85, y: -1.52 },
        requiredLayer: 'field-lines',
      },
    ];
  },

  getControlHandles(_state, params): ControlHandle[] {
    const mid = evalPathPoint(0.5, params);
    const endB = { x: params.endX, y: params.endY };
    return [
      {
        id: 'drag-end-b',
        label: `拖动终点 B (${params.endX.toFixed(1)}, ${params.endY.toFixed(1)})`,
        position: endB,
        hitSegment: { from: mid, to: endB },
        nearestAnchorGroup: 'potential-path',
        showLabelWhenIdle: false,
        handleKind: 'point',
        color: '#4ade80',
        onDrag(worldPos) {
          return {
            endX: clamp(Math.round(worldPos.x * 10) / 10, -1.8, 1.8),
            endY: clamp(Math.round(worldPos.y * 10) / 10, -1.2, 1.2),
          };
        },
      },
      {
        id: 'drag-path-bend',
        label: `拖动路径验证做功与路径无关（偏离 ${params.pathDetourM.toFixed(1)}m）`,
        position: mid,
        hitSegment: { from: START_A, to: mid },
        nearestAnchorGroup: 'potential-path',
        showLabelWhenIdle: false,
        handleKind: 'point',
        color: '#fbbf24',
        onDrag(worldPos) {
          const mx = (START_A.x + params.endX) * 0.5;
          const my = (START_A.y + params.endY) * 0.5;
          const dx = params.endX - START_A.x;
          const dy = params.endY - START_A.y;
          const len = Math.max(0.01, Math.hypot(dx, dy));
          const nx = -dy / len;
          const ny = dx / len;
          const proj = (worldPos.x - mx) * nx + (worldPos.y - my) * ny;
          return { pathDetourM: clamp(Math.round(proj * 2 * 10) / 10, -1.2, 1.2) };
        },
      },
    ];
  },

  getForceVectors(state, params): ForceVectorItem[] {
    const { ex, ey } = evalFieldAt(state.x, state.y, params);
    const fx = params.testChargeMicroC * 1e-3 * ex; // mN
    const fy = params.testChargeMicroC * 1e-3 * ey;
    return [
      {
        id: 'electric-force',
        label: `F_电 = qE`,
        origin: { x: state.x, y: state.y },
        force: { x: fx, y: fy },
        color: '#fb7185',
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    return [
      {
        id: 'work-potential',
        label: '电场力做功与电势差关系',
        latex: 'W_{AB} = qU_{AB} = q(\\varphi_A - \\varphi_B) = E_{pA} - E_{pB}',
        substitutedLatex: `W_{AB} = ${params.testChargeMicroC.toFixed(1)}\\,\\mu\\text{C} \\times (${state.uAB.toFixed(0)}\\,\\text{V}) = ${state.workExactMj.toFixed(2)}\\,\\text{mJ}`,
      },
      {
        id: 'path-independence',
        label: '路径积分对比（验证与路径无关）',
        latex: 'W_{\\text{曲线}} = \\int_A^B q\\vec{E}\\cdot d\\vec{l} \\equiv W_{\\text{直线}}',
        substitutedLatex: `L_{\\text{径}}=${state.pathLengthM.toFixed(2)}\\,\\text{m},\\quad W_{\\text{曲线}}=${state.workPathMj.toFixed(2)}\\,\\text{mJ}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    return {
      width: 800,
      height: 520,
      viewBox: { minX: -2.8, maxX: 2.6, minY: -1.8, maxY: 1.8 },
      title: '电场力做功与等势面示意图',
      primitives: [
        { kind: 'line', x1: START_A.x, y1: START_A.y, x2: params.endX, y2: params.endY, dashed: true },
        { kind: 'circle', cx: START_A.x, cy: START_A.y, r: 0.08, fill: true },
        { kind: 'circle', cx: params.endX, cy: params.endY, r: 0.08, fill: true },
        { kind: 'circle', cx: state.x, cy: state.y, r: 0.1, fill: true },
        {
          kind: 'text',
          x: 0,
          y: 1.45,
          text: `U_AB=${state.uAB.toFixed(0)}V | W_AB=${state.workExactMj.toFixed(2)}mJ | L=${state.pathLengthM.toFixed(2)}m`,
          align: 'middle',
        },
      ],
    };
  },

  renderCanvas(ctx, state, params, viewport, activeLayers) {
    const isPaper = viewport.theme === 'projector';
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const accentViolet = isPaper ? '#6d28d9' : '#c4b5fd';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';

    // 1. 静电势场实验腔体背景与电势色阶场
    const chamberTL = worldToScreen(-2.55, 1.54, viewport);
    const chamberBR = worldToScreen(2.26, -1.26, viewport);
    const chW = chamberBR.x - chamberTL.x;
    const chH = chamberBR.y - chamberTL.y;

    ctx.save();
    ctx.fillStyle = isPaper ? 'rgba(248,250,252,0.92)' : 'rgba(15,23,42,0.72)';
    ctx.strokeStyle = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.34)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(chamberTL.x, chamberTL.y, chW, chH, 10);
    ctx.fill();
    ctx.stroke();

    if (params.mode === 'uniform-field') {
      // 沿电场线方向电势降低的柔和色阶渐变（左高红暖 → 中紫 → 右低蓝冷）
      const potGrad = ctx.createLinearGradient(chamberTL.x + 18, 0, chamberBR.x - 18, 0);
      potGrad.addColorStop(0, isPaper ? 'rgba(251,113,133,0.12)' : 'rgba(251,113,133,0.14)');
      potGrad.addColorStop(0.5, isPaper ? 'rgba(167,139,250,0.06)' : 'rgba(167,139,250,0.08)');
      potGrad.addColorStop(1, isPaper ? 'rgba(56,189,248,0.12)' : 'rgba(56,189,248,0.14)');
      ctx.fillStyle = potGrad;
      ctx.fillRect(chamberTL.x + 16, chamberTL.y + 4, chW - 32, chH - 8);

      // 左右平行金属高压极板（带极性标识与立柱）
      const plateW = 12;
      const lGrad = ctx.createLinearGradient(chamberTL.x + 6, 0, chamberTL.x + 6 + plateW, 0);
      lGrad.addColorStop(0, '#be123c');
      lGrad.addColorStop(0.5, '#fb7185');
      lGrad.addColorStop(1, '#9f1239');
      ctx.fillStyle = lGrad;
      ctx.beginPath();
      ctx.roundRect(chamberTL.x + 6, chamberTL.y + 18, plateW, chH - 36, 3);
      ctx.fill();

      const rGrad = ctx.createLinearGradient(chamberBR.x - 6 - plateW, 0, chamberBR.x - 6, 0);
      rGrad.addColorStop(0, '#0369a1');
      rGrad.addColorStop(0.5, '#38bdf8');
      rGrad.addColorStop(1, '#075985');
      ctx.fillStyle = rGrad;
      ctx.beginPath();
      ctx.roundRect(chamberBR.x - 6 - plateW, chamberTL.y + 18, plateW, chH - 36, 3);
      ctx.fill();

      ctx.font = labFont(11, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      for (const pyFrac of [0.22, 0.5, 0.78]) {
        ctx.fillText('+', chamberTL.x + 6 + plateW * 0.5, chamberTL.y + chH * pyFrac);
        ctx.fillText('−', chamberBR.x - 6 - plateW * 0.5, chamberTL.y + chH * pyFrac);
      }

      if (activeLayers.has('equipotential')) {
        ctx.strokeStyle = isPaper ? 'rgba(109,40,217,0.42)' : 'rgba(196,181,253,0.42)';
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 1.6;
        ctx.font = labFont(11, viewport, 700, true);
        ctx.fillStyle = accentViolet;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        for (let wx = -1.6; wx <= 1.61; wx += 0.8) {
          const top = worldToScreen(wx, 1.46, viewport);
          const bot = worldToScreen(wx, -1.2, viewport);
          ctx.beginPath();
          ctx.moveTo(top.x, top.y + 16);
          ctx.lineTo(bot.x, bot.y);
          ctx.stroke();
          const phi = -params.fieldStrength * wx;
          ctx.fillText(`${phi >= 0 ? '+' : ''}${phi.toFixed(0)}V`, top.x, top.y + 2);
        }
        ctx.setLineDash([]);
      }

      if (activeLayers.has('field-lines')) {
        const fCol = isPaper ? 'rgba(2,132,199,0.42)' : 'rgba(56,189,248,0.36)';
        for (const wy of [-0.92, -0.32, 0.32, 0.92]) {
          const pL = worldToScreen(-2.22, wy, viewport);
          const pR = worldToScreen(1.94, wy, viewport);
          drawSubtleFieldArrow(ctx, pL.x, pL.y, pR.x, pR.y, fCol);
        }
        ctx.fillStyle = accentBlue;
        ctx.font = labFont(11, viewport, 700, false);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`匀强电场 E = ${params.fieldStrength.toFixed(0)} V/m →`, chamberBR.x - 24, chamberBR.y - 8);
      }
    } else {
      const src = worldToScreen(-2.22, 0, viewport);
      // 点电荷径向辐射光晕
      const aura = ctx.createRadialGradient(src.x, src.y, 10, src.x, src.y, chW * 0.65);
      aura.addColorStop(0, isPaper ? 'rgba(251,113,133,0.18)' : 'rgba(251,113,133,0.2)');
      aura.addColorStop(0.5, isPaper ? 'rgba(167,139,250,0.06)' : 'rgba(167,139,250,0.06)');
      aura.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = aura;
      ctx.fillRect(chamberTL.x + 2, chamberTL.y + 2, chW - 4, chH - 4);

      if (activeLayers.has('field-lines')) {
        const fCol = isPaper ? 'rgba(2,132,199,0.38)' : 'rgba(56,189,248,0.32)';
        for (const deg of [-34, -17, 0, 17, 34]) {
          const rad = (deg * Math.PI) / 180;
          const pStart = worldToScreen(-2.22 + 0.35 * Math.cos(rad), 0.35 * Math.sin(rad), viewport);
          const pEnd = worldToScreen(
            clamp(-2.22 + 3.8 * Math.cos(rad), -2.4, 2.08),
            clamp(3.8 * Math.sin(rad), -1.12, 1.38),
            viewport
          );
          drawSubtleFieldArrow(ctx, pStart.x, pStart.y, pEnd.x, pEnd.y, fCol);
        }
      }

      if (activeLayers.has('equipotential')) {
        ctx.strokeStyle = isPaper ? 'rgba(109,40,217,0.42)' : 'rgba(196,181,253,0.44)';
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 1.6;
        ctx.font = labFont(10.5, viewport, 700, true);
        ctx.fillStyle = accentViolet;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        for (const r of [0.85, 1.5, 2.3, 3.3]) {
          const edge = worldToScreen(-2.22 + r, 0, viewport);
          const rPx = Math.abs(edge.x - src.x);
          const halfArc = clamp(Math.asin(Math.min(0.95, (chH * 0.44) / Math.max(1, rPx))), 0.25, 0.85);
          ctx.beginPath();
          ctx.arc(src.x, src.y, rPx, -halfArc, halfArc);
          ctx.stroke();
          const phi = params.fieldStrength / r;
          const lbl = worldToScreen(-2.22 + r * Math.cos(halfArc * 0.82), r * Math.sin(halfArc * 0.82), viewport);
          ctx.fillText(`${phi.toFixed(0)}V`, lbl.x, lbl.y - 3);
        }
        ctx.setLineDash([]);
      }

      // 3D 金属球形孤立源电荷 +Q
      const qGrad = ctx.createRadialGradient(src.x - 5, src.y - 5, 2, src.x, src.y, 18);
      qGrad.addColorStop(0, '#fecdd3');
      qGrad.addColorStop(0.45, '#fb7185');
      qGrad.addColorStop(1, '#9f1239');
      ctx.fillStyle = qGrad;
      ctx.strokeStyle = isPaper ? '#881337' : '#ffe4e6';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(src.x, src.y, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = labFont(12.5, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+Q', src.x, src.y);
    }

    // 2. 直线对照虚线 vs 发光弯曲实际路径
    const pA = worldToScreen(START_A.x, START_A.y, viewport);
    const pB = worldToScreen(params.endX, params.endY, viewport);

    ctx.strokeStyle = muted;
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y);
    ctx.lineTo(pB.x, pB.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // 曲线路径发光底轨 + 主轨 + 已走高亮段
    ctx.strokeStyle = isPaper ? 'rgba(217,119,6,0.28)' : 'rgba(251,191,36,0.22)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) {
      const pt = evalPathPoint(i / 60, params);
      const sp = worldToScreen(pt.x, pt.y, viewport);
      if (i === 0) ctx.moveTo(sp.x, sp.y);
      else ctx.lineTo(sp.x, sp.y);
    }
    ctx.stroke();

    ctx.strokeStyle = accentAmber;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) {
      const pt = evalPathPoint(i / 60, params);
      const sp = worldToScreen(pt.x, pt.y, viewport);
      if (i === 0) ctx.moveTo(sp.x, sp.y);
      else ctx.lineTo(sp.x, sp.y);
    }
    ctx.stroke();

    // A、B 金属测针标点与电势标牌
    for (const [sp, tag, phi] of [
      [pA, 'A', state.phiA],
      [pB, 'B', state.phiB],
    ] as const) {
      ctx.fillStyle = isPaper ? '#ffffff' : '#0f172a';
      ctx.strokeStyle = accentGreen;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = accentGreen;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 3.2, 0, Math.PI * 2);
      ctx.fill();

      const pillText = `${tag} (${phi.toFixed(0)} V)`;
      ctx.font = labFont(11.5, viewport, 700, true);
      const tw = ctx.measureText(pillText).width + 12;
      const py = sp.y + 14;
      ctx.fillStyle = isPaper ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.86)';
      ctx.strokeStyle = accentGreen;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(sp.x - tw * 0.5, py, tw, 20, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pillText, sp.x, py + 10);
    }

    // 3. 3D 光泽检验电荷 +q / -q 与高清电场力矢量 F_电
    const pQ = worldToScreen(state.x, state.y, viewport);
    const isPosQ = params.testChargeMicroC >= 0;
    const qGrad = ctx.createRadialGradient(pQ.x - 4, pQ.y - 4, 2, pQ.x, pQ.y, 13);
    if (isPosQ) {
      qGrad.addColorStop(0, '#fecdd3');
      qGrad.addColorStop(0.5, '#fb7185');
      qGrad.addColorStop(1, '#be123c');
    } else {
      qGrad.addColorStop(0, '#bae6fd');
      qGrad.addColorStop(0.5, '#38bdf8');
      qGrad.addColorStop(1, '#0369a1');
    }
    ctx.fillStyle = qGrad;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(pQ.x, pQ.y, 12.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = labFont(12, viewport, 700, true);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isPosQ ? '+q' : '−q', pQ.x, pQ.y);

    const { ex, ey } = evalFieldAt(state.x, state.y, params);
    const fScale = 0.032 * params.testChargeMicroC;
    const fEnd = worldToScreen(
      state.x + clamp(ex * fScale * 0.015, -0.88, 0.88),
      state.y + clamp(ey * fScale * 0.015, -0.88, 0.88),
      viewport
    );
    drawCrispVector(ctx, pQ.x, pQ.y, fEnd.x, fEnd.y, accentRose, 'F_电=qE', isPaper, viewport, -15);
    ctx.restore();

    // 4. 底部精密双联仪器条（左：电势能/动能增量实时柱状图；右：路径无关验证对账表）
    if (activeLayers.has('energy-bars')) {
      const cTL = worldToScreen(-2.55, -1.33, viewport);
      const cBR = worldToScreen(2.26, -1.89, viewport);
      const bw = cBR.x - cTL.x;
      const bh = cBR.y - cTL.y;

      drawInstrumentPanel(
        ctx,
        cTL.x,
        cTL.y,
        bw,
        bh,
        `静电场保守性校验 · U_AB = ${state.uAB.toFixed(0)} V（做功与路径无关）`,
        isPaper,
        viewport
      );

      ctx.save();
      const midX = cTL.x + bw * 0.44;
      const contentTop = cTL.y + Math.round(28 * (viewport.height / 660 > 1 ? Math.min(1.85, Math.min(viewport.width / 1200, viewport.height / 660)) : 0.96));
      const contentH = Math.max(24, cBR.y - contentTop - 6);

      // 左侧实时能量双水平条（E_p vs ΔE_k）
      const eRef = Math.max(0.5, Math.abs(state.epAMj), Math.abs(state.epCurrentMj), Math.abs(state.workExactMj));
      const barMaxW = Math.max(40, midX - cTL.x - 115);
      const rows = [
        { label: `E_p ${state.epCurrentMj.toFixed(2)} mJ`, val: state.epCurrentMj, col: '#fb923c' },
        { label: `ΔE_k ${state.deltaEkMj.toFixed(2)} mJ`, val: state.deltaEkMj, col: accentBlue },
      ];
      rows.forEach((row, idx) => {
        const ry = contentTop + 4 + idx * (contentH * 0.48);
        const frac = clamp(Math.abs(row.val) / eRef, 0, 1);
        ctx.fillStyle = isPaper ? '#e2e8f0' : 'rgba(51,65,85,0.75)';
        ctx.beginPath();
        ctx.roundRect(cTL.x + 12, ry, barMaxW, 10, 4);
        ctx.fill();
        ctx.fillStyle = row.col;
        ctx.beginPath();
        ctx.roundRect(cTL.x + 12, ry, Math.max(5, barMaxW * frac), 10, 4);
        ctx.fill();

        ctx.fillStyle = ink;
        ctx.font = labFont(10.5, viewport, 600, true);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(row.label, cTL.x + 18 + barMaxW, ry + 5);
      });

      // 中间分隔线
      ctx.strokeStyle = isPaper ? '#cbd5e1' : 'rgba(148,163,184,0.28)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(midX, contentTop + 2);
      ctx.lineTo(midX, cBR.y - 6);
      ctx.stroke();

      // 右侧弧长与路径积分对比
      const rx = midX + 12;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = labFont(11, viewport, 700, true);
      ctx.fillStyle = accentAmber;
      ctx.fillText(`绕行弧长 L = ${state.pathLengthM.toFixed(2)} m`, rx, contentTop + contentH * 0.28);
      ctx.fillStyle = accentGreen;
      ctx.fillText(
        `曲线积分 W = ${state.workPathMj.toFixed(2)} mJ  ≡  解析 qU_AB = ${state.workExactMj.toFixed(2)} mJ`,
        rx,
        contentTop + contentH * 0.74
      );
      ctx.restore();
    }
  },
};
export default potentialWorkPlugin;
