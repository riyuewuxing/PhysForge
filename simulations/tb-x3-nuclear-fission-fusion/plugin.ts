import {
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  bindingEnergyPerNucleonMev,
  nuclearFissionFusionEngine,
  type NuclearFissionFusionParams,
  type NuclearFissionFusionState,
} from './engine.js';
import { nuclearFissionFusionPresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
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
      step: 2,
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

  getControlHandles(state, params): ControlHandle[] {
    if (params.mode === 'binding-curve') {
      const fracA = clamp((params.probeMassA - 2) / 236, 0, 1);
      return [
        {
          id: 'drag-mass-a',
          label: `质量数 A = ${state.probeMassA} (EB/A=${state.probeBindingPerNucleonMev.toFixed(2)} MeV)`,
          position: { x: -2.2 + fracA * 4.4, y: -1.32 },
          origin: { x: -2.2, y: -1.32 },
          handleKind: 'point',
          color: '#38bdf8',
          onDrag(worldPos) {
            const f = clamp((worldPos.x + 2.2) / 4.4, 0, 1);
            const nextA = clamp(Math.round(2 + f * 236), 2, 238);
            return { probeMassA: nextA };
          },
        },
      ];
    }

    const fracP = clamp(state.liveProgressPct / 100, 0, 1);
    return [
      {
        id: 'drag-reaction-progress',
        label: `反应进度 ${state.liveProgressPct.toFixed(0)}%`,
        position: { x: -2.2 + fracP * 4.4, y: -1.32 },
        origin: { x: -2.2, y: -1.32 },
        handleKind: 'point',
        color: '#fbbf24',
        onDrag(worldPos) {
          const f = clamp((worldPos.x + 2.2) / 4.4, 0, 1);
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
          label: '结合能与比结合能（比结合能越大核越稳定）',
          latex: '\\Delta E_B = \\Delta m\\,c^2,\\quad \\text{比结合能} = \\frac{E_B}{A}',
          substitutedLatex: `A = ${state.probeMassA},\\quad \\frac{E_B}{A} = ${state.probeBindingPerNucleonMev.toFixed(2)}\\,\\text{MeV},\\quad E_B = ${state.probeTotalBindingMev.toFixed(1)}\\,\\text{MeV}`,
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
            text: `A=${state.probeMassA} | EB/A=${state.probeBindingPerNucleonMev.toFixed(2)} MeV | 56Fe峰=8.79 MeV`,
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
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const panelFill = isPaper ? 'rgba(241,245,249,0.92)' : 'rgba(15,23,42,0.74)';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';

    if (params.mode === 'binding-curve') {
      if (activeLayers.has('main-stage')) {
        const boxTL = worldToScreen(-2.68, 1.56, viewport);
        const boxBR = worldToScreen(2.68, -1.52, viewport);
        ctx.save();
        ctx.fillStyle = panelFill;
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(boxTL.x, boxTL.y, boxBR.x - boxTL.x, boxBR.y - boxTL.y, 12);
        ctx.fill();
        ctx.stroke();

        const ox = boxTL.x + 54;
        const oy = boxBR.y - 68;
        const pw = boxBR.x - boxTL.x - 86;
        const ph = boxBR.y - boxTL.y - 122;

        ctx.strokeStyle = muted;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(ox, oy - ph);
        ctx.lineTo(ox, oy);
        ctx.lineTo(ox + pw, oy);
        ctx.stroke();

        const aToX = (a: number) => ox + (a / 245) * pw;
        const eToY = (e: number) => oy - (e / 9.6) * ph;

        // 聚变放能区与裂变放能区底色标注
        ctx.fillStyle = isPaper ? 'rgba(34,197,94,0.1)' : 'rgba(74,222,128,0.1)';
        ctx.fillRect(ox, oy - ph, aToX(56) - ox, ph);
        ctx.fillStyle = isPaper ? 'rgba(251,146,60,0.1)' : 'rgba(251,146,60,0.1)';
        ctx.fillRect(aToX(56), oy - ph, ox + pw - aToX(56), ph);

        // 比结合能曲线
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        for (let A = 2; A <= 238; A += 1) {
          const px = aToX(A);
          const py = eToY(bindingEnergyPerNucleonMev(A));
          if (A === 2) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        // 教材关键核素锚点：2H, 4He, 56Fe, 235U
        const anchors = [
          { a: 2, label: '²H', dy: 16 },
          { a: 4, label: '⁴He (7.07)', dy: -12 },
          { a: 56, label: '⁵⁶Fe 铁峰 (8.79 MeV)', dy: -12 },
          { a: 235, label: '²³⁵U (7.59)', dy: 18 },
        ];
        ctx.font = '700 10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        for (const anc of anchors) {
          const ax = aToX(anc.a);
          const ay = eToY(bindingEnergyPerNucleonMev(anc.a));
          ctx.fillStyle = anc.a === 56 ? '#4ade80' : '#fbbf24';
          ctx.beginPath();
          ctx.arc(ax, ay, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillText(anc.label, ax, ay + anc.dy);
        }

        // 当前定位游标
        const curX = aToX(state.probeMassA);
        const curY = eToY(state.probeBindingPerNucleonMev);
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.arc(curX, curY, 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = ink;
        ctx.font = '700 12px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(
          `原子核比结合能 EB/A 曲线（轻核聚变↑与重核裂变↑均向 ⁵⁶Fe 铁峰跃升释能）`,
          boxTL.x + 14,
          boxTL.y + 18
        );

        const barL = worldToScreen(-2.2, -1.32, viewport);
        const barR = worldToScreen(2.2, -1.32, viewport);
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(barL.x, barL.y);
        ctx.lineTo(barR.x, barR.y);
        ctx.stroke();
        ctx.fillStyle = muted;
        ctx.font = '600 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`← 拖动蓝点定位质量数 A = ${state.probeMassA} (EB/A = ${state.probeBindingPerNucleonMev.toFixed(2)} MeV) →`, (barL.x + barR.x) / 2, barL.y - 12);
        ctx.restore();
      }
      return;
    }

    // === 模式二/三：裂变 / 聚变反应碰撞与质量亏损天平 ===
    if (activeLayers.has('main-stage')) {
      const boxTL = worldToScreen(-2.68, 1.56, viewport);
      const boxBR = worldToScreen(2.68, -0.52, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(boxTL.x, boxTL.y, boxBR.x - boxTL.x, boxBR.y - boxTL.y, 12);
      ctx.fill();
      ctx.stroke();

      const prog = clamp(state.liveProgressPct / 100, 0, 1);
      const centerS = worldToScreen(0, 0.55, viewport);

      // 碰撞光爆（prog ∈ [0.38, 0.68]）
      if (prog > 0.36 && prog < 0.72) {
        const flashStrength = Math.sin(((prog - 0.36) / 0.36) * Math.PI);
        const halo = ctx.createRadialGradient(centerS.x, centerS.y, 4, centerS.x, centerS.y, 110 * flashStrength);
        halo.addColorStop(0, `rgba(253, 224, 71, ${(0.85 * flashStrength).toFixed(2)})`);
        halo.addColorStop(0.5, `rgba(251, 146, 60, ${(0.4 * flashStrength).toFixed(2)})`);
        halo.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(centerS.x, centerS.y, 110 * flashStrength, 0, Math.PI * 2);
        ctx.fill();
      }

      const drawNucleus = (wx: number, wy: number, rPx: number, color: string, label: string) => {
        const p = worldToScreen(wx, wy, viewport);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, p.x, p.y);
      };

      if (params.mode === 'fission') {
        if (prog < 0.48) {
          const u = prog / 0.48;
          drawNucleus(-1.95 + u * 1.85, 0.55, 8, '#94a3b8', 'n');
          drawNucleus(0.15, 0.55, 34, '#38bdf8', '²³⁵U');
        } else {
          const u = (prog - 0.48) / 0.52;
          drawNucleus(-u * 1.45, 0.55 + u * 0.45, 25, '#4ade80', '¹⁴¹Ba');
          drawNucleus(-u * 1.2, 0.55 - u * 0.45, 21, '#a78bfa', '⁹²Kr');
          drawNucleus(u * 1.7, 0.85, 7, '#94a3b8', 'n');
          drawNucleus(u * 1.9, 0.55, 7, '#94a3b8', 'n');
          drawNucleus(u * 1.7, 0.25, 7, '#94a3b8', 'n');
        }
      } else {
        // 聚变：²H + ³H -> ⁴He + n
        if (prog < 0.48) {
          const u = prog / 0.48;
          drawNucleus(-1.7 + u * 1.6, 0.65, 16, '#38bdf8', '²H');
          drawNucleus(1.7 - u * 1.6, 0.45, 19, '#fb7185', '³H');
        } else {
          const u = (prog - 0.48) / 0.52;
          drawNucleus(-u * 1.35, 0.55, 22, '#fbbf24', '⁴He');
          drawNucleus(u * 1.95, 0.55, 8, '#94a3b8', 'n');
        }
      }

      ctx.fillStyle = ink;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(
        params.mode === 'fission'
          ? '重核裂变：²³⁵₉₂U + ¹₀n → ¹⁴¹₅₆Ba + ⁹²₃₆Kr + 3 ¹₀n  (ΔE ≈ 200.6 MeV)'
          : '轻核聚变：²₁H + ³₁H → ⁴₂He + ¹₀n  (ΔE = 17.59 MeV，单核子释能为裂变的 4.1 倍)',
        boxTL.x + 14,
        boxTL.y + 18
      );
      ctx.restore();
    }

    if (activeLayers.has('conservation-ledger')) {
      const boxTL = worldToScreen(-2.68, -0.62, viewport);
      const boxBR = worldToScreen(2.68, -1.52, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(boxTL.x, boxTL.y, boxBR.x - boxTL.x, boxBR.y - boxTL.y, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#4ade80';
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(
        `守恒核对：总核子数 ${state.nucleonsBefore} = ${state.nucleonsAfter} ✓   |   总电荷数 ${state.chargeBefore} = ${state.chargeAfter} ✓   |   质量亏损 Δm = ${state.massDefectU.toFixed(4)} u → ΔE = ${state.reactionEnergyMev.toFixed(2)} MeV`,
        boxTL.x + 14,
        boxTL.y + 20
      );

      const barL = worldToScreen(-2.2, -1.32, viewport);
      const barR = worldToScreen(2.2, -1.32, viewport);
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(barL.x, barL.y);
      ctx.lineTo(barR.x, barR.y);
      ctx.stroke();
      ctx.fillStyle = muted;
      ctx.font = '600 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`← 拖动黄点手动控制反应进度 (${state.liveProgressPct.toFixed(0)}%) →`, (barL.x + barR.x) / 2, barL.y - 12);
      ctx.restore();
    }
  },
};
