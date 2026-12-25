import {
  screenToWorld,
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type DirectScalarGroup,
  type FormulaDisplayItem,
  type SimulationPluginV2,
  type Viewport,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  drawInstrumentPanel,
  labFont,
  labFontScale,
} from '../textbookVisualKit.js';
import {
  bindingEnergyPerNucleonMev,
  FE56_REF_BINDING_MEV,
  nuclearFissionFusionEngine,
  type NuclearFissionFusionParams,
  type NuclearFissionFusionState,
} from './engine.js';
import { nuclearFissionFusionPresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function getBindingPlotBox(viewport?: Viewport): {
  xMin: number;
  xMax: number;
  yBot: number;
  yTop: number;
} {
  if (!viewport) return { xMin: -2.2, xMax: 2.48, yBot: -0.96, yTop: 1.16 };
  const boxTL = worldToScreen(-2.72, 1.6, viewport);
  const boxBR = worldToScreen(2.72, -1.54, viewport);
  const fs = labFontScale(viewport);
  const headerH = Math.round(26 * fs);
  const ox = boxTL.x + Math.round(36 * fs) + 14;
  const barY = worldToScreen(-2.2, -1.32, viewport).y;
  const innerB = boxBR.y - Math.round(24 * fs);
  const oy = Math.min(innerB - 24, barY - 38);
  const innerR = boxBR.x - 16;
  const innerT = boxTL.y + headerH + 14;
  const pw = Math.max(120, innerR - ox - 10);
  const ph = Math.max(90, oy - innerT - 10);
  const pTL = screenToWorld(ox, oy - ph, viewport);
  const pBR = screenToWorld(ox + pw, oy, viewport);
  return { xMin: pTL.x, xMax: pBR.x, yBot: pBR.y, yTop: pTL.y };
}

function drawNucleonCluster(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radiusPx: number,
  nucleonCount: number,
  tintHex: string,
  label: string,
  viewport: { width: number; height: number }
): void {
  ctx.save();
  // 外层核力强相互作用微光晕
  const glow = ctx.createRadialGradient(cx, cy, radiusPx * 0.4, cx, cy, radiusPx * 1.45);
  glow.addColorStop(0, `${tintHex}44`);
  glow.addColorStop(1, `${tintHex}00`);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, radiusPx * 1.45, 0, Math.PI * 2);
  ctx.fill();

  if (nucleonCount <= 1) {
    // 单中子立体银灰球
    const g = ctx.createRadialGradient(cx - 3, cy - 3, 1, cx, cy, radiusPx);
    g.addColorStop(0, '#f1f5f9');
    g.addColorStop(0.6, '#94a3b8');
    g.addColorStop(1, '#334155');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    // 质子（红）与中子（蓝灰）螺旋紧密排布团簇
    const nDots = clamp(nucleonCount, 2, 22);
    const subR = clamp(radiusPx * (nDots <= 4 ? 0.46 : nDots <= 10 ? 0.32 : 0.23), 3.5, 9.5);
    const golden = 2.399963229728653;
    for (let i = 0; i < nDots; i++) {
      const frac = nDots === 2 ? 0.45 : Math.sqrt((i + 0.5) / nDots) * 0.78;
      const ang = nDots === 2 ? i * Math.PI : i * golden;
      const nx = cx + Math.cos(ang) * radiusPx * frac;
      const ny = cy + Math.sin(ang) * radiusPx * frac;
      const isProton = i % 2 === 0;
      const ng = ctx.createRadialGradient(nx - subR * 0.3, ny - subR * 0.3, 1, nx, ny, subR);
      if (isProton) {
        ng.addColorStop(0, '#fecdd3');
        ng.addColorStop(0.55, '#f43f5e');
        ng.addColorStop(1, '#881337');
      } else {
        ng.addColorStop(0, '#e2e8f0');
        ng.addColorStop(0.55, '#64748b');
        ng.addColorStop(1, '#1e293b');
      }
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.arc(nx, ny, subR, 0, Math.PI * 2);
      ctx.fill();
    }
    // 核外描边光环
    ctx.strokeStyle = tintHex;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 居中高对比核素标签胶囊
  ctx.font = labFont(radiusPx >= 20 ? 11.5 : 10, viewport, 700, true);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(15,23,42,0.72)';
  const tw = ctx.measureText(label).width + 8;
  ctx.beginPath();
  ctx.roundRect(cx - tw * 0.5, cy - 8, tw, 16, 4);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, cx, cy);
  ctx.restore();
}

