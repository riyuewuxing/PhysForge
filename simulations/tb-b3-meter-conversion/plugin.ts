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
  drawInstrumentPanel,
  labFont,
} from '../textbookVisualKit.js';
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

  classroomStatic: () => true,

  defaultView: createSafeDefaultView({ minX: -2.77, maxX: 2.77, minY: -1.79, maxY: 1.67 }),

  engine: meterConversionEngine,

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    return [
      {
        id: 'meter-spec-params',
        label: `表头 I_g=${params.igMicroA}μA / R_g=${params.rgOhm}Ω`,
        keys: ['igMicroA', 'rgOhm', 'targetRange'],
        position: { x: 1.35, y: -1.36 },
        requiredLayer: 'circuit',
      },
    ];
  },

  getControlHandles(state, params): ControlHandle[] {
    // 彻底消灭底部假滑槽：直接拖动表盘指针本体（支点 -1.35, -0.45，表盘弧 1.18π → 1.82π）实时调节待测输入量
    const maxInput = params.mode === 'ohmmeter' ? 20 : Math.max(1, params.targetRange);
    const unit = params.mode === 'ammeter' ? 'mA' : params.mode === 'voltmeter' ? 'V' : 'kΩ';
    const pivot = { x: -1.35, y: -0.45 };
    const startAng = Math.PI * 1.18;
    const endAng = Math.PI * 1.82;
    const frac = clamp(state.deflectionRatio, 0, 1);
    const canvasAng = startAng + (endAng - startAng) * frac;
    const needleR = 1.02;
    const tip = {
      x: pivot.x + Math.cos(canvasAng) * needleR,
      y: pivot.y - Math.sin(canvasAng) * needleR,
    };
    const rMidK = Math.max(0.2, state.equivalentROhm / 1000);
    return [
      {
        id: 'slide-measured-input',
        label: `左右拨动表盘指针调输入：${params.measuredInput.toFixed(1)} ${unit}`,
        position: tip,
        origin: pivot,
        hitSegment: { from: pivot, to: tip },
        showLabelWhenIdle: false,
        requiredLayer: 'dial',
        handleKind: 'angle',
        color: '#38bdf8',
        onDrag(worldPos) {
          const dx = worldPos.x - pivot.x;
          const dy = worldPos.y - pivot.y;
          let angC = Math.atan2(-dy, dx);
          if (angC < 0) angC += Math.PI * 2;
          const nextFrac = clamp((angC - startAng) / (endAng - startAng), 0, 1);
          if (params.mode === 'ohmmeter') {
            const rxK = nextFrac >= 0.99 ? 0 : (rMidK * (1 - nextFrac)) / Math.max(0.05, nextFrac);
            return { measuredInput: clamp(Math.round(rxK * 10) / 10, 0, 25) };
          }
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
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentRose = isPaper ? '#be123c' : '#fb7185';

    // 1. 左侧精密实验室指针表盘（双圈主/副刻度 + 镜面防视差弧 + OLED 表头示数）
    if (activeLayers.has('dial')) {
      const boxTL = worldToScreen(-2.65, 1.55, viewport);
      const boxBR = worldToScreen(-0.05, -0.95, viewport);
      const title =
        params.mode === 'ammeter'
          ? '改装电流表 (A · 并联分流)'
          : params.mode === 'voltmeter'
            ? '改装电压表 (V · 串联分压)'
            : '欧姆表 (Ω · 左密右疏)';
      drawInstrumentPanel(
        ctx,
        boxTL.x,
        boxTL.y,
        boxBR.x - boxTL.x,
        boxBR.y - boxTL.y,
        title,
        isPaper,
        viewport
      );

      const center = worldToScreen(-1.35, -0.45, viewport);
      const radius = Math.max(72, 1.06 * ppm);

      ctx.save();
      const startAng = Math.PI * 1.18;
      const endAng = Math.PI * 1.82;

      // 镜面防视差亮弧底带
      ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.28)' : 'rgba(148,163,184,0.16)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(center.x, center.y, radius - 14, startAng, endAng);
      ctx.stroke();

      // 主刻度弧线
      ctx.strokeStyle = isPaper ? '#334155' : '#cbd5e1';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(center.x, center.y, radius, startAng, endAng);
      ctx.stroke();

      ctx.font = labFont(10.5, viewport, 700, true);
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
          ctx.strokeStyle = m.f === 0.5 ? accentGreen : ink;
          ctx.lineWidth = m.f === 0.5 ? 2.8 : 1.6;
          ctx.beginPath();
          ctx.moveTo(center.x + Math.cos(ang) * (radius - 10), center.y + Math.sin(ang) * (radius - 10));
          ctx.lineTo(center.x + Math.cos(ang) * (radius + 4), center.y + Math.sin(ang) * (radius + 4));
          ctx.stroke();
          ctx.fillStyle = m.f === 0.5 ? accentGreen : ink;
          ctx.fillText(m.label, center.x + Math.cos(ang) * (radius + 20), center.y + Math.sin(ang) * (radius + 20));
        }
      } else {
        const unit = params.mode === 'ammeter' ? 'mA' : 'V';
        for (let i = 0; i <= 25; i++) {
          const f = i / 25;
          const ang = startAng + (endAng - startAng) * f;
          const major = i % 5 === 0;
          ctx.strokeStyle = major ? ink : muted;
          ctx.lineWidth = major ? 2 : 1;
          ctx.beginPath();
          ctx.moveTo(center.x + Math.cos(ang) * (radius - (major ? 10 : 5)), center.y + Math.sin(ang) * (radius - (major ? 10 : 5)));
          ctx.lineTo(center.x + Math.cos(ang) * (radius + (major ? 4 : 1)), center.y + Math.sin(ang) * (radius + (major ? 4 : 1)));
          ctx.stroke();
          if (major) {
            ctx.fillStyle = ink;
            ctx.fillText(
              `${(params.targetRange * f).toFixed(1)}${i === 25 ? unit : ''}`,
              center.x + Math.cos(ang) * (radius + 20),
              center.y + Math.sin(ang) * (radius + 20)
            );
          }
        }
      }

      // 灵敏金属指针 + 过载红警 + 黄铜轴帽
      const overload = state.deflectionRatio > 1.01;
      const needleAng = startAng + (endAng - startAng) * clamp(state.deflectionRatio, 0, 1.08);
      ctx.strokeStyle = overload ? '#ef4444' : accentBlue;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(center.x, center.y);
      ctx.lineTo(center.x + Math.cos(needleAng) * (radius - 5), center.y + Math.sin(needleAng) * (radius - 5));
      ctx.stroke();
      ctx.fillStyle = accentAmber;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(center.x, center.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 嵌入式数字 OLED 表头电流读数窗
      ctx.fillStyle = isPaper ? '#0f172a' : '#07101e';
      ctx.strokeStyle = overload ? accentRose : borderCol;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.roundRect(center.x - 86, center.y + 14, 172, 24, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = overload ? '#fca5a5' : '#7dd3fc';
      ctx.font = labFont(11.5, viewport, 700, true);
      ctx.fillText(`I_表头 = ${state.meterCurrentMicroA.toFixed(0)} / ${params.igMicroA} μA`, center.x, center.y + 26);
      ctx.restore();
    }

    // 2. 右侧仪器级内部改装等效电路图（红黑接线柱 + 精密电阻框 + 规格铭牌）
    if (activeLayers.has('circuit')) {
      const cTL = worldToScreen(0.18, 1.55, viewport);
      const cBR = worldToScreen(2.68, -0.95, viewport);
      drawInstrumentPanel(
        ctx,
        cTL.x,
        cTL.y,
        cBR.x - cTL.x,
        cBR.y - cTL.y,
        '内部改装等效电路拓扑',
        isPaper,
        viewport
      );

      ctx.save();
      const midX = (cTL.x + cBR.x) / 2;
      const leftTerm = worldToScreen(0.45, 0.42, viewport);
      const rightTerm = worldToScreen(2.42, 0.42, viewport);
      const gPos = worldToScreen(1.15, 0.68, viewport);
      const rPos = worldToScreen(1.42, params.mode === 'ammeter' ? -0.02 : 0.68, viewport);

      // 发光铜导线主回路
      ctx.strokeStyle = accentBlue;
      ctx.lineWidth = 2.8;
      ctx.lineJoin = 'round';
      if (params.mode === 'ammeter') {
        const topY = gPos.y;
        const botY = rPos.y;
        ctx.beginPath();
        ctx.moveTo(leftTerm.x, leftTerm.y);
        ctx.lineTo(leftTerm.x + 22, leftTerm.y);
        ctx.moveTo(leftTerm.x + 22, topY);
        ctx.lineTo(leftTerm.x + 22, botY);
        ctx.moveTo(leftTerm.x + 22, topY);
        ctx.lineTo(rightTerm.x - 22, topY);
        ctx.moveTo(leftTerm.x + 22, botY);
        ctx.lineTo(rightTerm.x - 22, botY);
        ctx.moveTo(rightTerm.x - 22, topY);
        ctx.lineTo(rightTerm.x - 22, botY);
        ctx.moveTo(rightTerm.x - 22, rightTerm.y);
        ctx.lineTo(rightTerm.x, rightTerm.y);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(leftTerm.x, gPos.y);
        ctx.lineTo(rightTerm.x, gPos.y);
        ctx.stroke();
      }

      // 左右红/黑精密接线柱
      const termY = params.mode === 'ammeter' ? leftTerm.y : gPos.y;
      for (const [tx, col, sign] of [
        [leftTerm.x, '#ef4444', '+'],
        [rightTerm.x, '#334155', '−'],
      ] as const) {
        ctx.fillStyle = col;
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(tx, termY, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = labFont(10, viewport, 700, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(sign, tx, termY + 0.5);
      }

      // 表头 G 立体圆仪
      const gCx = params.mode === 'ammeter' ? midX : leftTerm.x + (rightTerm.x - leftTerm.x) * 0.32;
      ctx.fillStyle = isPaper ? '#ffffff' : '#09111f';
      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(gCx, gPos.y, 21, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = accentAmber;
      ctx.font = labFont(14, viewport, 700, false);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('G', gCx, gPos.y);

      // 立体改装电阻元件框
      const rCx = params.mode === 'ammeter' ? midX : leftTerm.x + (rightTerm.x - leftTerm.x) * 0.7;
      const rCy = params.mode === 'ammeter' ? rPos.y : gPos.y;
      ctx.fillStyle = isPaper ? '#dcfce7' : 'rgba(20,83,45,0.85)';
      ctx.strokeStyle = accentGreen;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(rCx - 38, rCy - 14, 76, 28, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isPaper ? '#0f172a' : '#f0fdf4';
      ctx.font = labFont(11.5, viewport, 700, true);
      const rTag = params.mode === 'ammeter' ? 'R_分(并)' : params.mode === 'voltmeter' ? 'R_串(分压)' : 'R_调 + E';
      ctx.fillText(rTag, rCx, rCy + 0.5);

      // 底部改装参数规格卡片
      if (activeLayers.has('specs')) {
        ctx.fillStyle = isPaper ? 'rgba(241,245,249,0.94)' : '#07101e';
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(cTL.x + 14, cBR.y - 62, cBR.x - cTL.x - 28, 50, 7);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = ink;
        ctx.font = labFont(11.5, viewport, 700, true);
        ctx.fillText(`所需改装电阻 = ${state.addedResistorOhm.toFixed(1)} Ω`, midX, cBR.y - 46);
        ctx.fillStyle = accentGreen;
        ctx.fillText(`整表等效内阻 = ${state.equivalentROhm.toFixed(1)} Ω`, midX, cBR.y - 24);
      }
      ctx.restore();
    }

    // 3. 底部极简直操提示（已消灭假滑槽，改为直接拨动左侧表盘指针）
    const tipPos = worldToScreen(-1.35, -1.36, viewport);
    ctx.save();
    ctx.fillStyle = muted;
    ctx.font = labFont(11, viewport, 600, false);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('← 直接左右拨动表盘指针改变待测输入量，观察偏转与满偏保护 →', tipPos.x, tipPos.y);
    ctx.restore();
  },
};
export default meterConversionPlugin;
