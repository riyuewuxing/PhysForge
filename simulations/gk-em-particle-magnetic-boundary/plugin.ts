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

  getControlHandles(_state, params): ControlHandle[] {
    const theta = (params.entryAngleDeg * Math.PI) / 180;
    const ox = params.mode === 'scaling-circle' ? -1.2 : 0;
    const oy = params.mode === 'scaling-circle' ? 0 : params.mode === 'rotating-circle' ? -0.9 : -params.boundarySizeM;
    const vLen = clamp(params.speed1e6 * 0.55, 0.3, 1.35);
    return [
      {
        id: 'drag-velocity-vec',
        label: `v=${params.speed1e6.toFixed(2)}×10⁶, θ=${params.entryAngleDeg}°`,
        position: { x: ox + Math.cos(theta) * vLen, y: oy + Math.sin(theta) * vLen },
        origin: { x: ox, y: oy },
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
        label: params.mode === 'magnetic-focusing' ? `圆场 R_B=${params.boundarySizeM.toFixed(1)}m` : `宽 d=${params.boundarySizeM.toFixed(1)}m`,
        position: {
          x: params.mode === 'scaling-circle' ? -1.2 + params.boundarySizeM : params.boundarySizeM,
          y: 0,
        },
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

    const R = state.orbitRadiusM;
    const d = params.boundarySizeM;
    const thetaRad = (params.entryAngleDeg * Math.PI) / 180;

    // 1. 有界磁场区域绘制
    if (activeLayers.has('field-region')) {
      ctx.save();
      ctx.fillStyle = isPaper ? 'rgba(2,132,199,0.08)' : 'rgba(56,189,248,0.09)';
      ctx.strokeStyle = isPaper ? '#0284c7' : '#38bdf8';
      ctx.lineWidth = 2;

      if (params.mode === 'magnetic-focusing') {
        const c = worldToScreen(0, 0, viewport);
        const rPx = d * ppm;
        ctx.beginPath();
        ctx.arc(c.x, c.y, rPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        const xL = params.mode === 'scaling-circle' ? -1.2 : -2.1;
        const xR = params.mode === 'scaling-circle' ? -1.2 + d : 2.1;
        const yTop = params.mode === 'scaling-circle' ? 1.45 : -0.9 + d;
        const yBot = params.mode === 'scaling-circle' ? -1.45 : -0.9;
        const tl = worldToScreen(xL, yTop, viewport);
        const br = worldToScreen(xR, yBot, viewport);
        ctx.fillRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
        ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
      }

      // 磁场 ⊗ 网格符号
      ctx.fillStyle = isPaper ? 'rgba(2,132,199,0.35)' : 'rgba(56,189,248,0.35)';
      ctx.font = '600 12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let gx = -1.6; gx <= 1.8; gx += 0.55) {
        for (let gy = -1.1; gy <= 1.2; gy += 0.55) {
          const inside =
            params.mode === 'magnetic-focusing'
              ? Math.hypot(gx, gy) < d - 0.1
              : params.mode === 'scaling-circle'
                ? gx > -1.15 && gx < -1.2 + d - 0.05
                : gy > -0.82 && gy < -0.9 + d - 0.05;
          if (!inside) continue;
          const sp = worldToScreen(gx, gy, viewport);
          ctx.fillText('⊗', sp.x, sp.y);
        }
      }
      ctx.restore();
    }

    // 2. 动态圆族（对比包络，裁剪在场区及略外扩范围内避免辅助圆向下外溢遮挡）
    if (activeLayers.has('family-arcs')) {
      ctx.save();
      const clipTL = worldToScreen(-2.3, 1.55, viewport);
      const clipBR = worldToScreen(2.3, -1.55, viewport);
      ctx.beginPath();
      ctx.rect(clipTL.x, clipTL.y, clipBR.x - clipTL.x, clipBR.y - clipTL.y);
      ctx.clip();
      ctx.strokeStyle = isPaper ? 'rgba(100,116,139,0.5)' : 'rgba(148,163,184,0.34)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      if (params.mode === 'scaling-circle') {
        for (const mult of [0.55, 0.85, 1.35]) {
          const rr = R * mult;
          const sc = worldToScreen(-1.2 + rr * Math.sin(thetaRad), -rr * Math.cos(thetaRad), viewport);
          ctx.beginPath();
          ctx.arc(sc.x, sc.y, rr * ppm, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (params.mode === 'rotating-circle') {
        // 旋转圆外包络圆（以入射点为圆心、半径 2R）
        const src = worldToScreen(0, -0.9, viewport);
        ctx.strokeStyle = isPaper ? 'rgba(225,29,72,0.45)' : 'rgba(251,113,133,0.45)';
        ctx.beginPath();
        ctx.arc(src.x, src.y, 2 * R * ppm, Math.PI, Math.PI * 2);
        ctx.stroke();
        for (const deg of [-35, 0, 35]) {
          const rad = (deg * Math.PI) / 180;
          const sc = worldToScreen(-R * Math.sin(rad), -0.9 + R * Math.cos(rad), viewport);
          ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.42)' : 'rgba(148,163,184,0.26)';
          ctx.beginPath();
          ctx.arc(sc.x, sc.y, R * ppm, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else {
        // 磁聚焦多角度对照圆弧
        for (const deg of [-25, 0, 30]) {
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

    // 3. 主粒子轨道圆弧与实时粒子点
    const ox = params.mode === 'scaling-circle' ? -1.2 : 0;
    const oy = params.mode === 'scaling-circle' ? 0 : params.mode === 'rotating-circle' ? -0.9 : -d;
    const cx = state.centerX;
    const cy = state.centerY;
    const startPhi = state.startPhi;
    const sweepRad = (state.deflectionDeg * Math.PI) / 180;

    ctx.save();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    for (let i = 0; i <= 64; i++) {
      const phi = startPhi + state.sweepSign * ((sweepRad * i) / 64);
      const sp = worldToScreen(cx + R * Math.cos(phi), cy + R * Math.sin(phi), viewport);
      if (i === 0) ctx.moveTo(sp.x, sp.y);
      else ctx.lineTo(sp.x, sp.y);
    }
    ctx.stroke();

    // 圆心与半径虚线
    if (activeLayers.has('geometry')) {
      const cPt = worldToScreen(cx, cy, viewport);
      const oPt = worldToScreen(ox, oy, viewport);
      const pPt = worldToScreen(state.x, state.y, viewport);
      ctx.strokeStyle = '#4ade80';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cPt.x, cPt.y);
      ctx.lineTo(oPt.x, oPt.y);
      ctx.moveTo(cPt.x, cPt.y);
      ctx.lineTo(pPt.x, pPt.y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.arc(cPt.x, cPt.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ink;
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.fillText(`O (R=${R.toFixed(2)}m)`, cPt.x + 8, cPt.y - 6);
    }

    // 实时带电粒子
    const curPt = worldToScreen(state.x, state.y, viewport);
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.arc(curPt.x, curPt.y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('+', curPt.x, curPt.y);

    // 顶部读数结论
    const hud = worldToScreen(0, 1.62, viewport);
    ctx.fillStyle = ink;
    ctx.font = '700 12px ui-monospace, monospace';
    ctx.fillText(
      `R=${state.orbitRadiusM.toFixed(2)}m | α=${state.deflectionDeg.toFixed(1)}° | t=${state.flightTimeUs.toFixed(2)}μs | ${state.crossedRight ? '穿出边界' : '折返原界'}`,
      hud.x,
      hud.y
    );
    ctx.fillStyle = muted;
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillText('拖动黄色速度矢量改变 v 与 θ；拖动蓝色点调节边界宽度 d / R_B', hud.x, hud.y + 18);
    ctx.restore();
  },
};
