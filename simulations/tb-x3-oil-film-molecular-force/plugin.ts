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
  drawCrispVector,
  drawInstrumentPanel,
  labFont,
  labFontScale,
} from '../textbookVisualKit.js';
import {
  oilFilmMolecularEngine,
  type OilFilmMolecularParams,
  type OilFilmMolecularState,
} from './engine.js';
import { oilFilmMolecularPresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function getMolCurvePlotBox(viewport?: Viewport): {
  xMin: number;
  xMax: number;
  yBot: number;
  yTop: number;
} {
  if (!viewport) return { xMin: 0.42, xMax: 2.58, yBot: -1.32, yTop: 1.15 };
  const pTL = worldToScreen(0.08, 1.6, viewport);
  const pBR = worldToScreen(2.72, -1.54, viewport);
  const fs = labFontScale(viewport);
  const headerH = Math.round(26 * fs);
  const ox = pTL.x + Math.round(36 * fs) + 8;
  const innerT = pTL.y + headerH + 14;
  const innerR = pBR.x - 16 - 6;
  const innerB = pBR.y - Math.round(24 * fs);
  const wTL = screenToWorld(ox, innerT + 10, viewport);
  const wBR = screenToWorld(innerR, innerB - 4, viewport);
  return { xMin: wTL.x, xMax: wBR.x, yBot: wBR.y, yTop: wTL.y };
}

function ljForce(r: number): number {
  const invR = 1 / Math.max(0.5, r);
  return 12 * (invR ** 13 - invR ** 7);
}

function ljPotential(r: number): number {
  const invR = 1 / Math.max(0.5, r);
  return invR ** 12 - 2 * invR ** 6;
}

export const oilFilmMolecularPlugin: SimulationPluginV2<OilFilmMolecularParams, OilFilmMolecularState> = {
  meta: {
    id: 'tb-x3-oil-film-molecular-force',
    title: '油膜法估测分子直径与分子力 F(r)-E_p(r) 曲线',
    textbookRef: '人教版 选择性必修三 第一章 第1–3节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '实验模式',
      defaultValue: 'oil-film',
      options: [
        { label: '油膜法测分子直径实验', value: 'oil-film' },
        { label: '分子力 F(r) 与分子势能 Ep(r)', value: 'molecular-force' },
      ],
    },
    {
      key: 'concentrationPct',
      kind: 'number',
      label: '油酸酒精溶液浓度 c',
      unit: '%',
      min: 0.05,
      max: 0.50,
      step: 0.01,
      defaultValue: 0.10,
    },
    {
      key: 'dropsPerMl',
      kind: 'number',
      label: '每毫升滴数 N_滴',
      unit: '滴/mL',
      min: 50,
      max: 150,
      step: 5,
      defaultValue: 100,
    },
    {
      key: 'gridCount',
      kind: 'number',
      label: '油膜方格数 n（1 cm²/格）',
      unit: '格',
      min: 60,
      max: 220,
      step: 5,
      defaultValue: 125,
    },
    {
      key: 'moleculeRatioR',
      kind: 'number',
      label: '分子间距比 r / r₀',
      min: 0.85,
      max: 2.80,
      step: 0.05,
      defaultValue: 1.0,
    },
  ],

  presets: oilFilmMolecularPresets,

  layers: [
    { id: 'apparatus', label: '浅盘方格数格图 / 双分子间距动画', defaultVisible: true },
    { id: 'curves', label: '单分子厚度示意 / F(r)-Ep(r) 对齐双曲线', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'diameterNm', label: '估测分子直径 d', unit: 'nm', color: '#38bdf8' },
    { key: 'netForce', label: '归一化分子合力 F', unit: '', color: '#fb7185' },
    { key: 'potentialEnergyNorm', label: '归一化分子势能 Ep/ε', unit: '', color: '#a78bfa' },
    { key: 'areaCm2', label: '油膜面积 S', unit: 'cm²', color: '#4ade80' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.85, maxX: 2.8, minY: -1.62, maxY: 1.68 }),

  engine: oilFilmMolecularEngine,

  classroomStatic: () => true,

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    if (params.mode === 'oil-film') {
      return [
        {
          id: 'oil-solution-params',
          label: `浓度 ${params.concentrationPct.toFixed(2)}% / ${params.dropsPerMl}滴/mL`,
          keys: ['concentrationPct', 'dropsPerMl'],
          position: { x: 1.4, y: -1.38 },
          requiredLayer: 'curves',
        },
      ];
    }
    return [
      {
        id: 'mol-ratio-input',
        label: `间距 r/r₀=${params.moleculeRatioR.toFixed(2)}`,
        keys: ['moleculeRatioR'],
        position: { x: -1.4, y: 1.12 },
        requiredLayer: 'apparatus',
      },
    ];
  },

  getControlHandles(_state, params, viewport): ControlHandle[] {
    if (params.mode === 'oil-film') {
      // 彻底消灭左下假滑槽：直接拖拉浅盘水面上单分子油膜的金色边界改变面积格数 n
      const cx = (-2.36 + -0.42) * 0.5;
      const cy = (1.12 + -0.82) * 0.5;
      const cellW = (1.94 / 16);
      const radiusW = Math.sqrt(params.gridCount / Math.PI) * cellW * 0.96;
      const edgePt = { x: cx + radiusW, y: cy };
      return [
        {
          id: 'drag-grid-count',
          label: `拖拉油膜外缘调面积 n = ${Math.round(params.gridCount)} 格`,
          position: edgePt,
          origin: { x: cx, y: cy },
          hitSegment: { from: { x: cx, y: cy }, to: edgePt },
          showLabelWhenIdle: false,
          requiredLayer: 'apparatus',
          handleKind: 'radius',
          color: '#fbbf24',
          onDrag(worldPos) {
            const dist = Math.hypot(worldPos.x - cx, worldPos.y - cy);
            const rawN = Math.PI * (dist / (cellW * 0.96)) ** 2;
            const nextN = clamp(Math.round(rawN / 5) * 5, 60, 220);
            return { gridCount: nextN };
          },
        },
      ];
    }

    const fracR = clamp((params.moleculeRatioR - 0.85) / 1.95, 0, 1);
    const rx = -2.1 + fracR * 1.65;
    const plot = getMolCurvePlotBox(viewport);
    const scanX = plot.xMin + fracR * (plot.xMax - plot.xMin);
    return [
      {
        id: 'drag-molecule-distance',
        label: `左右拖分子 B 调间距 r/r₀ = ${params.moleculeRatioR.toFixed(2)}`,
        position: { x: rx, y: 0.25 },
        origin: { x: -2.25, y: 0.25 },
        hitSegment: { from: { x: -2.1, y: 0.25 }, to: { x: rx + 0.16, y: 0.25 } },
        showLabelWhenIdle: false,
        requiredLayer: 'apparatus',
        handleKind: 'point',
        color: '#fbbf24',
        onDrag(worldPos) {
          const f = clamp((worldPos.x + 2.1) / 1.65, 0, 1);
          const nextR = clamp(Math.round((0.85 + f * 1.95) * 20) / 20, 0.85, 2.8);
          return { moleculeRatioR: nextR };
        },
      },
      {
        id: 'drag-mol-curve-scan',
        label: `左右拖双曲线扫描线 r/r₀ = ${params.moleculeRatioR.toFixed(2)}`,
        position: { x: scanX, y: (plot.yTop + plot.yBot) * 0.5 },
        hitSegment: { from: { x: scanX, y: plot.yBot }, to: { x: scanX, y: plot.yTop } },
        showWhenIdle: false,
        requiredLayer: 'curves',
        handleKind: 'point',
        color: '#fbbf24',
        onDrag(worldPos) {
          const f = clamp((worldPos.x - plot.xMin) / Math.max(0.2, plot.xMax - plot.xMin), 0, 1);
          const nextR = clamp(Math.round((0.85 + f * 1.95) * 20) / 20, 0.85, 2.8);
          return { moleculeRatioR: nextR };
        },
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    if (params.mode === 'oil-film') {
      return [
        {
          id: 'oil-film-diameter',
          label: '油膜法测分子直径（单分子层模型）',
          latex: 'V_{\\text{纯}} = \\frac{1\\,\\text{mL}}{N_{\\text{滴}}}\\cdot c,\\quad d = \\frac{V_{\\text{纯}}}{S}',
          substitutedLatex: `V_{\\text{纯}} = ${state.pureOilVolumePicoliterM3.toFixed(2)}\\times 10^{-12}\\,\\text{m}^3,\\quad S = ${state.areaCm2.toFixed(0)}\\,\\text{cm}^2,\\quad d = ${(state.diameterM * 1e10).toFixed(2)}\\times 10^{-10}\\,\\text{m}`,
        },
      ];
    }
    return [
      {
        id: 'molecular-force-potential',
        label: '分子力与分子势能（r = r₀ 时 F = 0，Ep 最小）',
        latex: 'F_{\\text{合}} = F_{\\text{斥}} + F_{\\text{引}},\\quad E_p(r_0) = E_{p,\\min} < 0',
        substitutedLatex: `r/r_0 = ${params.moleculeRatioR.toFixed(2)},\\quad F_{\\text{合}} = ${state.netForce.toFixed(2)},\\quad E_p/\\varepsilon = ${state.potentialEnergyNorm.toFixed(3)}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    if (params.mode === 'oil-film') {
      return {
        width: 820,
        height: 520,
        viewBox: { minX: -2.8, maxX: 2.8, minY: -1.7, maxY: 1.7 },
        title: '油膜法估测分子直径方格浅盘图',
        primitives: [
          { kind: 'rect', x: -2.4, y: -1.0, width: 2.2, height: 2.2 },
          { kind: 'circle', cx: -1.3, cy: 0.1, r: Math.sqrt(params.gridCount / 220) * 0.85, fill: true },
          { kind: 'rect', x: 0.15, y: -1.0, width: 2.35, height: 2.2 },
          {
            kind: 'text',
            x: 0,
            y: 1.5,
            text: `n=${params.gridCount}格 | S=${state.areaCm2}cm² | d=${state.diameterNm.toFixed(2)} nm`,
            align: 'middle',
          },
        ],
      };
    }
    return {
      width: 820,
      height: 520,
      viewBox: { minX: -2.8, maxX: 2.8, minY: -1.7, maxY: 1.7 },
      title: '分子力 F(r) 与分子势能 Ep(r) 对齐曲线',
      primitives: [
        { kind: 'circle', cx: -2.15, cy: 0.25, r: 0.2, fill: true },
        { kind: 'circle', cx: -2.15 + params.moleculeRatioR * 0.7, cy: 0.25, r: 0.2, fill: true },
        { kind: 'rect', x: 0.05, y: -1.4, width: 2.5, height: 2.8 },
        {
          kind: 'text',
          x: 0,
          y: 1.5,
          text: `r/r₀=${params.moleculeRatioR.toFixed(2)} | F=${state.netForce.toFixed(2)} | Ep/ε=${state.potentialEnergyNorm.toFixed(3)}`,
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
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentViolet = isPaper ? '#6d28d9' : '#a78bfa';

    if (params.mode === 'oil-film') {
      // 1. 左侧：立体瓷质浅盘 + 水面痱子粉 + 透明玻璃坐标板计数
      if (activeLayers.has('apparatus')) {
        const boxTL = worldToScreen(-2.72, 1.6, viewport);
        const boxBR = worldToScreen(-0.08, -1.54, viewport);
        drawInstrumentPanel(
          ctx,
          boxTL.x,
          boxTL.y,
          boxBR.x - boxTL.x,
          boxBR.y - boxTL.y,
          '浅盘水面单分子油膜方格计数（1 cm²/格）',
          isPaper,
          viewport
        );

        ctx.save();
        const gTL = worldToScreen(-2.36, 1.12, viewport);
        const gBR = worldToScreen(-0.42, -0.82, viewport);
        const gw = gBR.x - gTL.x;
        const gh = gBR.y - gTL.y;

        // 外层白瓷/金属浅盘框 + 水面底色
        ctx.fillStyle = isPaper ? '#e2e8f0' : '#334155';
        ctx.strokeStyle = isPaper ? '#64748b' : '#94a3b8';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(gTL.x - 10, gTL.y - 10, gw + 20, gh + 20, 10);
        ctx.fill();
        ctx.stroke();

        const waterGrad = ctx.createRadialGradient(
          gTL.x + gw * 0.5,
          gTL.y + gh * 0.5,
          10,
          gTL.x + gw * 0.5,
          gTL.y + gh * 0.5,
          gw * 0.7
        );
        waterGrad.addColorStop(0, isPaper ? '#e0f2fe' : '#0c4a6e');
        waterGrad.addColorStop(1, isPaper ? '#bae6fd' : '#082f49');
        ctx.fillStyle = waterGrad;
        ctx.fillRect(gTL.x, gTL.y, gw, gh);

        const cols = 16;
        const rows = 16;
        const cellW = gw / cols;
        const cellH = gh / rows;
        const cx = (gTL.x + gBR.x) * 0.5;
        const cy = (gTL.y + gBR.y) * 0.5;
        const targetRadiusPx = Math.sqrt(params.gridCount / Math.PI) * cellW * 0.96;

        // 统计“过半格算一格”高亮着色 + 外部痱子粉颗粒
        let counted = 0;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const mx = gTL.x + (c + 0.5) * cellW;
            const my = gTL.y + (r + 0.5) * cellH;
            const ang = Math.atan2(my - cy, mx - cx);
            const wobble = 1 + 0.14 * Math.sin(3 * ang) + 0.08 * Math.cos(5 * ang);
            const dist = Math.hypot(mx - cx, my - cy);
            if (dist <= targetRadiusPx * wobble) {
              counted++;
              ctx.fillStyle = isPaper ? 'rgba(245,158,11,0.34)' : 'rgba(251,191,36,0.28)';
              ctx.fillRect(gTL.x + c * cellW, gTL.y + r * cellH, cellW, cellH);
            } else if ((r * 7 + c * 13) % 5 === 0) {
              ctx.fillStyle = isPaper ? 'rgba(255,255,255,0.72)' : 'rgba(226,232,240,0.28)';
              ctx.beginPath();
              ctx.arc(mx, my, 1.5, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }

        // 透明坐标玻璃板细网格
        ctx.strokeStyle = isPaper ? 'rgba(15,23,42,0.2)' : 'rgba(148,163,184,0.24)';
        ctx.lineWidth = 0.85;
        for (let i = 0; i <= cols; i++) {
          const x = gTL.x + i * cellW;
          ctx.beginPath();
          ctx.moveTo(x, gTL.y);
          ctx.lineTo(x, gBR.y);
          ctx.stroke();
        }
        for (let j = 0; j <= rows; j++) {
          const y = gTL.y + j * cellH;
          ctx.beginPath();
          ctx.moveTo(gTL.x, y);
          ctx.lineTo(gBR.x, y);
          ctx.stroke();
        }

        // 不规则单分子油酸膜金色边缘
        ctx.strokeStyle = accentAmber;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let i = 0; i <= 72; i++) {
          const ang = (i / 72) * Math.PI * 2;
          const wobble = 1 + 0.14 * Math.sin(3 * ang) + 0.08 * Math.cos(5 * ang);
          const px = cx + Math.cos(ang) * targetRadiusPx * wobble;
          const py = cy + Math.sin(ang) * targetRadiusPx * wobble;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();

        // 油膜中央半透明计数徽章
        ctx.fillStyle = isPaper ? 'rgba(255,255,255,0.88)' : 'rgba(15,23,42,0.82)';
        ctx.strokeStyle = accentAmber;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(cx - 56, cy - 13, 112, 26, 13);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = ink;
        ctx.font = labFont(11, viewport, 700, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`约 ${params.gridCount} 格 (${counted})`, cx, cy);

        // 底部直操提示（已消灭假滑槽，改为直接拖拉油膜金色边缘改变面积）
        const tip = worldToScreen(-1.39, -1.28, viewport);
        ctx.fillStyle = muted;
        ctx.font = labFont(10.5, viewport, 600, false);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`直接拖拉油膜金色边界调整方格数（当前 n = ${params.gridCount} 格）`, tip.x, tip.y);
        ctx.restore();
      }

      // 2. 右侧：单分子层显微剖面镜 + 三步定量结算仪
      if (activeLayers.has('curves')) {
        const boxTL = worldToScreen(0.08, 1.6, viewport);
        const boxBR = worldToScreen(2.72, -1.54, viewport);
        const panel = drawInstrumentPanel(
          ctx,
          boxTL.x,
          boxTL.y,
          boxBR.x - boxTL.x,
          boxBR.y - boxTL.y,
          '单分子紧密平铺模型 (d = V_纯 / S)',
          isPaper,
          viewport
        );

        ctx.save();
        const waterTL = worldToScreen(0.28, 0.34, viewport);
        const waterBR = worldToScreen(2.52, -0.22, viewport);
        const wGrad = ctx.createLinearGradient(0, waterTL.y, 0, waterBR.y);
        wGrad.addColorStop(0, isPaper ? 'rgba(56,189,248,0.32)' : 'rgba(14,165,233,0.32)');
        wGrad.addColorStop(1, isPaper ? 'rgba(186,230,253,0.16)' : 'rgba(8,47,73,0.45)');
        ctx.fillStyle = wGrad;
        ctx.strokeStyle = accentBlue;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(waterTL.x, waterTL.y, waterBR.x - waterTL.x, waterBR.y - waterTL.y, 6);
        ctx.fill();
        ctx.stroke();

        // 水面标签
        ctx.fillStyle = accentBlue;
        ctx.font = labFont(10.5, viewport, 600, false);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText('纯净水相（亲水端朝下）', waterTL.x + 8, waterBR.y - 6);

        // 紧密单层排布的 3D 光泽油酸分子球
        const molR = clamp((waterBR.x - waterTL.x) / 24, 10, 15);
        const count = 9;
        const startX = (waterTL.x + waterBR.x) * 0.5 - ((count - 1) * molR * 2) * 0.5 - 18;
        const molY = waterTL.y - molR;
        for (let k = 0; k < count; k++) {
          const mx = startX + k * molR * 2;
          const grad = ctx.createRadialGradient(mx - molR * 0.3, molY - molR * 0.3, 2, mx, molY, molR);
          grad.addColorStop(0, '#fef3c7');
          grad.addColorStop(0.55, '#f59e0b');
          grad.addColorStop(1, '#92400e');
          ctx.fillStyle = grad;
          ctx.strokeStyle = isPaper ? '#92400e' : '#fde68a';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(mx, molY, molR - 0.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // 双端红色游标卡尺标出厚度 d
        const dimX = startX + (count - 0.5) * molR * 2 + 12;
        ctx.strokeStyle = accentRose;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(dimX - 5, molY - molR);
        ctx.lineTo(dimX + 5, molY - molR);
        ctx.moveTo(dimX, molY - molR);
        ctx.lineTo(dimX, molY + molR);
        ctx.moveTo(dimX - 5, molY + molR);
        ctx.lineTo(dimX + 5, molY + molR);
        ctx.stroke();
        ctx.fillStyle = accentRose;
        ctx.font = labFont(11, viewport, 700, true);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`d=${state.diameterNm.toFixed(2)}nm`, dimX + 7, molY);

        // 下方三步定量计算卡片
        let ly = waterBR.y + Math.round(18 * fs);
        const lh = Math.round(24 * fs);
        const lx = boxTL.x + 16;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.font = labFont(11.5, viewport, 600, true);
        ctx.fillStyle = ink;
        ctx.fillText(`① 纯油酸 V_纯 = ${state.pureOilVolumePicoliterM3.toFixed(2)}×10⁻¹² m³`, lx, ly);
        ly += lh;
        ctx.fillText(`② 油膜面积 S = ${state.areaCm2.toFixed(0)} cm² (${state.areaM2.toExponential(2)} m²)`, lx, ly);
        ly += lh;
        ctx.fillStyle = accentBlue;
        ctx.font = labFont(12.5, viewport, 700, true);
        ctx.fillText(`③ 分子直径 d = ${state.diameterM.toExponential(2)} m`, lx, ly);
        ly += lh + 6;

        // 误差诊断胶囊
        const isSmallS = params.gridCount < 90;
        ctx.fillStyle = isSmallS
          ? isPaper
            ? 'rgba(254,226,226,0.9)'
            : 'rgba(159,18,57,0.35)'
          : isPaper
            ? 'rgba(220,252,231,0.9)'
            : 'rgba(20,83,45,0.38)';
        ctx.strokeStyle = isSmallS ? accentRose : accentGreen;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(lx, ly, boxBR.x - boxTL.x - 32, Math.round(24 * fs), 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = isSmallS ? accentRose : accentGreen;
        ctx.font = labFont(10.5, viewport, 700, false);
        ctx.textBaseline = 'middle';
        ctx.fillText(
          isSmallS
            ? '⚠ 油膜未充分散开 → S 偏小 → 测得 d 明显偏大'
            : '✓ 处于 10⁻¹⁰ m 数量级（典型有机分子尺寸）',
          lx + 10,
          ly + Math.round(12 * fs)
        );
        void panel;
        ctx.restore();
      }
      return;
    }

    // === 模式二：双分子微观交互与对齐 F(r)-Ep(r) 双通道分析仪 ===
    if (activeLayers.has('apparatus')) {
      const boxTL = worldToScreen(-2.72, 1.6, viewport);
      const boxBR = worldToScreen(-0.08, -1.54, viewport);
      drawInstrumentPanel(
        ctx,
        boxTL.x,
        boxTL.y,
        boxBR.x - boxTL.x,
        boxBR.y - boxTL.y,
        `双分子相互作用观测台 (r/r₀ = ${params.moleculeRatioR.toFixed(2)})`,
        isPaper,
        viewport
      );

      ctx.save();
      const mol1 = worldToScreen(-2.25, 0.25, viewport);
      const rx = -2.1 + clamp((params.moleculeRatioR - 0.85) / 1.95, 0, 1) * 1.65;
      const mol2 = worldToScreen(rx, 0.25, viewport);

      // 分子中心轴线与平衡位置 r = r₀ 绿虚线
      ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.45)' : 'rgba(148,163,184,0.28)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(mol1.x, mol1.y);
      ctx.lineTo(worldToScreen(-0.32, 0.25, viewport).x, mol1.y);
      ctx.stroke();

      const eqPos = worldToScreen(-2.1 + ((1.0 - 0.85) / 1.95) * 1.65, 0.25, viewport);
      ctx.strokeStyle = accentGreen;
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(eqPos.x, eqPos.y - 62);
      ctx.lineTo(eqPos.x, eqPos.y + 62);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = accentGreen;
      ctx.font = labFont(11, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('平衡位置 r = r₀', eqPos.x, eqPos.y - 66);

      // 电子云势场柔和连线
      const bondCol = state.forceRegime === -1 ? accentRose : state.forceRegime === 1 ? accentBlue : accentGreen;
      ctx.strokeStyle = bondCol;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.moveTo(mol1.x + 20, mol1.y);
      ctx.lineTo(mol2.x - 20, mol2.y);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // 3D 光泽分子球 A（固定）与 B（可拖动）
      for (const [pt, label, tint] of [
        [mol1, '分子 A (固定)', ['#bae6fd', '#0284c7', '#0c4a6e']],
        [mol2, '分子 B (拖动)', ['#fde68a', '#f59e0b', '#92400e']],
      ] as const) {
        // 电子云外晕
        const halo = ctx.createRadialGradient(pt.x, pt.y, 16, pt.x, pt.y, 32);
        halo.addColorStop(0, isPaper ? 'rgba(56,189,248,0.18)' : 'rgba(56,189,248,0.22)');
        halo.addColorStop(1, 'rgba(56,189,248,0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 32, 0, Math.PI * 2);
        ctx.fill();

        const g = ctx.createRadialGradient(pt.x - 6, pt.y - 6, 3, pt.x, pt.y, 21);
        g.addColorStop(0, tint[0]);
        g.addColorStop(0.6, tint[1]);
        g.addColorStop(1, tint[2]);
        ctx.fillStyle = g;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = ink;
        ctx.font = labFont(10.5, viewport, 700, false);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(label, pt.x, pt.y + 26);
      }

      // 分子 B 所受合力矢量箭头
      const fClamped = clamp(state.netForce, -3.5, 3.5);
      if (Math.abs(fClamped) > 0.08) {
        const fDirPx = Math.sign(fClamped) * (18 + Math.min(48, Math.abs(fClamped) * 16));
        drawCrispVector(
          ctx,
          mol2.x,
          mol2.y - 28,
          mol2.x + fDirPx,
          mol2.y - 28,
          fClamped > 0 ? accentRose : accentBlue,
          fClamped > 0 ? 'F_合 (斥力)' : 'F_合 (引力)',
          isPaper,
          viewport,
          -14
        );
      }

      // 底部高对比机制诊断卡片
      const cardL = boxTL.x + 14;
      const cardW = boxBR.x - boxTL.x - 28;
      const cardY = boxBR.y - Math.round(58 * fs);
      const diagCol = state.forceRegime === 0 ? accentGreen : state.forceRegime === -1 ? accentRose : accentBlue;
      ctx.fillStyle = isPaper ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.82)';
      ctx.strokeStyle = diagCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(cardL, cardY, cardW, Math.round(44 * fs), 8);
      ctx.fill();
      ctx.stroke();

      const regimeTitle =
        state.forceRegime === 0
          ? 'r = r₀ 平衡点：F_斥 = F_引 ⇒ F_合 = 0'
          : state.forceRegime === -1
            ? 'r < r₀ 斥力主导：F_合 > 0（相互排斥）'
            : 'r > r₀ 引力主导：F_合 < 0（相互吸引）';
      const regimeSub =
        state.forceRegime === 0
          ? '分子势能 Ep 处于势阱最深处（最小值 −ε，非零！）'
          : state.forceRegime === -1
            ? '继续压缩克服斥力做功，分子势能 Ep 急剧飙升'
            : '继续拉远克服引力做功，分子势能 Ep 增大趋向 0';

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = diagCol;
      ctx.font = labFont(11, viewport, 700, false);
      ctx.fillText(regimeTitle, cardL + 10, cardY + 6);
      ctx.fillStyle = muted;
      ctx.font = labFont(10, viewport, 600, false);
      ctx.fillText(regimeSub, cardL + 10, cardY + 6 + Math.round(17 * fs));
      ctx.restore();
    }

    if (activeLayers.has('curves')) {
      const pTL = worldToScreen(0.08, 1.6, viewport);
      const pBR = worldToScreen(2.72, -1.54, viewport);
      const panel = drawInstrumentPanel(
        ctx,
        pTL.x,
        pTL.y,
        pBR.x - pTL.x,
        pBR.y - pTL.y,
        '对齐双通道：分子力 F(r) 与势能 Ep(r)',
        isPaper,
        viewport
      );

      ctx.save();
      const ox = panel.innerL + 8;
      const pw = Math.max(80, panel.innerR - ox - 6);
      const topH = (panel.innerB - panel.innerT) * 0.46;
      const topZeroY = panel.innerT + topH * 0.56;
      const botZeroY = panel.innerT + (panel.innerB - panel.innerT) * 0.68;
      const yScaleF = topH * 0.095;
      const yScaleE = (panel.innerB - panel.innerT) * 0.165;

      const rMin = 0.85;
      const rMax = 2.8;
      const rToX = (r: number) => ox + ((r - rMin) / (rMax - rMin)) * pw;
      const eqX = rToX(1.0);

      // 坐标轴
      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ox, topZeroY);
      ctx.lineTo(ox + pw, topZeroY);
      ctx.moveTo(ox, botZeroY);
      ctx.lineTo(ox + pw, botZeroY);
      ctx.moveTo(ox, panel.innerT + 6);
      ctx.lineTo(ox, panel.innerB);
      ctx.stroke();

      // 贯通上下的 r = r₀ 绿色对齐虚线
      ctx.strokeStyle = accentGreen;
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(eqX, panel.innerT + 8);
      ctx.lineTo(eqX, panel.innerB - 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 上图：分子合力 F(r) 曲线
      ctx.strokeStyle = accentRose;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let i = 0; i <= 90; i++) {
        const rr = rMin + (i / 90) * (rMax - rMin);
        const f = clamp(ljForce(rr), -4.2, 4.2);
        const px = rToX(rr);
        const py = topZeroY - f * yScaleF;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // 下图：分子势能 Ep(r) 曲线
      ctx.strokeStyle = accentViolet;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let i = 0; i <= 90; i++) {
        const rr = rMin + (i / 90) * (rMax - rMin);
        const ep = clamp(ljPotential(rr), -1.15, 1.5);
        const px = rToX(rr);
        const py = botZeroY - ep * yScaleE;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // 势阱最低点标记 (r₀, -ε)
      const minEpY = botZeroY + 1.0 * yScaleE;
      ctx.fillStyle = accentGreen;
      ctx.beginPath();
      ctx.arc(eqX, minEpY, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = labFont(10, viewport, 700, true);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('Ep_min = −ε', eqX + 6, minEpY - 2);

      // 当前 r 竖直联动扫描线与双发光工作点
      const curX = rToX(params.moleculeRatioR);
      const curFY = topZeroY - clamp(state.netForce, -4.2, 4.2) * yScaleF;
      const curEY = botZeroY - clamp(state.potentialEnergyNorm, -1.15, 1.5) * yScaleE;
      ctx.strokeStyle = accentAmber;
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(curX, panel.innerT + 10);
      ctx.lineTo(curX, panel.innerB - 4);
      ctx.stroke();
      ctx.setLineDash([]);

      for (const py of [curFY, curEY] as const) {
        ctx.fillStyle = accentAmber;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(curX, py, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // 分区说明文字
      ctx.font = labFont(10.5, viewport, 700, false);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillStyle = accentRose;
      ctx.fillText('F(r)：上方斥力 · 下方引力', ox + pw, panel.innerT + 2);
      ctx.fillStyle = accentViolet;
      ctx.fillText('Ep(r)：r = r₀ 处极小值', ox + pw, botZeroY - Math.round(28 * fs));
      ctx.fillStyle = accentGreen;
      ctx.textAlign = 'center';
      ctx.fillText('r₀', eqX, panel.innerB + 2);
      ctx.restore();
    }
    void borderCol;
  },
};
export default oilFilmMolecularPlugin;
