import {
  getPixelsPerMeter,
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type DirectScalarGroup,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  drawCrispVector,
  labFont,
} from '../textbookVisualKit.js';
import {
  particleMagneticBoundaryEngine,
  type ParticleMagneticBoundaryParams,
  type ParticleMagneticBoundaryState,
} from './engine.js';
import { particleMagneticBoundaryPresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const particleMagneticBoundaryPlugin: SimulationPluginV2<
  ParticleMagneticBoundaryParams,
  ParticleMagneticBoundaryState
> = {
  meta: {
    id: 'gk-em-particle-magnetic-boundary',
    title: '带电粒子有界磁场动态圆（缩放圆/旋转圆/磁聚焦）',
    textbookRef: '人教版 选择性必修二 第一章 高考压轴专题',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '压轴专题',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '动态圆专题模型',
      defaultValue: 'scaling-circle',
      options: [
        { label: '缩放圆（定方向变速率 · 条形边界相切临界）', value: 'scaling-circle' },
        { label: '旋转圆（定速率变方向 · 动态圆包络 2R）', value: 'rotating-circle' },
        { label: '磁聚焦/磁发散（圆形磁场 R = R_B 临界）', value: 'magnetic-focusing' },
      ],
    },
    {
      key: 'speed1e6',
      kind: 'number',
      label: '入射速率 v',
      unit: '×10⁶ m/s',
      min: 0.3,
      max: 2.5,
      step: 0.05,
      defaultValue: 1.0,
    },
    {
      key: 'bFieldT',
      kind: 'number',
      label: '磁感应强度 B',
      unit: 'T',
      min: 0.4,
      max: 2.0,
      step: 0.1,
      defaultValue: 1.0,
    },
    {
      key: 'qOverM1e6',
      kind: 'number',
      label: '粒子比荷 q/m',
      unit: '×10⁶ C/kg',
      min: 0.5,
      max: 2.0,
      step: 0.1,
      defaultValue: 1.0,
    },
    {
      key: 'entryAngleDeg',
      kind: 'number',
      label: '入射偏角 θ',
      unit: '°',
      min: -50,
      max: 60,
      step: 5,
      defaultValue: 30,
    },
    {
      key: 'boundarySizeM',
      kind: 'number',
      label: '条形宽度 d / 圆场半径 R_B',
      unit: 'm',
      min: 0.6,
      max: 2.2,
      step: 0.1,
      defaultValue: 1.5,
    },
  ],

  presets: particleMagneticBoundaryPresets,

  layers: [
    { id: 'field-region', label: '有界磁场区域 (⊗)', defaultVisible: true },
    { id: 'family-arcs', label: '动态圆族对比包络', defaultVisible: true },
    { id: 'geometry', label: '圆心轨迹与临界几何标注', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'orbitRadiusM', label: '轨道半径 R', unit: 'm', color: '#38bdf8' },
    { key: 'deflectionDeg', label: '偏转圆心角 α', unit: '°', color: '#fbbf24' },
    { key: 'flightTimeUs', label: '磁场内时间 t', unit: 'μs', color: '#4ade80' },
    { key: 'hitSpanM', label: '边界弦长/跨度', unit: 'm', color: '#fb7185' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.35, maxX: 2.35, minY: -1.85, maxY: 1.82 }),

  engine: particleMagneticBoundaryEngine,

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    return [
      {
        id: 'magnetic-boundary-field',
        label: `磁场 B=${params.bFieldT.toFixed(1)}T / q/m=${params.qOverM1e6.toFixed(1)}`,
        keys: ['bFieldT', 'qOverM1e6'],
        position: { x: -1.85, y: 1.52 },
        requiredLayer: 'field-region',
      },
    ];
  },

  getControlHandles(_state, params): ControlHandle[] {
    const theta = (params.entryAngleDeg * Math.PI) / 180;
    const ox = params.mode === 'scaling-circle' ? -1.2 : 0;
    const oy = params.mode === 'scaling-circle' ? 0 : params.mode === 'rotating-circle' ? -0.9 : -params.boundarySizeM;
    const vLen = clamp(params.speed1e6 * 0.55, 0.3, 1.35);
    const vTip = { x: ox + Math.cos(theta) * vLen, y: oy + Math.sin(theta) * vLen };
    const bx = params.mode === 'scaling-circle' ? -1.2 + params.boundarySizeM : params.boundarySizeM;
    const bSpanY = params.mode === 'scaling-circle' ? 1.18 : 0.72;
    return [
      {
        id: 'drag-velocity-vec',
        label: `拖入射速度矢量调 v=${params.speed1e6.toFixed(2)}×10⁶, θ=${params.entryAngleDeg}°`,
        position: vTip,
        origin: { x: ox, y: oy },
        hitSegment: { from: { x: ox, y: oy }, to: vTip },
        showLabelWhenIdle: false,
        requiredLayer: 'field-region',
        handleKind: 'vector',
        color: '#fbbf24',
        onDrag(worldPos) {
          const dx = worldPos.x - ox;
          const dy = worldPos.y - oy;
          const nextV = clamp(Math.round((Math.hypot(dx, dy) / 0.55) * 20) / 20, 0.3, 2.5);
          const nextDeg = clamp(Math.round(((Math.atan2(dy, dx) * 180) / Math.PI) / 5) * 5, -50, 60);
          return { speed1e6: nextV, entryAngleDeg: nextDeg };
        },
      },
      {
        id: 'drag-boundary-d',
        label:
          params.mode === 'magnetic-focusing'
            ? `左右拖边界调圆场 R_B = ${params.boundarySizeM.toFixed(1)} m`
            : `左右拖右界竖线调宽 d = ${params.boundarySizeM.toFixed(1)} m`,
        position: { x: bx, y: 0 },
        hitSegment: { from: { x: bx, y: -bSpanY }, to: { x: bx, y: bSpanY } },
        showLabelWhenIdle: false,
        requiredLayer: 'field-region',
        handleKind: 'point',
        color: '#38bdf8',
        onDrag(worldPos) {
          const raw = params.mode === 'scaling-circle' ? worldPos.x + 1.2 : Math.abs(worldPos.x);
          return { boundarySizeM: clamp(Math.round(raw * 10) / 10, 0.6, 2.2) };
        },
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    const thetaRad = (params.entryAngleDeg * Math.PI) / 180;
    const critR = params.boundarySizeM / (1 + Math.sin(thetaRad));
    return [
      {
        id: 'lorentz-radius',
        label: '洛伦兹力轨道半径与周期',
        latex: 'R = \\frac{mv}{qB},\\quad t = \\frac{\\alpha}{2\\pi}T',
        substitutedLatex: `R = ${state.orbitRadiusM.toFixed(2)}\\,\\text{m},\\quad \\alpha = ${state.deflectionDeg.toFixed(1)}^\\circ,\\quad t = ${state.flightTimeUs.toFixed(2)}\\,\\mu\\text{s}`,
      },
      {
        id: 'critical-condition',
        label: params.mode === 'magnetic-focusing' ? '磁聚焦完美条件' : '条形边界相切临界条件',
        latex: params.mode === 'magnetic-focusing' ? 'R = R_B \\Rightarrow \\text{平行射出/汇聚一点}' : 'R_{\\text{临}}(1 + \\sin\\theta) = d',
        substitutedLatex:
          params.mode === 'magnetic-focusing'
            ? `R = ${state.orbitRadiusM.toFixed(2)}\\,\\text{m}\\ vs\\ R_B = ${params.boundarySizeM.toFixed(2)}\\,\\text{m}`
            : `R_{\\text{临}} = ${critR.toFixed(2)}\\,\\text{m}\\ (${state.crossedRight ? '\\text{穿出右界}' : '\\text{从左界返回}'})`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    return {
      width: 820,
      height: 520,
      viewBox: { minX: -2.5, maxX: 2.5, minY: -1.8, maxY: 1.8 },
      title: `带电粒子有界磁场动态圆 (${params.mode})`,
      primitives: [
        { kind: 'rect', x: -1.2, y: -1.3, width: params.boundarySizeM, height: 2.6 },
        { kind: 'circle', cx: state.x, cy: state.y, r: 0.08, fill: true },
        {
          kind: 'text',
          x: 0,
          y: 1.52,
          text: `R=${state.orbitRadiusM.toFixed(2)}m | α=${state.deflectionDeg.toFixed(1)}° | t=${state.flightTimeUs.toFixed(2)}μs`,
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
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentRose = isPaper ? '#be123c' : '#fb7185';

    const R = state.orbitRadiusM;
    const d = params.boundarySizeM;
    const thetaRad = (params.entryAngleDeg * Math.PI) / 180;
    const ox = params.mode === 'scaling-circle' ? -1.2 : 0;
    const oy = params.mode === 'scaling-circle' ? 0 : params.mode === 'rotating-circle' ? -0.9 : -d;

    // 1. 精密有界匀强磁场腔体与金属 ⊗ 矩阵
    if (activeLayers.has('field-region')) {
      ctx.save();
      const fillCol = isPaper ? 'rgba(2,132,199,0.09)' : 'rgba(14,165,233,0.12)';
      ctx.fillStyle = fillCol;
      ctx.strokeStyle = accentBlue;
      ctx.lineWidth = 2.4;

      if (params.mode === 'magnetic-focusing') {
        const c = worldToScreen(0, 0, viewport);
        const rPx = d * ppm;
        const grad = ctx.createRadialGradient(c.x, c.y, rPx * 0.1, c.x, c.y, rPx);
        grad.addColorStop(0, isPaper ? 'rgba(56,189,248,0.14)' : 'rgba(56,189,248,0.16)');
        grad.addColorStop(1, isPaper ? 'rgba(2,132,199,0.06)' : 'rgba(14,165,233,0.08)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(c.x, c.y, rPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 圆场中心 O_B 与半径标尺
        ctx.fillStyle = accentBlue;
        ctx.beginPath();
        ctx.arc(c.x, c.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = labFont(10.5, viewport, 700, true);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`圆场中心 (R_B=${d.toFixed(1)}m)`, c.x + 8, c.y - 4);
      } else {
        const xL = params.mode === 'scaling-circle' ? -1.2 : -2.1;
        const xR = params.mode === 'scaling-circle' ? -1.2 + d : 2.1;
        const yTop = params.mode === 'scaling-circle' ? 1.38 : -0.9 + d;
        const yBot = params.mode === 'scaling-circle' ? -1.42 : -0.9;
        const tl = worldToScreen(xL, yTop, viewport);
        const br = worldToScreen(xR, yBot, viewport);
        ctx.beginPath();
        ctx.roundRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y, 4);
        ctx.fill();
        ctx.stroke();

        // 宽度 d 游标标尺
        ctx.fillStyle = accentBlue;
        ctx.font = labFont(10.5, viewport, 700, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(
          params.mode === 'scaling-circle' ? `条形有界磁场 (宽度 d=${d.toFixed(1)}m, B=${params.bFieldT.toFixed(1)}T ⊗)` : `水平有界磁场 (高 d=${d.toFixed(1)}m, B=${params.bFieldT.toFixed(1)}T ⊗)`,
          (tl.x + br.x) * 0.5,
          tl.y + 6
        );
      }

      // 清晰均匀 ⊗ 磁场符号矩阵
      ctx.fillStyle = isPaper ? 'rgba(2,132,199,0.42)' : 'rgba(56,189,248,0.38)';
      ctx.font = labFont(12, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let gx = -1.65; gx <= 1.85; gx += 0.52) {
        for (let gy = -1.15; gy <= 1.18; gy += 0.52) {
          const inside =
            params.mode === 'magnetic-focusing'
              ? Math.hypot(gx, gy) < d - 0.12
              : params.mode === 'scaling-circle'
                ? gx > -1.12 && gx < -1.2 + d - 0.08 && gy > -1.35 && gy < 1.2
                : gy > -0.82 && gy < -0.9 + d - 0.12;
          if (!inside) continue;
          const sp = worldToScreen(gx, gy, viewport);
          ctx.fillText('⊗', sp.x, sp.y);
        }
      }
      ctx.restore();
    }

    // 2. 动态圆族对比包络（严格裁剪于视窗安全区内避免向下溢出）
    if (activeLayers.has('family-arcs')) {
      ctx.save();
      const clipTL = worldToScreen(-2.3, 1.48, viewport);
      const clipBR = worldToScreen(2.3, -1.62, viewport);
      ctx.beginPath();
      ctx.rect(clipTL.x, clipTL.y, clipBR.x - clipTL.x, clipBR.y - clipTL.y);
      ctx.clip();

      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.5;
      if (params.mode === 'scaling-circle') {
        ctx.strokeStyle = isPaper ? 'rgba(100,116,139,0.48)' : 'rgba(148,163,184,0.34)';
        for (const mult of [0.55, 0.85, 1.35] as const) {
          const rr = R * mult;
          const sc = worldToScreen(-1.2 + rr * Math.sin(thetaRad), -rr * Math.cos(thetaRad), viewport);
          ctx.beginPath();
          ctx.arc(sc.x, sc.y, rr * ppm, 0, Math.PI * 2);
          ctx.stroke();
        }
        // 圆心共线射线（缩放圆本质：所有圆心落在垂直初速度的直线上）
        const oPt = worldToScreen(ox, oy, viewport);
        const rayEnd = worldToScreen(ox + 2.2 * Math.sin(thetaRad), oy - 2.2 * Math.cos(thetaRad), viewport);
        ctx.strokeStyle = isPaper ? 'rgba(21,128,61,0.42)' : 'rgba(74,222,128,0.38)';
        ctx.beginPath();
        ctx.moveTo(oPt.x, oPt.y);
        ctx.lineTo(rayEnd.x, rayEnd.y);
        ctx.stroke();
      } else if (params.mode === 'rotating-circle') {
        // 旋转圆半径 2R 玫瑰红临界包络外半圆
        const src = worldToScreen(0, -0.9, viewport);
        ctx.strokeStyle = isPaper ? 'rgba(190,18,60,0.55)' : 'rgba(251,113,133,0.58)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(src.x, src.y, 2 * R * ppm, Math.PI, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = accentRose;
        ctx.font = labFont(10, viewport, 700, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText('旋转圆外包络 (最大弦长=2R)', src.x, Math.max(clipTL.y + 18, src.y - 2 * R * ppm - 4));

        // 旋转圆圆心共圆（半径 R）
        ctx.strokeStyle = isPaper ? 'rgba(21,128,61,0.45)' : 'rgba(74,222,128,0.38)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(src.x, src.y, R * ppm, Math.PI, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = isPaper ? 'rgba(100,116,139,0.42)' : 'rgba(148,163,184,0.28)';
        for (const deg of [-35, 0, 35] as const) {
          const rad = (deg * Math.PI) / 180;
          const sc = worldToScreen(-R * Math.sin(rad), -0.9 + R * Math.cos(rad), viewport);
          ctx.beginPath();
          ctx.arc(sc.x, sc.y, R * ppm, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else {
        ctx.strokeStyle = isPaper ? 'rgba(100,116,139,0.42)' : 'rgba(148,163,184,0.28)';
        for (const deg of [-25, 0, 30] as const) {
          const rad = (deg * Math.PI) / 180;
          const sc = worldToScreen(R * Math.cos(rad), -d - R * Math.sin(rad), viewport);
          ctx.beginPath();
          ctx.arc(sc.x, sc.y, R * ppm, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 3. 粒子入射狭缝炮口 + 发光主轨道圆弧 + 几何圆心/半径/偏转角扇面
    const cx = state.centerX;
    const cy = state.centerY;
    const startPhi = state.startPhi;
    const sweepRad = (state.deflectionDeg * Math.PI) / 180;
    const oPt = worldToScreen(ox, oy, viewport);
    const cPt = worldToScreen(cx, cy, viewport);

    ctx.save();
    // 粒子入射口准直器标记
    ctx.fillStyle = isPaper ? '#334155' : '#94a3b8';
    ctx.beginPath();
    ctx.arc(oPt.x, oPt.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accentAmber;
    ctx.beginPath();
    ctx.arc(oPt.x, oPt.y, 3, 0, Math.PI * 2);
    ctx.fill();

    // 偏转圆心角 α 柔光扇面与圆心半径线
    if (activeLayers.has('geometry')) {
      const pPt = worldToScreen(state.x, state.y, viewport);
      const rSec = Math.min(34, R * ppm * 0.45);
      ctx.fillStyle = isPaper ? 'rgba(21,128,61,0.12)' : 'rgba(74,222,128,0.16)';
      ctx.beginPath();
      ctx.moveTo(cPt.x, cPt.y);
      for (let i = 0; i <= 20; i++) {
        const phi = startPhi + state.sweepSign * ((sweepRad * i) / 20);
        const sp = worldToScreen(cx + (rSec / Math.max(1, ppm)) * Math.cos(phi), cy + (rSec / Math.max(1, ppm)) * Math.sin(phi), viewport);
        ctx.lineTo(sp.x, sp.y);
      }
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = accentGreen;
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cPt.x, cPt.y);
      ctx.lineTo(oPt.x, oPt.y);
      ctx.moveTo(cPt.x, cPt.y);
      ctx.lineTo(pPt.x, pPt.y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = accentGreen;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cPt.x, cPt.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = accentGreen;
      ctx.font = labFont(11, viewport, 700, true);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`圆心 O (R=${R.toFixed(2)}m, α=${state.deflectionDeg.toFixed(0)}°)`, cPt.x + 9, cPt.y - 4);
    }

    // 主轨道发光底轨 + 锐利主轨
    ctx.strokeStyle = isPaper ? 'rgba(245,158,11,0.28)' : 'rgba(251,191,36,0.28)';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 64; i++) {
      const phi = startPhi + state.sweepSign * ((sweepRad * i) / 64);
      const sp = worldToScreen(cx + R * Math.cos(phi), cy + R * Math.sin(phi), viewport);
      if (i === 0) ctx.moveTo(sp.x, sp.y);
      else ctx.lineTo(sp.x, sp.y);
    }
    ctx.stroke();

    ctx.strokeStyle = accentAmber;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    for (let i = 0; i <= 64; i++) {
      const phi = startPhi + state.sweepSign * ((sweepRad * i) / 64);
      const sp = worldToScreen(cx + R * Math.cos(phi), cy + R * Math.sin(phi), viewport);
      if (i === 0) ctx.moveTo(sp.x, sp.y);
      else ctx.lineTo(sp.x, sp.y);
    }
    ctx.stroke();

    // 实时带电粒子 (+q 3D 发光球) + 指向圆心的洛伦兹力矢量
    const curPt = worldToScreen(state.x, state.y, viewport);
    const dxC = cx - state.x;
    const dyC = cy - state.y;
    const distC = Math.max(0.05, Math.hypot(dxC, dyC));
    const fEnd = worldToScreen(state.x + (dxC / distC) * 0.42, state.y + (dyC / distC) * 0.42, viewport);
    drawCrispVector(ctx, curPt.x, curPt.y, fEnd.x, fEnd.y, accentRose, 'F_洛', isPaper, viewport, -12);

    const pGrad = ctx.createRadialGradient(curPt.x - 3, curPt.y - 3, 1.5, curPt.x, curPt.y, 10);
    pGrad.addColorStop(0, '#fecdd3');
    pGrad.addColorStop(0.5, '#fb7185');
    pGrad.addColorStop(1, '#9f1239');
    ctx.fillStyle = pGrad;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(curPt.x, curPt.y, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = labFont(11, viewport, 700, true);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('+', curPt.x, curPt.y);

    // 4. 顶部精密玻璃仪器诊断胶囊条
    const critR = d / (1 + Math.sin(thetaRad));
    const statusStr =
      params.mode === 'magnetic-focusing'
        ? Math.abs(R - d) < 0.06
          ? '★ 完美磁聚焦 (R ≈ R_B 平行射出)'
          : `R=${R.toFixed(2)}m vs R_B=${d.toFixed(2)}m`
        : state.crossedRight
          ? `穿出右界 (R > R_临=${critR.toFixed(2)}m)`
          : `折返原界 (R ≤ R_临=${critR.toFixed(2)}m)`;
    const hudText = `R=${R.toFixed(2)}m · α=${state.deflectionDeg.toFixed(1)}° · t=${state.flightTimeUs.toFixed(2)}μs · ${statusStr}`;
    const hud = worldToScreen(0, 1.68, viewport);
    ctx.font = labFont(11, viewport, 700, true);
    const hw = ctx.measureText(hudText).width + 24;
    ctx.fillStyle = isPaper ? 'rgba(248,250,252,0.95)' : 'rgba(15,23,42,0.88)';
    ctx.strokeStyle = state.crossedRight ? accentAmber : accentGreen;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(hud.x - hw * 0.5, hud.y - 13, hw, 26, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hudText, hud.x, hud.y);

    const tipPt = worldToScreen(0, -1.72, viewport);
    ctx.fillStyle = muted;
    ctx.font = labFont(10, viewport, 600, false);
    ctx.fillText('拖动黄色速度矢量调 v 与 θ · 拖动蓝色边界点调 d / R_B', tipPt.x, tipPt.y);
    ctx.restore();
  },
};
export default particleMagneticBoundaryPlugin;
