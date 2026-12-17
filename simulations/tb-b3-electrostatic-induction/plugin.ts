import {
  getPixelsPerMeter,
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type ForceVectorItem,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  electrostaticInductionEngine,
  type ElectrostaticInductionParams,
  type ElectrostaticInductionState,
} from './engine.js';
import { electrostaticInductionPresets } from './presets.js';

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
  const head = Math.min(11, Math.max(6, len * 0.25));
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

function drawChargeSigns(
  ctx: CanvasRenderingContext2D,
  positions: Array<{ x: number; y: number }>,
  sign: '+' | '-',
  color: string
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = '700 14px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const p of positions) {
    ctx.fillText(sign, p.x, p.y);
  }
  ctx.restore();
}

export const electrostaticInductionPlugin: SimulationPluginV2<
  ElectrostaticInductionParams,
  ElectrostaticInductionState
> = {
  meta: {
    id: 'tb-b3-electrostatic-induction',
    title: '静电感应、验电器与静电屏蔽',
    textbookRef: '人教版 必修第三册 第九章 第1–2、4节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '实验装置',
      defaultValue: 'conductor-induction',
      options: [
        { label: '枕形导体 A/B 感应起电', value: 'conductor-induction' },
        { label: '验电器金属箔张角检验', value: 'electroscope' },
        { label: '法拉第网罩静电屏蔽', value: 'shielding' },
      ],
    },
    {
      key: 'rodChargeMicroC',
      kind: 'number',
      label: '带电棒电荷量 Q',
      unit: 'μC',
      min: -10,
      max: 10,
      step: 0.5,
      defaultValue: 6,
    },
    {
      key: 'rodDistanceM',
      kind: 'number',
      label: '带电棒距离 d',
      unit: 'm',
      min: 0.35,
      max: 2.2,
      step: 0.05,
      defaultValue: 0.75,
    },
    {
      key: 'separated',
      kind: 'boolean',
      label: '分开导体 A 与 B',
      defaultValue: false,
    },
    {
      key: 'grounded',
      kind: 'boolean',
      label: '导体接地导走远端电荷',
      defaultValue: false,
    },
    {
      key: 'shieldOn',
      kind: 'boolean',
      label: '罩上法拉第金属网罩',
      defaultValue: true,
    },
    {
      key: 'electroscopeInitMicroC',
      kind: 'number',
      label: '验电器预带电量 q₀',
      unit: 'μC',
      min: -5,
      max: 5,
      step: 0.5,
      defaultValue: 0,
    },
  ],

  presets: electrostaticInductionPresets,

  layers: [
    { id: 'charges', label: '表面感应电荷分布 (±)', defaultVisible: true },
    { id: 'field', label: '外电场与感应附加场矢量', defaultVisible: true },
    { id: 'readout', label: '电荷与场强实时读数板', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'chargeAMicroC', label: '近端 A 电荷 q_A', unit: 'μC', color: '#38bdf8' },
    { key: 'chargeBMicroC', label: '远端 B 电荷 q_B', unit: 'μC', color: '#fb7185' },
    { key: 'foilAngleDeg', label: '验电器箔片张角 θ', unit: '°', color: '#fbbf24' },
    { key: 'externalFieldKvM', label: '外场强 E_外', unit: 'kV/m', color: '#a78bfa' },
    { key: 'internalFieldKvM', label: '罩内合场强 E_内', unit: 'kV/m', color: '#4ade80' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.85, maxX: 2.8, minY: -1.35, maxY: 1.95 }),

  engine: electrostaticInductionEngine,

  getControlHandles(_state, params): ControlHandle[] {
    const rodTipX = -0.35 - params.rodDistanceM;
    return [
      {
        id: 'drag-charged-rod',
        label: `带电棒 d=${params.rodDistanceM.toFixed(2)}m`,
        position: { x: rodTipX, y: 0.25 },
        handleKind: 'point',
        color: params.rodChargeMicroC >= 0 ? '#fb7185' : '#38bdf8',
        onDrag(worldPos) {
          const nextD = clamp(Math.round((-0.35 - worldPos.x) * 20) / 20, 0.35, 2.2);
          return { rodDistanceM: nextD };
        },
      },
      {
        id: 'adjust-rod-charge',
        label: `Q=${params.rodChargeMicroC >= 0 ? '+' : ''}${params.rodChargeMicroC.toFixed(1)}μC`,
        position: { x: rodTipX - 0.55, y: 0.25 + clamp(params.rodChargeMicroC * 0.08, -0.8, 0.8) },
        origin: { x: rodTipX - 0.55, y: 0.25 },
        handleKind: 'vector',
        color: '#fbbf24',
        onDrag(worldPos) {
          const q = clamp(Math.round(((worldPos.y - 0.25) / 0.08) * 2) / 2, -10, 10);
          return { rodChargeMicroC: q };
        },
      },
    ];
  },

  getForceVectors(state): ForceVectorItem[] {
    return [
      {
        id: 'e-external',
        label: `E_外 = ${state.externalFieldKvM.toFixed(1)} kV/m`,
        origin: { x: 0.6, y: 0.35 },
        force: { x: state.externalFieldKvM * 10, y: 0 },
        color: '#a78bfa',
      },
      {
        id: 'e-induced',
        label: `E_感 = ${state.inducedFieldKvM.toFixed(1)} kV/m`,
        origin: { x: 0.6, y: 0.05 },
        force: { x: state.inducedFieldKvM * 10, y: 0 },
        color: '#38bdf8',
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    if (params.mode === 'shielding') {
      return [
        {
          id: 'shield-superposition',
          label: '静电平衡叠加条件',
          latex: '\\vec{E}_{\\text{内}} = \\vec{E}_{\\text{外}} + \\vec{E}_{\\text{感}} = 0',
          substitutedLatex: `E_{\\text{内}} = ${state.externalFieldKvM.toFixed(1)} + (${state.inducedFieldKvM.toFixed(1)}) = ${state.internalFieldKvM.toFixed(2)}\\,\\text{kV/m}`,
        },
        {
          id: 'point-field',
          label: '带电体外部场强标度',
          latex: 'E_{\\text{外}} = k\\frac{Q}{d^2}',
          substitutedLatex: `E_{\\text{外}} = ${state.externalFieldKvM.toFixed(1)}\\,\\text{kV/m}\\quad (d=${params.rodDistanceM.toFixed(2)}\\,\\text{m})`,
        },
      ];
    }
    return [
      {
        id: 'charge-conservation',
        label: '感应起电电荷守恒',
        latex: 'q_A + q_B = q_{\\text{总}}',
        substitutedLatex: `q_A(${state.chargeAMicroC.toFixed(2)}) + q_B(${state.chargeBMicroC.toFixed(2)}) = ${state.netChargeMicroC.toFixed(2)}\\,\\mu\\text{C}`,
      },
      {
        id: 'electroscope-foil',
        label: '验电器金箔偏转',
        latex: 'q_{\\text{箔}} = q_0 + q_{\\text{感}},\\quad \\theta \\uparrow \\text{随} |q_{\\text{箔}}| \\uparrow',
        substitutedLatex: `q_{\\text{箔}} = ${state.foilChargeMicroC.toFixed(2)}\\,\\mu\\text{C},\\quad \\theta = ${state.foilAngleDeg.toFixed(1)}^\\circ`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    const rodTipX = -0.35 - params.rodDistanceM;
    return {
      width: 800,
      height: 520,
      viewBox: { minX: -3.2, maxX: 2.8, minY: -1.8, maxY: 2.0 },
      title: '静电感应与静电屏蔽示意图',
      primitives: [
        { kind: 'rect', x: rodTipX - 1.1, y: 0.05, width: 1.1, height: 0.4, hatch: true },
        { kind: 'rect', x: -0.25, y: -0.1, width: 1.9, height: 0.7 },
        {
          kind: 'arrow',
          x1: rodTipX + 0.1,
          y1: 0.25,
          x2: -0.35,
          y2: 0.25,
          label: `E_外=${state.externalFieldKvM.toFixed(1)} kV/m`,
        },
        {
          kind: 'text',
          x: 0.7,
          y: 1.25,
          text: `qA=${state.chargeAMicroC.toFixed(2)}μC | qB=${state.chargeBMicroC.toFixed(2)}μC | E内=${state.internalFieldKvM.toFixed(2)}kV/m`,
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
    const posCol = isPaper ? '#dc2626' : '#fb7185';
    const negCol = isPaper ? '#0284c7' : '#38bdf8';
    const metalFill = isPaper ? '#e2e8f0' : 'rgba(148,163,184,0.22)';
    const metalStroke = isPaper ? '#334155' : '#94a3b8';

    // 桌面参考线
    const deskL = worldToScreen(-3.0, -1.25, viewport);
    const deskR = worldToScreen(2.7, -1.25, viewport);
    ctx.save();
    ctx.strokeStyle = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(deskL.x, deskL.y);
    ctx.lineTo(deskR.x, deskR.y);
    ctx.stroke();
    ctx.restore();

    // 1. 左侧可拖拽带电棒
    const rodTipX = -0.35 - params.rodDistanceM;
    const rodTL = worldToScreen(rodTipX - 1.15, 0.43, viewport);
    const rodBR = worldToScreen(rodTipX, 0.07, viewport);
    const rodCol = params.rodChargeMicroC >= 0 ? posCol : negCol;
    ctx.save();
    ctx.fillStyle = isPaper ? 'rgba(251,113,133,0.16)' : 'rgba(251,113,133,0.22)';
    if (params.rodChargeMicroC < 0) {
      ctx.fillStyle = isPaper ? 'rgba(56,189,248,0.16)' : 'rgba(56,189,248,0.22)';
    }
    ctx.strokeStyle = rodCol;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(rodTL.x, rodTL.y, rodBR.x - rodTL.x, rodBR.y - rodTL.y, 12);
    ctx.fill();
    ctx.stroke();
    const rodCount = Math.min(6, Math.max(1, Math.round(Math.abs(params.rodChargeMicroC) * 0.6)));
    const rodSigns: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < rodCount; i++) {
      const frac = (i + 0.5) / rodCount;
      rodSigns.push({
        x: rodTL.x + (rodBR.x - rodTL.x) * frac,
        y: (rodTL.y + rodBR.y) / 2,
      });
    }
    if (Math.abs(params.rodChargeMicroC) > 0.1) {
      drawChargeSigns(ctx, rodSigns, params.rodChargeMicroC >= 0 ? '+' : '-', rodCol);
    }
    ctx.fillStyle = ink;
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`带电棒 Q=${params.rodChargeMicroC >= 0 ? '+' : ''}${params.rodChargeMicroC.toFixed(1)} μC`, (rodTL.x + rodBR.x) / 2, rodTL.y - 12);
    ctx.restore();

    // 2. 主体实验装置
    if (params.mode === 'conductor-induction') {
      const sepGap = params.separated ? 0.45 : 0;
      const aLeft = -0.25;
      const aRight = 0.65;
      const bLeft = 0.65 + sepGap;
      const bRight = 1.55 + sepGap;

      for (const [label, x1, x2, qVal] of [
        ['导体 A', aLeft, aRight, state.chargeAMicroC],
        ['导体 B', bLeft, bRight, state.chargeBMicroC],
      ] as const) {
        const pTL = worldToScreen(x1, 0.58, viewport);
        const pBR = worldToScreen(x2, -0.08, viewport);
        const standTop = worldToScreen((x1 + x2) / 2, -0.08, viewport);
        const standBot = worldToScreen((x1 + x2) / 2, -1.25, viewport);

        ctx.save();
        // 绝缘支架
        ctx.strokeStyle = muted;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(standTop.x, standTop.y);
        ctx.lineTo(standBot.x, standBot.y);
        ctx.stroke();

        // 导体机身
        ctx.fillStyle = metalFill;
        ctx.strokeStyle = metalStroke;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y, 18);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = ink;
        ctx.font = '700 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${label} (${qVal >= 0 ? '+' : ''}${qVal.toFixed(2)} μC)`, (pTL.x + pBR.x) / 2, pTL.y - 12);

        if (activeLayers.has('charges') && Math.abs(qVal) > 0.12) {
          const cnt = Math.min(6, Math.max(1, Math.round(Math.abs(qVal) * 1.4)));
          const pts: Array<{ x: number; y: number }> = [];
          const sideX = label === '导体 A' ? pTL.x + 18 : pBR.x - 18;
          for (let i = 0; i < cnt; i++) {
            const yy = pTL.y + 14 + ((pBR.y - pTL.y - 28) * (i + 0.5)) / cnt;
            pts.push({ x: sideX, y: yy });
          }
          drawChargeSigns(ctx, pts, qVal >= 0 ? '+' : '-', qVal >= 0 ? posCol : negCol);
        }
        ctx.restore();
      }

      // 接地线符号
      if (params.grounded) {
        const gStart = worldToScreen(bRight, 0.25, viewport);
        const gCorner = worldToScreen(bRight + 0.45, 0.25, viewport);
        const gBot = worldToScreen(bRight + 0.45, -1.15, viewport);
        ctx.save();
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(gStart.x, gStart.y);
        ctx.lineTo(gCorner.x, gCorner.y);
        ctx.lineTo(gBot.x, gBot.y);
        ctx.stroke();
        for (let k = 0; k < 3; k++) {
          const w = 16 - k * 5;
          const yy = gBot.y + k * 5;
          ctx.beginPath();
          ctx.moveTo(gBot.x - w, yy);
          ctx.lineTo(gBot.x + w, yy);
          ctx.stroke();
        }
        ctx.fillStyle = '#10b981';
        ctx.font = '600 11px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('已接地（大地为远端）', gCorner.x + 6, gCorner.y - 8);
        ctx.restore();
      }
    } else if (params.mode === 'electroscope') {
      const cx = 0.65;
      const knob = worldToScreen(cx, 0.78, viewport);
      const pivot = worldToScreen(cx, -0.05, viewport);
      const caseCenter = worldToScreen(cx, -0.35, viewport);
      const caseR = Math.max(46, 0.72 * ppm);

      ctx.save();
      // 外壳圆环
      ctx.strokeStyle = metalStroke;
      ctx.fillStyle = isPaper ? 'rgba(241,245,249,0.75)' : 'rgba(15,23,42,0.55)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(caseCenter.x, caseCenter.y, caseR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 金属杆与金属球
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(knob.x, knob.y);
      ctx.lineTo(pivot.x, pivot.y);
      ctx.stroke();

      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(knob.x, knob.y, Math.max(12, 0.16 * ppm), 0, Math.PI * 2);
      ctx.fill();

      // 两片金箔
      const rad = (state.foilAngleDeg * Math.PI) / 180;
      const foilLen = Math.max(36, 0.52 * ppm);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(pivot.x, pivot.y);
      ctx.lineTo(pivot.x - Math.sin(rad) * foilLen, pivot.y + Math.cos(rad) * foilLen);
      ctx.moveTo(pivot.x, pivot.y);
      ctx.lineTo(pivot.x + Math.sin(rad) * foilLen, pivot.y + Math.cos(rad) * foilLen);
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`金箔张角 θ = ${state.foilAngleDeg.toFixed(1)}°`, caseCenter.x, caseCenter.y + caseR + 20);
      ctx.restore();
    } else {
      // 静电屏蔽：法拉第金属网罩 + 内部小验电器
      const cx = 0.75;
      const cageTL = worldToScreen(cx - 0.85, 0.95, viewport);
      const cageBR = worldToScreen(cx + 0.85, -1.05, viewport);

      ctx.save();
      if (params.shieldOn) {
        ctx.fillStyle = isPaper ? 'rgba(148,163,184,0.16)' : 'rgba(56,189,248,0.08)';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.roundRect(cageTL.x, cageTL.y, cageBR.x - cageTL.x, cageBR.y - cageTL.y, 16);
        ctx.fill();
        ctx.stroke();

        // 金属网格纹理
        ctx.strokeStyle = isPaper ? 'rgba(2,132,199,0.22)' : 'rgba(56,189,248,0.22)';
        ctx.lineWidth = 1;
        for (let i = 1; i < 6; i++) {
          const x = cageTL.x + ((cageBR.x - cageTL.x) * i) / 6;
          ctx.beginPath();
          ctx.moveTo(x, cageTL.y);
          ctx.lineTo(x, cageBR.y);
          ctx.stroke();
        }
        // 网罩外表面左右感应电荷
        if (activeLayers.has('charges') && Math.abs(params.rodChargeMicroC) > 0.1) {
          const leftSign = params.rodChargeMicroC >= 0 ? '-' : '+';
          const rightSign = params.rodChargeMicroC >= 0 ? '+' : '-';
          const ptsL: Array<{ x: number; y: number }> = [];
          const ptsR: Array<{ x: number; y: number }> = [];
          for (let i = 1; i <= 4; i++) {
            const yy = cageTL.y + ((cageBR.y - cageTL.y) * i) / 5;
            ptsL.push({ x: cageTL.x - 10, y: yy });
            ptsR.push({ x: cageBR.x + 10, y: yy });
          }
          drawChargeSigns(ctx, ptsL, leftSign, leftSign === '+' ? posCol : negCol);
          drawChargeSigns(ctx, ptsR, rightSign, rightSign === '+' ? posCol : negCol);
        }
      }

      // 罩内场强检验指示器
      const cPt = worldToScreen(cx, 0.0, viewport);
      ctx.fillStyle = params.shieldOn ? '#4ade80' : '#fbbf24';
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        params.shieldOn ? '金属网罩已开启：罩内 E_内 ≈ 0' : '无网罩保护：外场直接穿透内部',
        cPt.x,
        cageTL.y - 16
      );
      ctx.fillStyle = ink;
      ctx.font = '600 12px ui-monospace, monospace';
      ctx.fillText(`E_外 = ${state.externalFieldKvM.toFixed(1)} kV/m`, cPt.x, cPt.y - 26);
      ctx.fillText(`E_感 = ${state.inducedFieldKvM.toFixed(1)} kV/m`, cPt.x, cPt.y);
      ctx.fillStyle = params.shieldOn ? '#22c55e' : '#ef4444';
      ctx.fillText(`E_内 = ${state.internalFieldKvM.toFixed(2)} kV/m`, cPt.x, cPt.y + 26);
      ctx.restore();
    }

    // 3. 电场箭头
    if (activeLayers.has('field') && Math.abs(state.externalFieldKvM) > 0.5) {
      const dir = Math.sign(state.externalFieldKvM);
      const p1 = worldToScreen(0.25, 1.32, viewport);
      const lenPx = clamp(Math.abs(state.externalFieldKvM) * 1.4, 24, 90);
      drawArrow(ctx, p1.x, p1.y, p1.x + dir * lenPx, p1.y, '#a78bfa', 2.8);
      ctx.save();
      ctx.fillStyle = isPaper ? '#6d28d9' : '#c4b5fd';
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`E_外 = ${state.externalFieldKvM.toFixed(1)} kV/m`, p1.x + dir * lenPx * 0.5, p1.y - 10);
      ctx.restore();
    }

    // 4. 顶部知识提示卡片（世界坐标）
    if (activeLayers.has('readout')) {
      const cardTL = worldToScreen(-2.6, 1.85, viewport);
      const cardBR = worldToScreen(2.3, 1.42, viewport);
      ctx.save();
      ctx.fillStyle = isPaper ? 'rgba(241,245,249,0.92)' : 'rgba(15,23,42,0.72)';
      ctx.strokeStyle = isPaper ? '#cbd5e1' : 'rgba(148,163,184,0.3)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(cardTL.x, cardTL.y, cardBR.x - cardTL.x, cardBR.y - cardTL.y, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ink;
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const hint =
        params.mode === 'conductor-induction'
          ? '规律：近端感应异种电荷、远端感应同种电荷；接地时大地成新远端，仅留近端电荷'
          : params.mode === 'electroscope'
            ? '规律：同种电荷排斥使张角增大，异种电荷先中和使张角减小甚至闭合后再张开'
            : '规律：静电平衡导体内部场强处处为零（E_外 + E_感 = 0），电荷仅分布于外表面';
      ctx.fillText(hint, (cardTL.x + cardBR.x) / 2, (cardTL.y + cardBR.y) / 2);
      ctx.restore();
    }
  },
};
