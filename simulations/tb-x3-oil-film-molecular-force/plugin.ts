import {
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  oilFilmMolecularEngine,
  type OilFilmMolecularParams,
  type OilFilmMolecularState,
} from './engine.js';
import { oilFilmMolecularPresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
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

  getControlHandles(_state, params): ControlHandle[] {
    if (params.mode === 'oil-film') {
      const frac = clamp((params.gridCount - 60) / 160, 0, 1);
      const hx = -2.25 + frac * 1.9;
      return [
        {
          id: 'drag-grid-count',
          label: `油膜方格数 n = ${Math.round(params.gridCount)} 格`,
          position: { x: hx, y: -1.25 },
          origin: { x: -2.25, y: -1.25 },
          handleKind: 'point',
          color: '#38bdf8',
          onDrag(worldPos) {
            const f = clamp((worldPos.x + 2.25) / 1.9, 0, 1);
            const nextN = clamp(Math.round((60 + f * 160) / 5) * 5, 60, 220);
            return { gridCount: nextN };
          },
        },
      ];
    }

    const fracR = clamp((params.moleculeRatioR - 0.85) / 1.95, 0, 1);
    const rx = -2.1 + fracR * 1.65;
    return [
      {
        id: 'drag-molecule-distance',
        label: `分子间距 r/r₀ = ${params.moleculeRatioR.toFixed(2)}`,
        position: { x: rx, y: 0.25 },
        origin: { x: -2.25, y: 0.25 },
        handleKind: 'point',
        color: '#fbbf24',
        onDrag(worldPos) {
          const f = clamp((worldPos.x + 2.1) / 1.65, 0, 1);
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
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const panelFill = isPaper ? 'rgba(241,245,249,0.92)' : 'rgba(15,23,42,0.74)';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';

    if (params.mode === 'oil-film') {
      // 1. 左侧：浅盘 + 方格纸 + 油膜轮廓数格高亮
      if (activeLayers.has('apparatus')) {
        const boxTL = worldToScreen(-2.68, 1.56, viewport);
        const boxBR = worldToScreen(-0.08, -1.52, viewport);
        ctx.save();
        ctx.fillStyle = panelFill;
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(boxTL.x, boxTL.y, boxBR.x - boxTL.x, boxBR.y - boxTL.y, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = ink;
        ctx.font = '700 12px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('浅盘水面上单分子油膜方格计数（1 cm²/格）', boxTL.x + 14, boxTL.y + 18);

        const gTL = worldToScreen(-2.35, 1.18, viewport);
        const gBR = worldToScreen(-0.4, -0.78, viewport);
        const cols = 16;
        const rows = 16;
        const cellW = (gBR.x - gTL.x) / cols;
        const cellH = (gBR.y - gTL.y) / rows;
        const cx = (gTL.x + gBR.x) / 2;
        const cy = (gTL.y + gBR.y) / 2;
        const targetRadiusPx = Math.sqrt(params.gridCount / Math.PI) * cellW * 0.96;

        // 统计并着色超过半格的方格
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const mx = gTL.x + (c + 0.5) * cellW;
            const my = gTL.y + (r + 0.5) * cellH;
            const ang = Math.atan2(my - cy, mx - cx);
            const wobble = 1 + 0.14 * Math.sin(3 * ang) + 0.08 * Math.cos(5 * ang);
            const dist = Math.hypot(mx - cx, my - cy);
            if (dist <= targetRadiusPx * wobble) {
              ctx.fillStyle = isPaper ? 'rgba(14,165,233,0.28)' : 'rgba(56,189,248,0.3)';
              ctx.fillRect(gTL.x + c * cellW, gTL.y + r * cellH, cellW, cellH);
            }
          }
        }

        // 方格网格线
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 0.8;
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

        // 不规则油膜外边界
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.4;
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

        // 底部滑块条
        const barL = worldToScreen(-2.25, -1.25, viewport);
        const barR = worldToScreen(-0.35, -1.25, viewport);
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(barL.x, barL.y);
        ctx.lineTo(barR.x, barR.y);
        ctx.stroke();
        ctx.fillStyle = muted;
        ctx.font = '600 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`拖动蓝点调整方格数 n = ${params.gridCount} 格`, (barL.x + barR.x) / 2, barL.y - 14);
        ctx.restore();
      }

      // 2. 右侧：单分子层厚度显微示意与计算链条
      if (activeLayers.has('curves')) {
        const boxTL = worldToScreen(0.08, 1.56, viewport);
        const boxBR = worldToScreen(2.68, -1.52, viewport);
        ctx.save();
        ctx.fillStyle = panelFill;
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(boxTL.x, boxTL.y, boxBR.x - boxTL.x, boxBR.y - boxTL.y, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = ink;
        ctx.font = '700 12px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('理想化模型：球形单分子紧密平铺 (d = V_纯 / S)', boxTL.x + 14, boxTL.y + 18);

        // 水面与一排油酸分子球
        const waterTL = worldToScreen(0.32, 0.25, viewport);
        const waterBR = worldToScreen(2.44, -0.35, viewport);
        ctx.fillStyle = isPaper ? 'rgba(56,189,248,0.2)' : 'rgba(14,165,233,0.22)';
        ctx.fillRect(waterTL.x, waterTL.y, waterBR.x - waterTL.x, waterBR.y - waterTL.y);

        const molR = 13;
        const count = 9;
        const startX = (waterTL.x + waterBR.x) / 2 - ((count - 1) * molR * 2) / 2;
        const molY = waterTL.y - molR;
        for (let k = 0; k < count; k++) {
          const mx = startX + k * molR * 2;
          const grad = ctx.createRadialGradient(mx - 3, molY - 3, 2, mx, molY, molR);
          grad.addColorStop(0, '#fde68a');
          grad.addColorStop(0.7, '#f59e0b');
          grad.addColorStop(1, '#b45309');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(mx, molY, molR - 1, 0, Math.PI * 2);
          ctx.fill();
        }

        // 厚度 d 标尺
        const dimX = startX + (count - 0.3) * molR * 2 + 12;
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(dimX, molY - molR);
        ctx.lineTo(dimX, molY + molR);
        ctx.stroke();
        ctx.fillStyle = isPaper ? '#be123c' : '#fb7185';
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.fillText(`d=${state.diameterNm.toFixed(2)} nm`, dimX + 8, molY + 4);

        // 定量汇总结果框
        const infoY = waterBR.y + 34;
        ctx.fillStyle = ink;
        ctx.font = '600 12px ui-monospace, monospace';
        ctx.fillText(`1. 纯油酸体积 V_纯 = ${state.pureOilVolumePicoliterM3.toFixed(2)}×10⁻¹² m³`, boxTL.x + 18, infoY);
        ctx.fillText(`2. 单分子油膜面积 S = ${state.areaCm2.toFixed(0)} cm² = ${state.areaM2.toExponential(2)} m²`, boxTL.x + 18, infoY + 26);
        ctx.fillStyle = isPaper ? '#0369a1' : '#38bdf8';
        ctx.font = '700 13px ui-monospace, monospace';
        ctx.fillText(`3. 估测分子直径 d = ${state.diameterM.toExponential(2)} m`, boxTL.x + 18, infoY + 54);
        ctx.restore();
      }
      return;
    }

    // === 模式二：分子力 F(r) 与分子势能 Ep(r) ===
    if (activeLayers.has('apparatus')) {
      const boxTL = worldToScreen(-2.68, 1.56, viewport);
      const boxBR = worldToScreen(-0.08, -1.52, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(boxTL.x, boxTL.y, boxBR.x - boxTL.x, boxBR.y - boxTL.y, 12);
      ctx.fill();
      ctx.stroke();

      const mol1 = worldToScreen(-2.25, 0.25, viewport);
      const rx = -2.1 + clamp((params.moleculeRatioR - 0.85) / 1.95, 0, 1) * 1.65;
      const mol2 = worldToScreen(rx, 0.25, viewport);

      // 平衡位置 r0 标记
      const eqPos = worldToScreen(-2.1 + ((1.0 - 0.85) / 1.95) * 1.65, 0.25, viewport);
      ctx.strokeStyle = muted;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(eqPos.x, eqPos.y - 52);
      ctx.lineTo(eqPos.x, eqPos.y + 52);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = muted;
      ctx.font = '700 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('r = r₀', eqPos.x, eqPos.y - 58);

      // 左固定分子 & 右可拖动分子
      for (const [pt, label] of [[mol1, '分子 A'], [mol2, '分子 B']] as const) {
        const g = ctx.createRadialGradient(pt.x - 5, pt.y - 5, 3, pt.x, pt.y, 20);
        g.addColorStop(0, '#bae6fd');
        g.addColorStop(0.6, '#0284c7');
        g.addColorStop(1, '#0c4a6e');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = ink;
        ctx.font = '600 10px system-ui, sans-serif';
        ctx.fillText(label, pt.x, pt.y + 32);
      }

      // 状态诊断
      const regimeMsg =
        state.forceRegime === 0
          ? 'r = r₀：F_合 = 0，分子势能 Ep 取最小值 (−ε)！'
          : state.forceRegime === -1
            ? 'r < r₀：斥力主导（排斥推开），压缩使 Ep 剧增'
            : 'r > r₀：引力主导（相互吸引），拉伸克服引力做功 Ep 增大';
      ctx.fillStyle = state.forceRegime === 0 ? '#22c55e' : state.forceRegime === -1 ? '#fb7185' : '#38bdf8';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(regimeMsg, boxTL.x + 14, boxBR.y - 26);
      ctx.fillStyle = ink;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.fillText(`双分子间距比 r / r₀ = ${params.moleculeRatioR.toFixed(2)}`, boxTL.x + 14, boxTL.y + 18);
      ctx.restore();
    }

    if (activeLayers.has('curves')) {
      const pTL = worldToScreen(0.08, 1.56, viewport);
      const pBR = worldToScreen(2.68, -1.52, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y, 12);
      ctx.fill();
      ctx.stroke();

      const ox = pTL.x + 38;
      const pw = pBR.x - pTL.x - 56;
      const topZeroY = pTL.y + (pBR.y - pTL.y) * 0.28;
      const botZeroY = pTL.y + (pBR.y - pTL.y) * 0.68;
      const yScaleF = (pBR.y - pTL.y) * 0.045;
      const yScaleE = (pBR.y - pTL.y) * 0.16;

      // 坐标轴与对齐竖线 r = r0
      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(ox, topZeroY);
      ctx.lineTo(ox + pw, topZeroY);
      ctx.moveTo(ox, botZeroY);
      ctx.lineTo(ox + pw, botZeroY);
      ctx.stroke();

      const rMin = 0.85;
      const rMax = 2.8;
      const rToX = (r: number) => ox + ((r - rMin) / (rMax - rMin)) * pw;
      const eqX = rToX(1.0);
      ctx.strokeStyle = '#22c55e';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(eqX, pTL.y + 32);
      ctx.lineTo(eqX, pBR.y - 16);
      ctx.stroke();
      ctx.setLineDash([]);

      // 上图：分子合力 F(r)
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let i = 0; i <= 80; i++) {
        const rr = rMin + (i / 80) * (rMax - rMin);
        const f = clamp(ljForce(rr), -4.5, 4.5);
        const px = rToX(rr);
        const py = topZeroY - f * yScaleF;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // 下图：分子势能 Ep(r)
      ctx.strokeStyle = '#a78bfa';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let i = 0; i <= 80; i++) {
        const rr = rMin + (i / 80) * (rMax - rMin);
        const ep = clamp(ljPotential(rr), -1.2, 1.8);
        const px = rToX(rr);
        const py = botZeroY - ep * yScaleE;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // 当前点同步游标
      const curX = rToX(params.moleculeRatioR);
      const curFY = topZeroY - clamp(state.netForce, -4.5, 4.5) * yScaleF;
      const curEY = botZeroY - clamp(state.potentialEnergyNorm, -1.2, 1.8) * yScaleE;
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(curX, curFY, 5, 0, Math.PI * 2);
      ctx.arc(curX, curEY, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = ink;
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('分子力 F(r)（上方斥力，下方引力，r=r₀ 为零点）', pTL.x + 14, pTL.y + 18);
      ctx.fillText('分子势能 Ep(r)（对齐 r=r₀ 处取极小值 −ε）', pTL.x + 14, botZeroY - 46);
      ctx.restore();
    }
  },
};
