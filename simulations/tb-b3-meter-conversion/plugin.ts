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
  meterConversionEngine,
  type MeterConversionParams,
  type MeterConversionState,
} from './engine.js';
import { meterConversionPresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const meterConversionPlugin: SimulationPluginV2<MeterConversionParams, MeterConversionState> = {
  meta: {
    id: 'tb-b3-meter-conversion',
    title: '表头改装电流表、电压表与欧姆表',
    textbookRef: '人教版 必修第三册 第十一章 第4节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '改装类型',
      defaultValue: 'ammeter',
      options: [
        { label: '并联小电阻 → 电流表', value: 'ammeter' },
        { label: '串联大电阻 → 电压表', value: 'voltmeter' },
        { label: '串联电源+调零电阻 → 欧姆表', value: 'ohmmeter' },
      ],
    },
    {
      key: 'igMicroA',
      kind: 'number',
      label: '表头满偏电流 I_g',
      unit: 'μA',
      min: 100,
      max: 1000,
      step: 50,
      defaultValue: 500,
    },
    {
      key: 'rgOhm',
      kind: 'number',
      label: '表头内阻 R_g',
      unit: 'Ω',
      min: 50,
      max: 500,
      step: 25,
      defaultValue: 200,
    },
    {
      key: 'targetRange',
      kind: 'number',
      label: '量程(mA/V)或电源E(V)',
      unit: '',
      min: 1,
      max: 30,
      step: 0.5,
      defaultValue: 10,
    },
    {
      key: 'measuredInput',
      kind: 'number',
      label: '待测输入(mA / V / kΩ)',
      unit: '',
      min: 0,
      max: 25,
      step: 0.2,
      defaultValue: 6,
    },
  ],

  presets: meterConversionPresets,

  layers: [
    { id: 'dial', label: '表盘双刻度与指针', defaultVisible: true },
    { id: 'circuit', label: '内部改装等效电路', defaultVisible: true },
    { id: 'specs', label: '分流/分压定量数据', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'meterCurrentMicroA', label: '表头电流 I_g实', unit: 'μA', color: '#38bdf8' },
    { key: 'deflectionRatio', label: '偏转比 I/I_g', unit: '', color: '#fbbf24' },
    { key: 'addedResistorOhm', label: '改装电阻 R', unit: 'Ω', color: '#4ade80' },
    { key: 'equivalentROhm', label: '整表内阻 R_eq', unit: 'Ω', color: '#a78bfa' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.77, maxX: 2.77, minY: -1.79, maxY: 1.67 }),

  engine: meterConversionEngine,

  getControlHandles(_state, params): ControlHandle[] {
    const maxInput = params.mode === 'ohmmeter' ? 20 : Math.max(1, params.targetRange);
    const frac = clamp(params.measuredInput / maxInput, 0, 1);
    const x = -1.6 + frac * 3.2;
    const unit = params.mode === 'ammeter' ? 'mA' : params.mode === 'voltmeter' ? 'V' : 'kΩ';
    return [
      {
        id: 'slide-measured-input',
        label: `输入 ${params.measuredInput.toFixed(1)} ${unit}`,
        position: { x, y: -1.48 },
        origin: { x: -1.6, y: -1.48 },
        handleKind: 'point',
        color: '#38bdf8',
        onDrag(worldPos) {
          const nextFrac = clamp((worldPos.x + 1.6) / 3.2, 0, 1);
          const nextVal = Math.round(nextFrac * maxInput * 10) / 10;
          return { measuredInput: clamp(nextVal, 0, 25) };
        },
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    if (params.mode === 'ammeter') {
      return [
        {
          id: 'ammeter-shunt',
          label: '电流表并联分流电阻',
          latex: 'R_{\\text{分}} = \\frac{I_g R_g}{I - I_g}',
          substitutedLatex: `R_{\\text{分}} = ${state.addedResistorOhm.toFixed(2)}\\,\\Omega,\\quad I_{\\text{表头}} = ${state.meterCurrentMicroA.toFixed(0)}\\,\\mu\\text{A}`,
        },
        {
          id: 'ammeter-ratio',
          label: '总电流分流关系',
          latex: 'I = I_{\\text{表头}} + I_{\\text{分}}',
          substitutedLatex: `${params.measuredInput.toFixed(2)}\\,\\text{mA} = ${(state.meterCurrentMicroA / 1000).toFixed(3)} + ${state.branchValue.toFixed(3)}\\,\\text{mA}`,
        },
      ];
    }
    if (params.mode === 'voltmeter') {
      return [
        {
          id: 'voltmeter-series',
          label: '电压表串联分压电阻',
          latex: 'R_{\\text{串}} = \\frac{U}{I_g} - R_g',
          substitutedLatex: `R_{\\text{串}} = ${state.addedResistorOhm.toFixed(0)}\\,\\Omega,\\quad R_V = ${state.equivalentROhm.toFixed(0)}\\,\\Omega`,
        },
        {
          id: 'voltmeter-div',
          label: '表头与分压电阻压降',
          latex: 'U = U_g + U_{\\text{串}}',
          substitutedLatex: `${params.measuredInput.toFixed(2)}\\,\\text{V} = ${(state.meterCurrentMicroA * 1e-6 * params.rgOhm).toFixed(3)} + ${state.branchValue.toFixed(3)}\\,\\text{V}`,
        },
      ];
    }
    return [
      {
        id: 'ohmmeter-law',
        label: '欧姆表闭合电路电流',
        latex: 'I = \\frac{E}{R_{\\text{中}} + R_x},\\quad R_{\\text{中}} = \\frac{E}{I_g}',
        substitutedLatex: `R_{\\text{中}} = ${(state.equivalentROhm / 1000).toFixed(2)}\\,\\text{k}\\Omega,\\quad I = ${state.meterCurrentMicroA.toFixed(0)}\\,\\mu\\text{A}`,
      },
      {
        id: 'ohmmeter-deflection',
        label: '指针偏转比例（左∞右0）',
        latex: '\\frac{I}{I_g} = \\frac{R_{\\text{中}}}{R_{\\text{中}} + R_x}',
        substitutedLatex: `\\frac{I}{I_g} = ${(state.deflectionRatio * 100).toFixed(1)}\\%\\quad (R_x = ${params.measuredInput.toFixed(2)}\\,\\text{k}\\Omega)`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    return {
      width: 800,
      height: 520,
      viewBox: { minX: -2.8, maxX: 2.8, minY: -1.8, maxY: 1.9 },
      title: `表头改装示意图 (${params.mode})`,
      primitives: [
        { kind: 'circle', cx: -1.0, cy: 0.4, r: 0.9 },
        { kind: 'rect', x: 0.4, y: -0.5, width: 1.8, height: 1.6 },
        {
          kind: 'text',
          x: 0,
          y: 1.55,
          text: `R_add=${state.addedResistorOhm.toFixed(1)}Ω | R_eq=${state.equivalentROhm.toFixed(1)}Ω | 偏转=${(state.deflectionRatio * 100).toFixed(0)}%`,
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
    const panelFill = isPaper ? 'rgba(241,245,249,0.92)' : 'rgba(15,23,42,0.72)';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';

    // 1. 左侧模拟指针表盘
    if (activeLayers.has('dial')) {
      const boxTL = worldToScreen(-2.65, 1.55, viewport);
      const boxBR = worldToScreen(-0.05, -0.95, viewport);
      const center = worldToScreen(-1.35, -0.55, viewport);
      const radius = Math.max(70, 1.12 * ppm);

      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(boxTL.x, boxTL.y, boxBR.x - boxTL.x, boxBR.y - boxTL.y, 12);
      ctx.fill();
      ctx.stroke();

      const startAng = Math.PI * 1.18;
      const endAng = Math.PI * 1.82;
      ctx.strokeStyle = muted;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(center.x, center.y, radius, startAng, endAng);
      ctx.stroke();

      // 刻度线与读数
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (params.mode === 'ohmmeter') {
        const rMidK = state.equivalentROhm / 1000;
        const marks = [
          { f: 0, label: '∞' },
          { f: 0.2, label: `${(4 * rMidK).toFixed(0)}k` },
          { f: 0.333, label: `${(2 * rMidK).toFixed(1)}k` },
          { f: 0.5, label: `${rMidK.toFixed(1)}k(中)` },
          { f: 0.667, label: `${(0.5 * rMidK).toFixed(1)}k` },
          { f: 0.8, label: `${(0.25 * rMidK).toFixed(1)}k` },
          { f: 1, label: '0Ω' },
        ];
        for (const m of marks) {
          const ang = startAng + (endAng - startAng) * m.f;
          const x1 = center.x + Math.cos(ang) * (radius - 8);
          const y1 = center.y + Math.sin(ang) * (radius - 8);
          const x2 = center.x + Math.cos(ang) * (radius + 4);
          const y2 = center.y + Math.sin(ang) * (radius + 4);
          ctx.strokeStyle = m.f === 0.5 ? '#22c55e' : ink;
          ctx.lineWidth = m.f === 0.5 ? 2.5 : 1.5;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.fillStyle = m.f === 0.5 ? '#22c55e' : ink;
          ctx.fillText(m.label, center.x + Math.cos(ang) * (radius + 18), center.y + Math.sin(ang) * (radius + 18));
        }
      } else {
        const unit = params.mode === 'ammeter' ? 'mA' : 'V';
        for (let i = 0; i <= 5; i++) {
          const f = i / 5;
          const ang = startAng + (endAng - startAng) * f;
          ctx.strokeStyle = ink;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(center.x + Math.cos(ang) * (radius - 8), center.y + Math.sin(ang) * (radius - 8));
          ctx.lineTo(center.x + Math.cos(ang) * (radius + 4), center.y + Math.sin(ang) * (radius + 4));
          ctx.stroke();
          ctx.fillStyle = ink;
          ctx.fillText(
            `${(params.targetRange * f).toFixed(1)}${i === 5 ? unit : ''}`,
            center.x + Math.cos(ang) * (radius + 18),
            center.y + Math.sin(ang) * (radius + 18)
          );
        }
      }

      // 指针
      const needleAng = startAng + (endAng - startAng) * clamp(state.deflectionRatio, 0, 1.08);
      ctx.strokeStyle = state.deflectionRatio > 1.01 ? '#ef4444' : '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(center.x, center.y);
      ctx.lineTo(center.x + Math.cos(needleAng) * (radius - 6), center.y + Math.sin(needleAng) * (radius - 6));
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(center.x, center.y, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = ink;
      ctx.font = '700 13px system-ui, sans-serif';
      const title = params.mode === 'ammeter' ? '改装电流表 (A)' : params.mode === 'voltmeter' ? '改装电压表 (V)' : '欧姆表 (Ω · 左密右疏)';
      ctx.fillText(title, center.x, boxTL.y + 20);
      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 12px ui-monospace, monospace';
      ctx.fillText(`I_表头 = ${state.meterCurrentMicroA.toFixed(0)} / ${params.igMicroA} μA`, center.x, center.y + 24);
      ctx.restore();
    }

    // 2. 右侧内部等效改装电路图
    if (activeLayers.has('circuit')) {
      const cTL = worldToScreen(0.2, 1.55, viewport);
      const cBR = worldToScreen(2.65, -0.95, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cTL.x, cTL.y, cBR.x - cTL.x, cBR.y - cTL.y, 12);
      ctx.fill();
      ctx.stroke();

      const midX = (cTL.x + cBR.x) / 2;
      ctx.fillStyle = ink;
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('内部改装等效电路', midX, cTL.y + 20);

      const leftTerm = worldToScreen(0.45, 0.45, viewport);
      const rightTerm = worldToScreen(2.4, 0.45, viewport);
      const gPos = worldToScreen(1.15, 0.72, viewport);
      const rPos = worldToScreen(1.42, params.mode === 'ammeter' ? -0.05 : 0.72, viewport);

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.4;
      if (params.mode === 'ammeter') {
        // 并联分支
        const topY = gPos.y;
        const botY = rPos.y;
        ctx.beginPath();
        ctx.moveTo(leftTerm.x, leftTerm.y);
        ctx.lineTo(leftTerm.x + 20, leftTerm.y);
        ctx.moveTo(leftTerm.x + 20, topY);
        ctx.lineTo(leftTerm.x + 20, botY);
        ctx.moveTo(leftTerm.x + 20, topY);
        ctx.lineTo(rightTerm.x - 20, topY);
        ctx.moveTo(leftTerm.x + 20, botY);
        ctx.lineTo(rightTerm.x - 20, botY);
        ctx.moveTo(rightTerm.x - 20, topY);
        ctx.lineTo(rightTerm.x - 20, botY);
        ctx.moveTo(rightTerm.x - 20, rightTerm.y);
        ctx.lineTo(rightTerm.x, rightTerm.y);
        ctx.stroke();
      } else {
        // 串联主干
        ctx.beginPath();
        ctx.moveTo(leftTerm.x, gPos.y);
        ctx.lineTo(rightTerm.x, gPos.y);
        ctx.stroke();
      }

      // 表头 G 圆圈
      const gCx = params.mode === 'ammeter' ? midX : leftTerm.x + (rightTerm.x - leftTerm.x) * 0.3;
      ctx.fillStyle = isPaper ? '#ffffff' : '#0f172a';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(gCx, gPos.y, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ink;
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText('G', gCx, gPos.y);

      // 改装电阻框
      const rCx = params.mode === 'ammeter' ? midX : leftTerm.x + (rightTerm.x - leftTerm.x) * 0.72;
      const rCy = params.mode === 'ammeter' ? rPos.y : gPos.y;
      ctx.fillStyle = isPaper ? '#dcfce7' : 'rgba(34,197,94,0.2)';
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 2;
      ctx.fillRect(rCx - 34, rCy - 12, 68, 24);
      ctx.strokeRect(rCx - 34, rCy - 12, 68, 24);
      ctx.fillStyle = ink;
      ctx.font = '600 11px ui-monospace, monospace';
      const rTag = params.mode === 'ammeter' ? 'R_分' : params.mode === 'voltmeter' ? 'R_串' : 'R_调+E';
      ctx.fillText(rTag, rCx, rCy);

      if (activeLayers.has('specs')) {
        ctx.fillStyle = ink;
        ctx.font = '600 12px ui-monospace, monospace';
        ctx.fillText(`所需电阻 = ${state.addedResistorOhm.toFixed(1)} Ω`, midX, cBR.y - 46);
        ctx.fillStyle = '#4ade80';
        ctx.fillText(`整表等效内阻 = ${state.equivalentROhm.toFixed(1)} Ω`, midX, cBR.y - 22);
      }
      ctx.restore();
    }

    // 3. 底部拖拽滑轨背景
    const trL = worldToScreen(-1.6, -1.48, viewport);
    const trR = worldToScreen(1.6, -1.48, viewport);
    ctx.save();
    ctx.strokeStyle = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.45)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(trL.x, trL.y);
    ctx.lineTo(trR.x, trR.y);
    ctx.stroke();
    ctx.fillStyle = muted;
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('左右拖动蓝色手柄实时改变待测输入量，观察指针偏转', (trL.x + trR.x) / 2, trL.y + 20);
    ctx.restore();
  },
};
