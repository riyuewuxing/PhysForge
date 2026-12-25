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

  classroomStatic: () => true,

  defaultView: createSafeDefaultView({ minX: -2.85, maxX: 2.8, minY: -1.35, maxY: 1.95 }),

  engine: electrostaticInductionEngine,

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    if (params.mode === 'electroscope') {
      return [
        {
          id: 'induction-controls',
          label: `验电器初电 q₀=${params.electroscopeInitMicroC.toFixed(1)}μC`,
          keys: ['electroscopeInitMicroC', 'rodChargeMicroC'],
          position: { x: 1.55, y: 1.45 },
          requiredLayer: 'charges',
        },
      ];
    }
    if (params.mode === 'shielding') {
      return [
        {
          id: 'induction-controls',
          label: `法拉第网罩：${params.shieldOn ? '已罩上' : '已移开'}`,
          keys: ['shieldOn', 'rodChargeMicroC'],
          position: { x: 1.55, y: 1.45 },
          requiredLayer: 'charges',
        },
      ];
    }
    return [
      {
        id: 'induction-controls',
        label: `${params.separated ? '已分开A/B' : '接触中'} · ${params.grounded ? '已接地' : '未接地'}`,
        keys: ['separated', 'grounded'],
        position: { x: 1.55, y: 1.45 },
        requiredLayer: 'charges',
      },
    ];
  },

  getControlHandles(_state, params): ControlHandle[] {
    const rodTipX = -0.35 - params.rodDistanceM;
    const qY = 0.25 + clamp(params.rodChargeMicroC * 0.08, -0.8, 0.8);
    return [
      {
        id: 'drag-charged-rod',
        label: `左右拖带电棒调距离 d = ${params.rodDistanceM.toFixed(2)} m`,
        position: { x: rodTipX, y: 0.25 },
        hitSegment: { from: { x: rodTipX - 0.72, y: 0.25 }, to: { x: rodTipX, y: 0.25 } },
        nearestAnchorGroup: 'charged-rod',
        showLabelWhenIdle: false,
        handleKind: 'point',
        color: params.rodChargeMicroC >= 0 ? '#fb7185' : '#38bdf8',
        onDrag(worldPos) {
          const nextD = clamp(Math.round((-0.35 - worldPos.x) * 20) / 20, 0.35, 2.2);
          return { rodDistanceM: nextD };
        },
      },
      {
        id: 'adjust-rod-charge',
        label: `上下拖电量矢量调 Q = ${params.rodChargeMicroC >= 0 ? '+' : ''}${params.rodChargeMicroC.toFixed(1)} μC`,
        position: { x: rodTipX - 0.55, y: qY },
        origin: { x: rodTipX - 0.55, y: 0.25 },
        hitSegment: {
          from: { x: rodTipX - 0.55, y: Math.min(0.25, qY) },
          to: { x: rodTipX - 0.55, y: Math.max(0.25, qY) },
        },
        nearestAnchorGroup: 'charged-rod',
        showLabelWhenIdle: false,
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
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const accentPurple = isPaper ? '#6d28d9' : '#a78bfa';

    // 实验室防静电绝缘操作桌面
    const deskL = worldToScreen(-3.05, -1.26, viewport);
    const deskR = worldToScreen(2.75, -1.26, viewport);
    drawLabTrack(ctx, deskL.x, deskL.y, deskR.x, 10, isPaper, false);

    // 1. 左侧可拖拽带电棒（橡胶绝缘手柄 + 金属/有机玻璃带电段 + 发光电荷标识）
    const rodTipX = -0.35 - params.rodDistanceM;
    const rodTL = worldToScreen(rodTipX - 1.18, 0.44, viewport);
    const rodBR = worldToScreen(rodTipX, 0.06, viewport);
    const rodW = rodBR.x - rodTL.x;
    const rodH = rodBR.y - rodTL.y;
    const isPos = params.rodChargeMicroC >= 0;
    const rodCol = isPos ? posCol : negCol;

    ctx.save();
    // 黑色橡胶绝缘手柄段
    const gripW = Math.max(24, rodW * 0.28);
    ctx.fillStyle = isPaper ? '#334155' : '#1e293b';
    ctx.strokeStyle = isPaper ? '#0f172a' : '#64748b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(rodTL.x - gripW * 0.6, rodTL.y + 3, gripW, rodH - 6, [8, 2, 2, 8]);
    ctx.fill();
    ctx.stroke();

    // 立体带电棒本体
    const rodGrad = ctx.createLinearGradient(0, rodTL.y, 0, rodBR.y);
    if (isPos) {
      rodGrad.addColorStop(0, isPaper ? '#fecdd3' : '#fb7185');
      rodGrad.addColorStop(0.5, isPaper ? '#f43f5e' : '#be123c');
      rodGrad.addColorStop(1, isPaper ? '#9f1239' : '#4c0519');
    } else {
      rodGrad.addColorStop(0, isPaper ? '#bae6fd' : '#38bdf8');
      rodGrad.addColorStop(0.5, isPaper ? '#0284c7' : '#0369a1');
      rodGrad.addColorStop(1, isPaper ? '#075985' : '#082f49');
    }
    ctx.fillStyle = rodGrad;
    ctx.strokeStyle = rodCol;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(rodTL.x + gripW * 0.25, rodTL.y, rodW - gripW * 0.25, rodH, [4, 14, 14, 4]);
    ctx.fill();
    ctx.stroke();
    // 棒顶高光条
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    ctx.fillRect(rodTL.x + gripW * 0.35, rodTL.y + 4, Math.max(10, rodW - gripW * 0.5), 3);

    const rodCount = Math.min(6, Math.max(1, Math.round(Math.abs(params.rodChargeMicroC) * 0.6)));
    const rodSigns: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < rodCount; i++) {
      const frac = (i + 0.5) / rodCount;
      rodSigns.push({
        x: rodTL.x + gripW * 0.35 + (rodW - gripW * 0.45) * frac,
        y: (rodTL.y + rodBR.y) / 2,
      });
    }
    if (Math.abs(params.rodChargeMicroC) > 0.1) {
      drawChargeSigns(ctx, rodSigns, isPos ? '+' : '-', '#ffffff');
    }
    ctx.fillStyle = rodCol;
    ctx.font = labFont(11.5, viewport, 700, true);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`带电棒 Q=${isPos ? '+' : ''}${params.rodChargeMicroC.toFixed(1)} μC`, (rodTL.x + rodBR.x) / 2, rodTL.y - 8);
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
        const standBot = worldToScreen((x1 + x2) / 2, -1.26, viewport);

        ctx.save();
        // 绝缘玻璃立柱与铸铁圆盘底座
        const postGrad = ctx.createLinearGradient(standTop.x - 4, 0, standTop.x + 4, 0);
        postGrad.addColorStop(0, '#475569');
        postGrad.addColorStop(0.5, '#cbd5e1');
        postGrad.addColorStop(1, '#334155');
        ctx.fillStyle = postGrad;
        ctx.fillRect(standTop.x - 4, standTop.y, 8, standBot.y - standTop.y - 4);
        ctx.fillStyle = isPaper ? '#475569' : '#334155';
        ctx.beginPath();
        ctx.roundRect(standBot.x - 24, standBot.y - 10, 48, 8, 3);
        ctx.fill();

        // 立体拉丝镀铬金属枕形导体机身
        const mGrad = ctx.createLinearGradient(0, pTL.y, 0, pBR.y);
        if (isPaper) {
          mGrad.addColorStop(0, '#f8fafc');
          mGrad.addColorStop(0.35, '#e2e8f0');
          mGrad.addColorStop(0.75, '#cbd5e1');
          mGrad.addColorStop(1, '#94a3b8');
        } else {
          mGrad.addColorStop(0, '#64748b');
          mGrad.addColorStop(0.3, '#cbd5e1');
          mGrad.addColorStop(0.65, '#475569');
          mGrad.addColorStop(1, '#1e293b');
        }
        ctx.fillStyle = mGrad;
        ctx.strokeStyle = isPaper ? '#334155' : '#94a3b8';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y, 24);
        ctx.fill();
        ctx.stroke();

        // 顶部镜面反光带
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.roundRect(pTL.x + 14, pTL.y + 5, Math.max(12, pBR.x - pTL.x - 28), 5, 3);
        ctx.fill();

        ctx.fillStyle = ink;
        ctx.font = labFont(11.5, viewport, 700, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`${label} (${qVal >= 0 ? '+' : ''}${qVal.toFixed(2)} μC)`, (pTL.x + pBR.x) / 2, pTL.y - 8);

        if (activeLayers.has('charges') && Math.abs(qVal) > 0.12) {
          const cnt = Math.min(6, Math.max(1, Math.round(Math.abs(qVal) * 1.4)));
          const pts: Array<{ x: number; y: number }> = [];
          const sideX = label === '导体 A' ? pTL.x + 16 : pBR.x - 16;
          for (let i = 0; i < cnt; i++) {
            const yy = pTL.y + 16 + ((pBR.y - pTL.y - 32) * (i + 0.5)) / cnt;
            pts.push({ x: sideX, y: yy });
          }
          drawChargeSigns(ctx, pts, qVal >= 0 ? '+' : '-', qVal >= 0 ? posCol : negCol);
        }
        ctx.restore();
      }

      // 接地线与接地标准符号
      if (params.grounded) {
        const gStart = worldToScreen(bRight, 0.25, viewport);
        const gCorner = worldToScreen(bRight + 0.45, 0.25, viewport);
        const gBot = worldToScreen(bRight + 0.45, -1.16, viewport);
        ctx.save();
        ctx.strokeStyle = accentGreen;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(gStart.x, gStart.y);
        ctx.lineTo(gCorner.x, gCorner.y);
        ctx.lineTo(gBot.x, gBot.y);
        ctx.stroke();
        for (let k = 0; k < 3; k++) {
          const w = 18 - k * 5.5;
          const yy = gBot.y + k * 5;
          ctx.beginPath();
          ctx.moveTo(gBot.x - w, yy);
          ctx.lineTo(gBot.x + w, yy);
          ctx.stroke();
        }
        ctx.fillStyle = accentGreen;
        ctx.font = labFont(11, viewport, 700, false);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText('接地导走远端电荷', gCorner.x + 6, gCorner.y - 6);
        ctx.restore();
      }
    } else if (params.mode === 'electroscope') {
      // 经典实验室玻璃壳金属箔验电器（黄铜金属球 + 橡胶绝缘塞 + 玻璃观测窗刻度弧 + 双片立体金箔）
      const cx = 0.65;
      const knob = worldToScreen(cx, 0.84, viewport);
      const pivot = worldToScreen(cx, -0.05, viewport);
      const caseCenter = worldToScreen(cx, -0.35, viewport);
      const caseR = Math.max(52, 0.74 * ppm);

      ctx.save();
      // 底座支脚
      ctx.fillStyle = isPaper ? '#475569' : '#334155';
      ctx.beginPath();
      ctx.roundRect(caseCenter.x - caseR * 0.72, caseCenter.y + caseR - 2, caseR * 1.44, 14, 4);
      ctx.fill();

      // 玻璃圆筒外壳（带金属外圈与镜面反光弧）
      const caseGrad = ctx.createRadialGradient(caseCenter.x - caseR * 0.3, caseCenter.y - caseR * 0.3, 6, caseCenter.x, caseCenter.y, caseR);
      caseGrad.addColorStop(0, isPaper ? 'rgba(255,255,255,0.9)' : 'rgba(51,65,85,0.45)');
      caseGrad.addColorStop(1, isPaper ? 'rgba(226,232,240,0.8)' : 'rgba(15,23,42,0.78)');
      ctx.fillStyle = caseGrad;
      ctx.strokeStyle = isPaper ? '#475569' : '#94a3b8';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(caseCenter.x, caseCenter.y, caseR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 内部角度观测刻度弧
      ctx.strokeStyle = isPaper ? 'rgba(100,116,139,0.45)' : 'rgba(148,163,184,0.35)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(pivot.x, pivot.y, caseR * 0.74, Math.PI * 0.18, Math.PI * 0.82);
      ctx.stroke();

      // 顶部黑色橡胶绝缘塞
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(caseCenter.x - 14, caseCenter.y - caseR - 8, 28, 16, 4);
      ctx.fill();
      ctx.stroke();

      // 黄铜金属导杆与高光顶球
      const stemGrad = ctx.createLinearGradient(knob.x - 4, 0, knob.x + 4, 0);
      stemGrad.addColorStop(0, '#92400e');
      stemGrad.addColorStop(0.5, '#fde68a');
      stemGrad.addColorStop(1, '#78350f');
      ctx.fillStyle = stemGrad;
      ctx.fillRect(knob.x - 3.5, knob.y, 7, pivot.y - knob.y);

      const knobR = Math.max(14, 0.17 * ppm);
      const knobGrad = ctx.createRadialGradient(knob.x - knobR * 0.35, knob.y - knobR * 0.35, 2, knob.x, knob.y, knobR);
      knobGrad.addColorStop(0, '#fefce8');
      knobGrad.addColorStop(0.45, '#fbbf24');
      knobGrad.addColorStop(1, '#92400e');
      ctx.fillStyle = knobGrad;
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(knob.x, knob.y, knobR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 两片立体高光金箔
      const rad = (state.foilAngleDeg * Math.PI) / 180;
      const foilLen = Math.max(40, 0.54 * ppm);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pivot.x, pivot.y);
      ctx.lineTo(pivot.x - Math.sin(rad) * foilLen, pivot.y + Math.cos(rad) * foilLen);
      ctx.moveTo(pivot.x, pivot.y);
      ctx.lineTo(pivot.x + Math.sin(rad) * foilLen, pivot.y + Math.cos(rad) * foilLen);
      ctx.stroke();

      ctx.fillStyle = accentAmber;
      ctx.font = labFont(12.5, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(`金箔张角 θ = ${state.foilAngleDeg.toFixed(1)}°`, caseCenter.x, caseCenter.y + caseR + 18);
      ctx.restore();
    } else {
      // 静电屏蔽：法拉第金属网格屏蔽笼 + 罩内三行 OLED 场强实测仪
      const cx = 0.78;
      const cageTL = worldToScreen(cx - 0.92, 0.96, viewport);
      const cageBR = worldToScreen(cx + 0.92, -1.08, viewport);
      const cw = cageBR.x - cageTL.x;
      const ch = cageBR.y - cageTL.y;

      ctx.save();
      if (params.shieldOn) {
        ctx.fillStyle = isPaper ? 'rgba(14,165,233,0.08)' : 'rgba(14,165,233,0.1)';
        ctx.strokeStyle = negCol;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(cageTL.x, cageTL.y, cw, ch, 14);
        ctx.fill();
        ctx.stroke();

        // 法拉第双层交叉细金属网格纹理
        ctx.strokeStyle = isPaper ? 'rgba(2,132,199,0.22)' : 'rgba(56,189,248,0.2)';
        ctx.lineWidth = 1.1;
        for (let i = 1; i < 7; i++) {
          const x = cageTL.x + (cw * i) / 7;
          ctx.beginPath();
          ctx.moveTo(x, cageTL.y + 4);
          ctx.lineTo(x, cageBR.y - 4);
          ctx.stroke();
        }
        for (let j = 1; j < 7; j++) {
          const y = cageTL.y + (ch * j) / 7;
          ctx.beginPath();
          ctx.moveTo(cageTL.x + 4, y);
          ctx.lineTo(cageBR.x - 4, y);
          ctx.stroke();
        }

        if (activeLayers.has('charges') && Math.abs(params.rodChargeMicroC) > 0.1) {
          const leftSign = isPos ? '-' : '+';
          const rightSign = isPos ? '+' : '-';
          const ptsL: Array<{ x: number; y: number }> = [];
          const ptsR: Array<{ x: number; y: number }> = [];
          for (let i = 1; i <= 4; i++) {
            const yy = cageTL.y + (ch * i) / 5;
            ptsL.push({ x: cageTL.x - 11, y: yy });
            ptsR.push({ x: cageBR.x + 11, y: yy });
          }
          drawChargeSigns(ctx, ptsL, leftSign, leftSign === '+' ? posCol : negCol);
          drawChargeSigns(ctx, ptsR, rightSign, rightSign === '+' ? posCol : negCol);
        }
      }

      // 罩内嵌入式场强数字检验屏
      const cPt = worldToScreen(cx, -0.05, viewport);
      ctx.fillStyle = params.shieldOn ? accentGreen : accentAmber;
      ctx.font = labFont(12, viewport, 700, false);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(
        params.shieldOn ? '● 法拉第金属网罩生效：E_内 ≡ 0' : '▲ 无网罩保护：外场直接穿透内部',
        cPt.x,
        cageTL.y - 10
      );

      const oledW = Math.max(166, cw * 0.72);
      const oledH = 82;
      ctx.fillStyle = isPaper ? 'rgba(248,250,252,0.96)' : '#07101e';
      ctx.strokeStyle = params.shieldOn ? accentGreen : posCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(cPt.x - oledW * 0.5, cPt.y - oledH * 0.5, oledW, oledH, 8);
      ctx.fill();
      ctx.stroke();

      ctx.font = labFont(11.5, viewport, 700, true);
      ctx.textBaseline = 'middle';
      ctx.fillStyle = accentPurple;
      ctx.fillText(`E_外 = ${state.externalFieldKvM.toFixed(1)} kV/m`, cPt.x, cPt.y - 24);
      ctx.fillStyle = negCol;
      ctx.fillText(`E_感 = ${state.inducedFieldKvM.toFixed(1)} kV/m`, cPt.x, cPt.y);
      ctx.fillStyle = params.shieldOn ? accentGreen : posCol;
      ctx.fillText(`E_内 = ${state.internalFieldKvM.toFixed(2)} kV/m`, cPt.x, cPt.y + 24);
      ctx.restore();
    }

    // 3. 清晰带胶囊标签的外电场矢量
    if (activeLayers.has('field') && Math.abs(state.externalFieldKvM) > 0.5) {
      const dir = Math.sign(state.externalFieldKvM);
      const p1 = worldToScreen(0.25, 1.24, viewport);
      const lenPx = clamp(Math.abs(state.externalFieldKvM) * 1.4, 34, 96);
      drawCrispVector(
        ctx,
        p1.x,
        p1.y,
        p1.x + dir * lenPx,
        p1.y,
        accentPurple,
        `E_外=${state.externalFieldKvM.toFixed(1)}kV/m`,
        isPaper,
        viewport,
        -16
      );
    }

    // 4. 顶部高对比规律横幅
    if (activeLayers.has('readout')) {
      const cardTL = worldToScreen(-2.72, 1.88, viewport);
      const cardBR = worldToScreen(2.42, 1.44, viewport);
      const hint =
        params.mode === 'conductor-induction'
          ? '感应起电规律：近端异种电荷、远端同种电荷；接地时大地成新远端，仅留近端电荷'
          : params.mode === 'electroscope'
            ? '验电器规律：同种电荷排斥张角增大，异种电荷先中和闭合再反向张开'
            : '静电屏蔽规律：静电平衡导体内部场强处处为零（E_外 + E_感 = 0），净电荷只分布外表面';
      drawInstrumentPanel(
        ctx,
        cardTL.x,
        cardTL.y,
        cardBR.x - cardTL.x,
        Math.max(28, cardBR.y - cardTL.y),
        hint,
        isPaper,
        viewport
      );
    }
  },
};
export default electrostaticInductionPlugin;