export const nuclearFissionFusionPlugin: SimulationPluginV2<NuclearFissionFusionParams, NuclearFissionFusionState> = {
  meta: {
    id: 'tb-x3-nuclear-fission-fusion',
    title: '核结合能曲线、重核裂变与轻核聚变',
    textbookRef: '人教版 选择性必修三 第五章 第4–5节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '演示模式',
      defaultValue: 'binding-curve',
      options: [
        { label: '比结合能曲线全景', value: 'binding-curve' },
        { label: '重核裂变 (²³⁵U + n)', value: 'fission' },
        { label: '轻核聚变 (²H + ³H)', value: 'fusion' },
      ],
    },
    {
      key: 'probeMassA',
      kind: 'number',
      label: '质量数定位游标 A',
      min: 2,
      max: 238,
      step: 1,
      defaultValue: 56,
    },
    {
      key: 'reactionProgress',
      kind: 'number',
      label: '核反应进度',
      unit: '%',
      min: 0,
      max: 100,
      step: 1,
      defaultValue: 50,
    },
    {
      key: 'autoPlayReaction',
      kind: 'boolean',
      label: '自动循环演示核反应',
      defaultValue: true,
    },
  ],

  presets: nuclearFissionFusionPresets,

  layers: [
    { id: 'main-stage', label: '比结合能曲线 / 核反应碰撞光爆舞台', defaultVisible: true },
    { id: 'conservation-ledger', label: '质量数/电荷数守恒与质量亏损账本', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'probeBindingPerNucleonMev', label: '游标比结合能 EB/A', unit: 'MeV', color: '#38bdf8' },
    { key: 'reactionEnergyMev', label: '反应总释能 ΔE', unit: 'MeV', color: '#fbbf24' },
    { key: 'energyPerNucleonMev', label: '单核子平均释能', unit: 'MeV', color: '#4ade80' },
    { key: 'massDefectU', label: '质量亏损 Δm', unit: 'u', color: '#fb7185' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.85, maxX: 2.8, minY: -1.62, maxY: 1.68 }),

  engine: nuclearFissionFusionEngine,

  classroomStatic: (params) => params.mode === 'binding-curve' || !params.autoPlayReaction,

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    if (params.mode === 'binding-curve') {
      return [
        {
          id: 'nuclear-binding-select',
          label: `模式 / 质量数 A=${params.probeMassA}`,
          keys: ['mode', 'probeMassA'],
          position: { x: -2.05, y: -1.36 },
          requiredLayer: 'main-stage',
        },
      ];
    }
    return [
      {
        id: 'nuclear-reaction-select',
        label: `${params.mode === 'fission' ? '重核裂变' : '轻核聚变'} · 自动循环`,
        keys: ['mode', 'autoPlayReaction'],
        position: { x: -2.05, y: -1.36 },
        requiredLayer: 'conservation-ledger',
      },
    ];
  },

  getControlHandles(state, params, viewport): ControlHandle[] {
    if (params.mode === 'binding-curve') {
      // 彻底消灭底部假滑槽：直接左右拖动比结合能曲线上的红色垂直定位游标线
      const plot = getBindingPlotBox(viewport);
      const curX = plot.xMin + clamp(state.probeMassA / 245, 2 / 245, 238 / 245) * (plot.xMax - plot.xMin);
      const curY = plot.yBot + clamp(state.probeBindingPerNucleonMev / 10.6, 0, 1) * (plot.yTop - plot.yBot);
      return [
        {
          id: 'drag-mass-a',
          label: `左右拖游标线定位 A = ${state.probeMassA} (EB/A=${state.probeBindingPerNucleonMev.toFixed(2)} MeV)`,
          position: { x: curX, y: curY },
          hitSegment: { from: { x: curX, y: plot.yBot }, to: { x: curX, y: plot.yTop } },
          showLabelWhenIdle: false,
          requiredLayer: 'main-stage',
          handleKind: 'point',
          color: '#fb7185',
          onDrag(worldPos) {
            const f = clamp((worldPos.x - plot.xMin) / Math.max(0.2, plot.xMax - plot.xMin), 0, 1);
            const nextA = clamp(Math.round(f * 245), 2, 238);
            return { probeMassA: nextA };
          },
        },
      ];
    }

    // 裂变/聚变模式：直接在反应腔中轴线（y = 0.52）手推粒子推进反应进度
    const fracP = clamp(state.liveProgressPct / 100, 0, 1);
    const stageX = -2.05 + fracP * 4.1;
    return [
      {
        id: 'drag-reaction-progress',
        label: `在反应腔内左右拖动控制进度 (${state.liveProgressPct.toFixed(0)}%)`,
        position: { x: stageX, y: 0.52 },
        hitSegment: { from: { x: -2.05, y: 0.52 }, to: { x: 2.05, y: 0.52 } },
        showLabelWhenIdle: false,
        requiredLayer: 'main-stage',
        handleKind: 'point',
        color: '#fbbf24',
        onDrag(worldPos) {
          const f = clamp((worldPos.x + 2.05) / 4.1, 0, 1);
          const nextP = clamp(Math.round((f * 100) / 2) * 2, 0, 100);
          return { autoPlayReaction: false, reactionProgress: nextP };
        },
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    if (params.mode === 'binding-curve') {
      return [
        {
          id: 'binding-energy',
          label: `结合能与比结合能（SEMF β稳定谷近似；⁵⁶Fe参考 ${FE56_REF_BINDING_MEV.toFixed(2)} MeV/核子）`,
          latex: '\\Delta E_B = \\Delta m\\,c^2,\\quad \\text{比结合能} = \\frac{E_B}{A}',
          substitutedLatex: `A = ${state.probeMassA},\\quad \\left(\\frac{E_B}{A}\\right)_{\\text{SEMF}} = ${state.probeBindingPerNucleonMev.toFixed(2)}\\,\\text{MeV},\\quad E_B = ${state.probeTotalBindingMev.toFixed(1)}\\,\\text{MeV}`,
        },
      ];
    }
    const equation =
      params.mode === 'fission'
        ? '^{235}_{92}\\text{U} + ^1_0\\text{n} \\to ^{141}_{56}\\text{Ba} + ^{92}_{36}\\text{Kr} + 3\\,^1_0\\text{n}'
        : '^2_1\\text{H} + ^3_1\\text{H} \\to ^4_2\\text{He} + ^1_0\\text{n}';
    return [
      {
        id: 'nuclear-reaction-eq',
        label: params.mode === 'fission' ? '重核裂变核反应方程与质能亏损' : '轻核聚变核反应方程与质能亏损',
        latex: `${equation},\\quad \\Delta E = \\Delta m\\,c^2`,
        substitutedLatex: `\\Delta m = ${state.massDefectU.toFixed(4)}\\,\\text{u},\\quad \\Delta E = ${state.reactionEnergyMev.toFixed(2)}\\,\\text{MeV}\\ (${state.energyPerNucleonMev.toFixed(2)}\\,\\text{MeV/核子})`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    if (params.mode === 'binding-curve') {
      return {
        width: 820,
        height: 520,
        viewBox: { minX: -2.8, maxX: 2.8, minY: -1.7, maxY: 1.7 },
        title: '原子核比结合能随质量数 A 变化曲线',
        primitives: [
          { kind: 'rect', x: -2.5, y: -1.1, width: 5.0, height: 2.3 },
          { kind: 'line', x1: -2.2, y1: -0.9, x2: 2.3, y2: -0.9 },
          { kind: 'line', x1: -2.2, y1: -0.9, x2: -2.2, y2: 1.0 },
          {
            kind: 'text',
            x: 0,
            y: 1.54,
            text: `A=${state.probeMassA} | SEMF EB/A=${state.probeBindingPerNucleonMev.toFixed(2)} MeV | ⁵⁶Fe实验参考=${FE56_REF_BINDING_MEV.toFixed(2)} MeV`,
            align: 'middle',
          },
        ],
      };
    }
    return {
      width: 820,
      height: 520,
      viewBox: { minX: -2.8, maxX: 2.8, minY: -1.7, maxY: 1.7 },
      title: params.mode === 'fission' ? '铀-235 裂变核反应示意图' : '氘氚聚变核反应示意图',
      primitives: [
        { kind: 'circle', cx: -1.2, cy: 0.3, r: 0.35, fill: true },
        { kind: 'arrow', x1: -0.5, y1: 0.3, x2: 0.5, y2: 0.3, label: `ΔE=${state.reactionEnergyMev}MeV` },
        { kind: 'circle', cx: 1.3, cy: 0.55, r: 0.25, fill: true },
        { kind: 'circle', cx: 1.3, cy: 0.05, r: 0.22, fill: true },
        {
          kind: 'text',
          x: 0,
          y: 1.54,
          text: `核子守恒 ${state.nucleonsBefore}=${state.nucleonsAfter} | 电荷守恒 ${state.chargeBefore}=${state.chargeAfter} | Δm=${state.massDefectU.toFixed(4)}u`,
          align: 'middle',
        },
      ],
    };
  },

  renderCanvas(ctx, state, params, viewport, activeLayers) {
    const isPaper = viewport.theme === 'projector';
    const fs = labFontScale(viewport);
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentViolet = isPaper ? '#6d28d9' : '#a78bfa';

    if (params.mode === 'binding-curve') {
      if (activeLayers.has('main-stage')) {
        const boxTL = worldToScreen(-2.72, 1.6, viewport);
        const boxBR = worldToScreen(2.72, -1.54, viewport);
        const panel = drawInstrumentPanel(
          ctx,
          boxTL.x,
          boxTL.y,
          boxBR.x - boxTL.x,
          boxBR.y - boxTL.y,
          `核子比结合能曲线 EB/A（轻核聚变与重核裂变均向 ⁵⁶Fe 铁峰跃升释能）`,
          isPaper,
          viewport
        );

        ctx.save();
        const ox = panel.innerL + 14;
        const barY = worldToScreen(-2.2, -1.32, viewport).y;
        const oy = Math.min(panel.innerB - 24, barY - 38);
        const pw = Math.max(120, panel.innerR - ox - 10);
        const ph = Math.max(90, oy - panel.innerT - 10);

        const aToX = (a: number) => ox + (a / 245) * pw;
        const eMaxPlot = 10.6;
        const eToY = (e: number) => oy - (e / eMaxPlot) * ph;
        const feSemfMev = bindingEnergyPerNucleonMev(56);

        // 聚变放能区 (A < 56) 与裂变放能区 (A > 56) 柔和分区底色
        const feX = aToX(56);
        ctx.fillStyle = isPaper ? 'rgba(34,197,94,0.1)' : 'rgba(74,222,128,0.1)';
        ctx.fillRect(ox, oy - ph, feX - ox, ph);
        ctx.fillStyle = isPaper ? 'rgba(249,115,22,0.1)' : 'rgba(251,146,60,0.1)';
        ctx.fillRect(feX, oy - ph, ox + pw - feX, ph);

        // 仪器网格
        ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.26)' : 'rgba(148,163,184,0.15)';
        ctx.lineWidth = 1;
        for (const eTick of [2, 4, 6, 8]) {
          const gy = eToY(eTick);
          ctx.beginPath();
          ctx.moveTo(ox, gy);
          ctx.lineTo(ox + pw, gy);
          ctx.stroke();
        }
        for (const aTick of [50, 100, 150, 200]) {
          const gx = aToX(aTick);
          ctx.beginPath();
          ctx.moveTo(gx, oy - ph);
          ctx.lineTo(gx, oy);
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

        // 聚变 → 与 ← 裂变放能方向顶标（与下方 A=56 峰值标签留出安全纵向间距）
        ctx.font = labFont(10.5, viewport, 700, false);
        ctx.textBaseline = 'top';
        const topLabelY = oy - ph + 4;
        const leftMidX = Math.max(ox + 36, (ox + feX) * 0.5);
        const rightMidX = (feX + ox + pw) * 0.5;
        const topBoxes: { l: number; r: number; t: number; b: number }[] = [];
        const fusText = '聚变释能 →';
        const fusW = ctx.measureText(fusText).width;
        if (feX - ox >= fusW + 10) {
          ctx.textAlign = 'center';
          ctx.fillStyle = accentGreen;
          ctx.fillText(fusText, leftMidX, topLabelY);
          topBoxes.push({ l: leftMidX - fusW * 0.5 - 3, r: leftMidX + fusW * 0.5 + 3, t: topLabelY - 2, b: topLabelY + 18 });
        }
        const fisText = '← 重核裂变向稳定峰释能';
        const fisW = ctx.measureText(fisText).width;
        const fisX = Math.max(feX + fisW * 0.5 + 10, Math.min(ox + pw - fisW * 0.5 - 6, rightMidX));
        ctx.textAlign = 'center';
        ctx.fillStyle = accentAmber;
        ctx.fillText(fisText, fisX, topLabelY);
        topBoxes.push({ l: fisX - fisW * 0.5 - 3, r: fisX + fisW * 0.5 + 3, t: topLabelY - 2, b: topLabelY + 18 });

        // 曲线下方淡蓝渐变填充
        const areaGrad = ctx.createLinearGradient(0, oy - ph, 0, oy);
        areaGrad.addColorStop(0, isPaper ? 'rgba(2,132,199,0.22)' : 'rgba(56,189,248,0.24)');
        areaGrad.addColorStop(1, 'rgba(56,189,248,0.02)');
        ctx.fillStyle = areaGrad;
        ctx.beginPath();
        ctx.moveTo(aToX(2), oy);
        for (let A = 2; A <= 238; A += 1) {
          ctx.lineTo(aToX(A), eToY(bindingEnergyPerNucleonMev(A)));
        }
        ctx.lineTo(aToX(238), oy);
        ctx.closePath();
        ctx.fill();

        // 比结合能主曲线（SEMF β稳定谷连续近似）
        ctx.strokeStyle = accentBlue;
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let A = 2; A <= 238; A += 1) {
          const px = aToX(A);
          const py = eToY(bindingEnergyPerNucleonMev(A));
          if (A === 2) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        // A=56 稳定峰竖直虚线（同源 SEMF 值，另标注 ⁵⁶Fe 参考值）
        ctx.strokeStyle = accentGreen;
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(feX, eToY(feSemfMev));
        ctx.lineTo(feX, oy);
        ctx.stroke();
        ctx.setLineDash([]);

        // 教材关键核素锚点（实测文本包围盒避让顶部标签及彼此）
        const anchors = [
          { a: 2, label: '²H', dy: 16, dx: 6, align: 'left' as const },
          { a: 4, label: '⁴He (7.07)', dy: 14, dx: 8, align: 'left' as const },
          { a: 56, label: `★ A=56 SEMF≈${feSemfMev.toFixed(2)} (⁵⁶Fe参考 ${FE56_REF_BINDING_MEV.toFixed(2)})`, dy: 24, dx: 8, align: 'left' as const },
          { a: 235, label: `²³⁵U (${bindingEnergyPerNucleonMev(235).toFixed(2)})`, dy: 16, dx: -4, align: 'right' as const },
        ] as const;
        ctx.font = labFont(10.5, viewport, 700, true);
        ctx.textBaseline = 'middle';
        const usedBoxes = [...topBoxes];
        const overlapsAny = (b: { l: number; r: number; t: number; b: number }) =>
          usedBoxes.some((u) => !(b.r <= u.l || b.l >= u.r || b.b <= u.t || b.t >= u.b));
        for (const anc of anchors) {
          const ax = aToX(anc.a);
          const ay = eToY(bindingEnergyPerNucleonMev(anc.a));
          ctx.fillStyle = anc.a === 56 ? accentGreen : accentAmber;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(ax, ay, anc.a === 56 ? 5.5 : 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          const lw = ctx.measureText(anc.label).width;
          let lx = ax + anc.dx;
          let ly = ay + anc.dy;
          const boxFor = (cx: number, cy: number) => {
            const left = anc.align === 'left' ? cx : anc.align === 'right' ? cx - lw : cx - lw * 0.5;
            return { l: left - 2, r: left + lw + 2, t: cy - 9, b: cy + 9 };
          };
          let box = boxFor(lx, ly);
          if (box.r > ox + pw - 4) {
            lx -= box.r - (ox + pw - 4);
            box = boxFor(lx, ly);
          }
          if (box.l < ox + 4) {
            lx += ox + 4 - box.l;
            box = boxFor(lx, ly);
          }
          let guard = 0;
          while (overlapsAny(box) && guard < 4) {
            ly += 18;
            box = boxFor(lx, ly);
            guard++;
          }
          usedBoxes.push(box);
          ctx.textAlign = anc.align;
          ctx.fillText(anc.label, lx, ly);
        }

        // 当前定位游标与十字投影线
        const curX = aToX(state.probeMassA);
        const curY = eToY(state.probeBindingPerNucleonMev);
        ctx.strokeStyle = accentRose;
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(curX, oy);
        ctx.lineTo(curX, curY);
        ctx.lineTo(ox, curY);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = accentRose;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(curX, curY, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 坐标刻度标注
        ctx.fillStyle = muted;
        ctx.font = labFont(10, viewport, 600, true);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        for (const eTick of [0, 2, 4, 6, 8]) {
          ctx.fillText(`${eTick}`, ox - 5, eToY(eTick));
        }
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        for (const aTick of [0, 50, 100, 150, 200]) {
          ctx.fillText(`${aTick}`, aToX(aTick), oy + 4);
        }
        ctx.textAlign = 'right';
        ctx.fillText('质量数 A', ox + pw, oy + 17);

        // 底部直操提示（已消灭假滑槽，改为直接左右拖动红色游标竖线）
        const tip = worldToScreen(0.55, -1.36, viewport);
        ctx.fillStyle = muted;
        ctx.font = labFont(10.5, viewport, 600, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          `← 直接左右拖动曲线红色游标线定位 A = ${state.probeMassA} (EB/A = ${state.probeBindingPerNucleonMev.toFixed(2)} MeV) →`,
          tip.x,
          tip.y
        );
        ctx.restore();
      }
      return;
    }

    // === 模式二/三：真空反应腔核子团簇裂变/聚变舞台 + 守恒对账仪 ===
    if (activeLayers.has('main-stage')) {
      const boxTL = worldToScreen(-2.72, 1.6, viewport);
      const boxBR = worldToScreen(2.72, -0.52, viewport);
      const isFission = params.mode === 'fission';
      drawInstrumentPanel(
        ctx,
        boxTL.x,
        boxTL.y,
        boxBR.x - boxTL.x,
        boxBR.y - boxTL.y,
        isFission
          ? '重核裂变反应腔：²³⁵₉₂U + ¹₀n → ¹⁴¹₅₆Ba + ⁹²₃₆Kr + 3 ¹₀n'
          : '轻核聚变反应腔：²₁H + ³₁H → ⁴₂He + ¹₀n（单核子释能为裂变 4.1 倍）',
        isPaper,
        viewport
      );

      ctx.save();
      const prog = clamp(state.liveProgressPct / 100, 0, 1);
      const centerS = worldToScreen(0, 0.52, viewport);

      // 真空靶室同心探测环底纹
      ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.28)' : 'rgba(148,163,184,0.16)';
      ctx.lineWidth = 1.2;
      for (const rr of [36, 72, 108] as const) {
        ctx.beginPath();
        ctx.arc(centerS.x, centerS.y, rr, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 碰撞 γ 射线光爆与能量波环（prog ∈ [0.36, 0.74]）
      if (prog > 0.36 && prog < 0.74) {
        const flashStrength = Math.sin(((prog - 0.36) / 0.38) * Math.PI);
        const haloR = 115 * flashStrength;
        const halo = ctx.createRadialGradient(centerS.x, centerS.y, 4, centerS.x, centerS.y, Math.max(8, haloR));
        halo.addColorStop(0, `rgba(254, 240, 138, ${(0.9 * flashStrength).toFixed(2)})`);
        halo.addColorStop(0.45, `rgba(251, 146, 60, ${(0.45 * flashStrength).toFixed(2)})`);
        halo.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(centerS.x, centerS.y, Math.max(8, haloR), 0, Math.PI * 2);
        ctx.fill();

        // 放射状 γ 光子波纹线
        ctx.strokeStyle = `rgba(250, 204, 21, ${(0.75 * flashStrength).toFixed(2)})`;
        ctx.lineWidth = 2;
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4 + 0.2;
          ctx.beginPath();
          ctx.moveTo(centerS.x + Math.cos(a) * 18, centerS.y + Math.sin(a) * 18);
          ctx.lineTo(centerS.x + Math.cos(a) * (35 + 48 * flashStrength), centerS.y + Math.sin(a) * (35 + 48 * flashStrength));
          ctx.stroke();
        }
      }

      const drawTrail = (x1: number, y1: number, x2: number, y2: number, col: string) => {
        const p1 = worldToScreen(x1, y1, viewport);
        const p2 = worldToScreen(x2, y2, viewport);
        ctx.strokeStyle = col;
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
        ctx.setLineDash([]);
      };

      if (isFission) {
        if (prog < 0.48) {
          const u = prog / 0.48;
          const nx = -2.05 + u * 1.92;
          drawTrail(-2.15, 0.52, nx, 0.52, muted);
          const pN = worldToScreen(nx, 0.52, viewport);
          const pU = worldToScreen(0.15, 0.52, viewport);
          drawNucleonCluster(ctx, pU.x, pU.y, 35, 22, accentBlue, '²³⁵U', viewport);
          drawNucleonCluster(ctx, pN.x, pN.y, 9, 1, '#94a3b8', 'n', viewport);
        } else {
          const u = (prog - 0.48) / 0.52;
          const baX = -u * 1.52;
          const baY = 0.52 + u * 0.44;
          const krX = -u * 1.28;
          const krY = 0.52 - u * 0.44;
          drawTrail(0, 0.52, baX, baY, accentGreen);
          drawTrail(0, 0.52, krX, krY, accentViolet);
          drawTrail(0, 0.52, u * 1.78, 0.88, muted);
          drawTrail(0, 0.52, u * 1.98, 0.52, muted);
          drawTrail(0, 0.52, u * 1.78, 0.16, muted);

          const pBa = worldToScreen(baX, baY, viewport);
          const pKr = worldToScreen(krX, krY, viewport);
          drawNucleonCluster(ctx, pBa.x, pBa.y, 26, 16, accentGreen, '¹⁴¹Ba', viewport);
          drawNucleonCluster(ctx, pKr.x, pKr.y, 22, 12, accentViolet, '⁹²Kr', viewport);
          for (const [nx, ny] of [
            [u * 1.78, 0.88],
            [u * 1.98, 0.52],
            [u * 1.78, 0.16],
          ] as const) {
            const pN = worldToScreen(nx, ny, viewport);
            drawNucleonCluster(ctx, pN.x, pN.y, 8.5, 1, '#94a3b8', 'n', viewport);
          }
        }
      } else {
        if (prog < 0.48) {
          const u = prog / 0.48;
          const dX = -1.78 + u * 1.65;
          const tX = 1.78 - u * 1.65;
          drawTrail(-1.85, 0.62, dX, 0.62, accentBlue);
          drawTrail(1.85, 0.42, tX, 0.42, accentRose);
          const pD = worldToScreen(dX, 0.62, viewport);
          const pT = worldToScreen(tX, 0.42, viewport);
          drawNucleonCluster(ctx, pD.x, pD.y, 17, 2, accentBlue, '²H', viewport);
          drawNucleonCluster(ctx, pT.x, pT.y, 20, 3, accentRose, '³H', viewport);
        } else {
          const u = (prog - 0.48) / 0.52;
          const heX = -u * 1.42;
          const nX = u * 1.95;
          drawTrail(0, 0.52, heX, 0.52, accentAmber);
          drawTrail(0, 0.52, nX, 0.52, muted);
          const pHe = worldToScreen(heX, 0.52, viewport);
          const pN = worldToScreen(nX, 0.52, viewport);
          drawNucleonCluster(ctx, pHe.x, pHe.y, 23, 4, accentAmber, '⁴He', viewport);
          drawNucleonCluster(ctx, pN.x, pN.y, 9, 1, '#94a3b8', 'n', viewport);
        }
      }

      // 右上释能标签胶囊
      const tagText = `释放核能 ΔE = ${state.reactionEnergyMev.toFixed(2)} MeV (${state.energyPerNucleonMev.toFixed(2)} MeV/核子)`;
      ctx.font = labFont(11, viewport, 700, true);
      const tw = ctx.measureText(tagText).width + 18;
      const tx = boxBR.x - tw - 12;
      const ty = boxTL.y + Math.round(32 * fs);
      ctx.fillStyle = isPaper ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.84)';
      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(tx, ty, tw, 22, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = accentAmber;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tagText, tx + tw * 0.5, ty + 11);
      ctx.restore();
    }

    if (activeLayers.has('conservation-ledger')) {
      const boxTL = worldToScreen(-2.72, -0.6, viewport);
      const boxBR = worldToScreen(2.72, -1.54, viewport);
      const panel = drawInstrumentPanel(
        ctx,
        boxTL.x,
        boxTL.y,
        boxBR.x - boxTL.x,
        boxBR.y - boxTL.y,
        '核反应守恒对账仪（质量数守恒 · 电荷数守恒 · 质量亏损释放核能）',
        isPaper,
        viewport
      );

      ctx.save();
      const midY = panel.innerT + 10;
      const w = boxBR.x - boxTL.x - 24;
      const cols = [
        { label: `核子数守恒：${state.nucleonsBefore} = ${state.nucleonsAfter} ✓`, col: accentGreen },
        { label: `电荷数守恒：${state.chargeBefore} = ${state.chargeAfter} ✓`, col: accentBlue },
        { label: `质量亏损 Δm = ${state.massDefectU.toFixed(4)} u → ${state.reactionEnergyMev.toFixed(2)} MeV`, col: accentAmber },
      ] as const;
      ctx.font = labFont(11, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      cols.forEach((c, i) => {
        ctx.fillStyle = c.col;
        ctx.fillText(c.label, boxTL.x + 12 + (w * (i + 0.5)) / 3, midY);
      });

      // 底部直操提示（已消灭假滑槽，改为直接在反应腔内手推反应进度）
      const tip = worldToScreen(0.65, -1.36, viewport);
      ctx.fillStyle = muted;
      ctx.font = labFont(10, viewport, 600, false);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`← 直接在上方真空反应腔内左右拖动手动推进反应 (${state.liveProgressPct.toFixed(0)}%) →`, tip.x, tip.y);
      ctx.restore();
    }
  },
};
export default nuclearFissionFusionPlugin;
