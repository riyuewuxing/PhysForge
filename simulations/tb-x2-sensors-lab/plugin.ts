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
  sensorsLabEngine,
  type SensorsLabParams,
  type SensorsLabState,
} from './engine.js';
import { sensorsLabPresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function getSensorPlotBox(viewport?: Viewport): {
  xMin: number;
  xMax: number;
  yBot: number;
  yTop: number;
} {
  if (!viewport) return { xMin: 0.42, xMax: 2.52, yBot: -0.9, yTop: 1.08 };
  const pTL = worldToScreen(0.08, 1.56, viewport);
  const pBR = worldToScreen(2.64, -1.16, viewport);
  const fs = labFontScale(viewport);
  const headerH = Math.round(26 * fs);
  const ox = pTL.x + Math.round(36 * fs) + 8;
  const oy = pBR.y - Math.round(24 * fs) - 14;
  const pw = Math.max(80, pBR.x - 16 - ox - 6);
  const ph = Math.max(70, oy - (pTL.y + headerH + 14) - 10);
  const wTL = screenToWorld(ox, oy - ph, viewport);
  const wBR = screenToWorld(ox + pw, oy, viewport);
  return { xMin: wTL.x, xMax: wBR.x, yBot: wBR.y, yTop: wTL.y };
}

function stimulusMeta(mode: SensorsLabParams['mode']): { name: string; unit: string; actuator: string } {
  if (mode === 'photoresistor') return { name: '环境光照强度', unit: '%', actuator: '自动路灯' };
  if (mode === 'thermistor') return { name: '环境温度 T', unit: '°C', actuator: '火警报警器' };
  return { name: '磁感应强度 B', unit: 'mT', actuator: '霍尔磁控锁' };
}

export const sensorsLabPlugin: SimulationPluginV2<SensorsLabParams, SensorsLabState> = {
  meta: {
    id: 'tb-x2-sensors-lab',
    title: '常见传感器与自动控制电路（光控/温控/霍尔）',
    textbookRef: '人教版 选择性必修二 第五章 第1–2节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '传感器类型',
      defaultValue: 'photoresistor',
      options: [
        { label: '光敏电阻 → 光控自动路灯', value: 'photoresistor' },
        { label: 'NTC 热敏电阻 → 高温火警报警', value: 'thermistor' },
        { label: '霍尔元件 → 磁控电子开关', value: 'hall' },
      ],
    },
    {
      key: 'stimulus',
      kind: 'number',
      label: '外界物理量（光照/温度/磁场）',
      unit: '',
      min: 0,
      max: 100,
      step: 1,
      defaultValue: 15,
    },
    {
      key: 'supplyV',
      kind: 'number',
      label: '供电电压 V_cc',
      unit: 'V',
      min: 5,
      max: 12,
      step: 1,
      defaultValue: 6,
    },
    {
      key: 'refKOhm',
      kind: 'number',
      label: '分压灵敏度电阻 R_ref',
      unit: 'kΩ',
      min: 1,
      max: 20,
      step: 0.5,
      defaultValue: 8,
    },
    {
      key: 'thresholdV',
      kind: 'number',
      label: '触发器导通阈值 U_th',
      unit: 'V',
      min: 1.5,
      max: 5.5,
      step: 0.25,
      defaultValue: 3.0,
    },
    {
      key: 'autoCycle',
      kind: 'boolean',
      label: '自动周期变化演示',
      defaultValue: false,
    },
  ],

  presets: sensorsLabPresets,

  layers: [
    { id: 'signal-chain', label: '非电学量 → 电学量 → 执行器链路', defaultVisible: true },
    { id: 'transfer-plot', label: '传感器输出特性与触发阈值线', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'effectiveStimulus', label: '外界物理激励', unit: '', color: '#fbbf24' },
    { key: 'sensorKOhm', label: '传感器阻值 R_sen', unit: 'kΩ', color: '#38bdf8' },
    { key: 'outputVoltageV', label: '采样电压 U_out', unit: 'V', color: '#4ade80' },
    { key: 'actuatorOn', label: '执行器触发态', unit: '0/1', color: '#fb7185' },
  ],

  classroomStatic: (params) => !params.autoCycle,

  defaultView: createSafeDefaultView({ minX: -2.72, maxX: 2.72, minY: -1.65, maxY: 1.64 }),

  engine: sensorsLabEngine,

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    return [
      {
        id: 'sensor-circuit',
        label: `供电 ${params.supplyV}V / R_ref=${params.refKOhm}kΩ`,
        keys: ['supplyV', 'refKOhm'],
        position: { x: -1.36, y: -1.42 },
        requiredLayer: 'signal-chain',
      },
    ];
  },

  getControlHandles(state, params, viewport): ControlHandle[] {
    const plot = getSensorPlotBox(viewport);
    const meta = stimulusMeta(params.mode);
    const stimFrac = clamp(state.effectiveStimulus / 100, 0, 1);
    const curX = plot.xMin + stimFrac * (plot.xMax - plot.xMin);
    const curY = plot.yBot + clamp(state.outputVoltageV / params.supplyV, 0, 1) * (plot.yTop - plot.yBot);
    const thY = plot.yBot + clamp(params.thresholdV / params.supplyV, 0, 1) * (plot.yTop - plot.yBot);

    return [
      {
        id: 'drag-stimulus',
        label: `左右拖扫描线调${meta.name}：${state.effectiveStimulus.toFixed(0)}${meta.unit}`,
        position: { x: curX, y: curY },
        hitSegment: { from: { x: curX, y: plot.yBot }, to: { x: curX, y: plot.yTop } },
        nearestAnchorGroup: 'sensor-plot',
        showLabelWhenIdle: false,
        requiredLayer: 'transfer-plot',
        handleKind: 'point',
        color: '#fbbf24',
        onDrag(worldPos) {
          const f = clamp((worldPos.x - plot.xMin) / Math.max(0.2, plot.xMax - plot.xMin), 0, 1);
          return { autoCycle: false, stimulus: Math.round(f * 100) };
        },
      },
      {
        id: 'drag-threshold',
        label: `上下拖红虚线调阈值 U_th = ${params.thresholdV.toFixed(2)} V`,
        position: { x: plot.xMin + (plot.xMax - plot.xMin) * 0.25, y: thY },
        hitSegment: { from: { x: plot.xMin, y: thY }, to: { x: plot.xMax, y: thY } },
        nearestAnchorGroup: 'sensor-plot',
        showWhenIdle: false,
        requiredLayer: 'transfer-plot',
        handleKind: 'point',
        color: '#fb7185',
        onDrag(worldPos) {
          const f = clamp((worldPos.y - plot.yBot) / Math.max(0.2, plot.yTop - plot.yBot), 0, 1);
          const nextV = clamp(Math.round((f * params.supplyV) * 4) / 4, 1.5, Math.min(5.5, params.supplyV));
          return { thresholdV: nextV };
        },
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    if (params.mode === 'hall') {
      return [
        {
          id: 'hall-formula',
          label: '霍尔电压与磁感应强度线性关系',
          latex: 'U_H = k_H I B,\\quad U_{\\text{out}} \\ge U_{\\text{th}} \\Rightarrow \\text{触发}',
          substitutedLatex: `U_H = ${state.hallVoltageMv.toFixed(2)}\\,\\text{mV},\\quad U_{\\text{out}} = ${state.outputVoltageV.toFixed(2)}\\,\\text{V}\\ (${state.actuatorOn ? '\\text{导通}' : '\\text{截止}'})`,
        },
      ];
    }
    const numerator = params.mode === 'photoresistor' ? 'R_G' : 'R_{\\text{ref}}';
    return [
      {
        id: 'divider-sensor',
        label: '传感器分压信号转换与阈值控制',
        latex: `U_{\\text{out}} = V_{cc}\\frac{${numerator}}{R_{\\text{sen}} + R_{\\text{ref}}}`,
        substitutedLatex: `R_{\\text{sen}} = ${state.sensorKOhm.toFixed(1)}\\,\\text{k}\\Omega,\\quad U_{\\text{out}} = ${state.outputVoltageV.toFixed(2)}\\,\\text{V}\\ (U_{\\text{th}}=${params.thresholdV.toFixed(2)}\\,\\text{V})`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    return {
      width: 820,
      height: 520,
      viewBox: { minX: -2.6, maxX: 2.6, minY: -1.8, maxY: 1.8 },
      title: '常见传感器自动控制原理图',
      primitives: [
        { kind: 'rect', x: -2.5, y: -1.0, width: 2.35, height: 2.3 },
        { kind: 'rect', x: 0.15, y: -1.0, width: 2.4, height: 2.3 },
        {
          kind: 'text',
          x: 0,
          y: 1.55,
          text: `${params.mode} | stim=${state.effectiveStimulus.toFixed(0)} | Uout=${state.outputVoltageV.toFixed(2)}V | ON=${state.actuatorOn}`,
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
    const meta = stimulusMeta(params.mode);
    const stimRatio = clamp(state.effectiveStimulus / 100, 0, 1);

    // 1. 左侧：精密仪器级「非电学量 → 传感转换电路 → 实物执行器」三段控制链路台
    if (activeLayers.has('signal-chain')) {
      const boxTL = worldToScreen(-2.64, 1.56, viewport);
      const boxBR = worldToScreen(-0.08, -1.16, viewport);
      const panel = drawInstrumentPanel(
        ctx,
        boxTL.x,
        boxTL.y,
        boxBR.x - boxTL.x,
        boxBR.y - boxTL.y,
        `自动控制链路：${meta.name} → ${meta.actuator}`,
        isPaper,
        viewport
      );

      ctx.save();
      const cardL = boxTL.x + 12;
      const cardW = boxBR.x - boxTL.x - 24;
      const innerH = Math.max(120, boxBR.y - panel.innerT - 12);
      const cardH = Math.max(46, (innerH - 28) / 3);
      const gap = 14;

      const stageYs = [
        panel.innerT + 2,
        panel.innerT + 2 + cardH + gap,
        panel.innerT + 2 + (cardH + gap) * 2,
      ] as const;

      // 段间信号流箭头
      for (const [yTop, yBot, isHot] of [
        [stageYs[0] + cardH, stageYs[1], false],
        [stageYs[1] + cardH, stageYs[2], Boolean(state.actuatorOn)],
      ] as const) {
        const mx = cardL + cardW * 0.5;
        ctx.strokeStyle = isHot ? accentGreen : accentBlue;
        ctx.fillStyle = isHot ? accentGreen : accentBlue;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(mx, yTop + 1);
        ctx.lineTo(mx, yBot - 4);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(mx, yBot - 1);
        ctx.lineTo(mx - 5, yBot - 8);
        ctx.lineTo(mx + 5, yBot - 8);
        ctx.closePath();
        ctx.fill();
      }

      // --- 阶段 ①：外界非电学量实物激励 ---
      const y1 = stageYs[0];
      ctx.fillStyle = isPaper ? '#ffffff' : 'rgba(30,41,59,0.78)';
      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(cardL, y1, cardW, cardH, 8);
      ctx.fill();
      ctx.stroke();

      const iconX = cardL + 28;
      const iconY1 = y1 + cardH * 0.5;
      if (params.mode === 'photoresistor') {
        // 光源太阳图标（亮度随 stimRatio 缩放）
        const glowR = 12 + stimRatio * 14;
        const g = ctx.createRadialGradient(iconX, iconY1, 2, iconX, iconY1, glowR);
        g.addColorStop(0, `rgba(250,204,21,${0.25 + stimRatio * 0.7})`);
        g.addColorStop(1, 'rgba(250,204,21,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(iconX, iconY1, glowR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = stimRatio > 0.3 ? '#facc15' : '#64748b';
        ctx.beginPath();
        ctx.arc(iconX, iconY1, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = accentAmber;
        ctx.lineWidth = 1.5;
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4;
          ctx.beginPath();
          ctx.moveTo(iconX + Math.cos(a) * 10, iconY1 + Math.sin(a) * 10);
          ctx.lineTo(iconX + Math.cos(a) * (12 + stimRatio * 4), iconY1 + Math.sin(a) * (12 + stimRatio * 4));
          ctx.stroke();
        }
      } else if (params.mode === 'thermistor') {
        // 玻璃温度计（液柱高度随温度上升）
        ctx.strokeStyle = isPaper ? '#475569' : '#cbd5e1';
        ctx.fillStyle = isPaper ? '#f1f5f9' : '#0f172a';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(iconX - 4, iconY1 - 15, 8, 22, 4);
        ctx.fill();
        ctx.stroke();
        const colH = 4 + stimRatio * 15;
        ctx.fillStyle = stimRatio > 0.6 ? '#ef4444' : '#f59e0b';
        ctx.fillRect(iconX - 2, iconY1 + 7 - colH, 4, colH);
        ctx.beginPath();
        ctx.arc(iconX, iconY1 + 10, 6.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 条形红蓝 N/S 磁铁
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(iconX - 16, iconY1 - 7, 16, 14);
        ctx.fillStyle = '#3b82f6';
        ctx.fillRect(iconX, iconY1 - 7, 16, 14);
        ctx.strokeStyle = isPaper ? '#1e293b' : '#e2e8f0';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(iconX - 16, iconY1 - 7, 32, 14);
        ctx.fillStyle = '#ffffff';
        ctx.font = labFont(9.5, viewport, 700, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('N', iconX - 8, iconY1);
        ctx.fillText('S', iconX + 8, iconY1);
      }

      const tx = cardL + 56;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = ink;
      ctx.font = labFont(11, viewport, 700, false);
      ctx.fillText(`① 输入非电学量：${meta.name}`, tx, y1 + 8);
      ctx.fillStyle = accentAmber;
      ctx.font = labFont(12.5, viewport, 700, true);
      ctx.fillText(`${state.effectiveStimulus.toFixed(0)} ${meta.unit}`, tx, y1 + 8 + Math.round(17 * fs));

      // --- 阶段 ②：敏感元件与分压/霍尔电学转换 ---
      const y2 = stageYs[1];
      ctx.fillStyle = isPaper ? '#ffffff' : 'rgba(30,41,59,0.78)';
      ctx.strokeStyle = accentBlue;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(cardL, y2, cardW, cardH, 8);
      ctx.fill();
      ctx.stroke();

      const iconY2 = y2 + cardH * 0.5;
      if (params.mode === 'hall') {
        // 霍尔半导体薄片符号
        ctx.fillStyle = isPaper ? '#bae6fd' : 'rgba(56,189,248,0.28)';
        ctx.strokeStyle = accentBlue;
        ctx.lineWidth = 1.8;
        ctx.fillRect(iconX - 14, iconY2 - 10, 28, 20);
        ctx.strokeRect(iconX - 14, iconY2 - 10, 28, 20);
        ctx.fillStyle = accentBlue;
        ctx.font = labFont(9.5, viewport, 700, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Hall', iconX, iconY2);
      } else {
        // 敏感电阻（光敏圆窗蛇形 / 热敏符号）
        ctx.fillStyle = isPaper ? '#e0f2fe' : 'rgba(56,189,248,0.18)';
        ctx.strokeStyle = accentBlue;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(iconX, iconY2, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = accentAmber;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(iconX - 8, iconY2 - 4);
        ctx.lineTo(iconX + 8, iconY2 - 4);
        ctx.lineTo(iconX - 8, iconY2);
        ctx.lineTo(iconX + 8, iconY2);
        ctx.lineTo(iconX - 8, iconY2 + 4);
        ctx.lineTo(iconX + 8, iconY2 + 4);
        ctx.stroke();
      }

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = ink;
      ctx.font = labFont(11, viewport, 700, false);
      ctx.fillText(
        params.mode === 'hall'
          ? `② 霍尔转换 (U_H = ${state.hallVoltageMv.toFixed(1)} mV)`
          : `② 分压转换 (R_sen = ${state.sensorKOhm.toFixed(1)} kΩ)`,
        tx,
        y2 + 8
      );
      ctx.fillStyle = accentBlue;
      ctx.font = labFont(11.5, viewport, 700, true);
      ctx.fillText(
        `U_out = ${state.outputVoltageV.toFixed(2)} V / 阈值 ${params.thresholdV.toFixed(2)} V`,
        tx,
        y2 + 8 + Math.round(17 * fs)
      );

      // --- 阶段 ③：实物执行器（路灯 / 火警警铃 / 磁控锁） ---
      const y3 = stageYs[2];
      const onCol = state.actuatorOn ? accentGreen : muted;
      ctx.fillStyle = state.actuatorOn
        ? isPaper
          ? 'rgba(220,252,231,0.75)'
          : 'rgba(20,83,45,0.45)'
        : isPaper
          ? '#ffffff'
          : 'rgba(30,41,59,0.78)';
      ctx.strokeStyle = onCol;
      ctx.lineWidth = state.actuatorOn ? 2.2 : 1.5;
      ctx.beginPath();
      ctx.roundRect(cardL, y3, cardW, cardH, 8);
      ctx.fill();
      ctx.stroke();

      const iconY3 = y3 + cardH * 0.5;
      if (params.mode === 'photoresistor') {
        // 路灯灯头
        if (state.actuatorOn) {
          const lg = ctx.createRadialGradient(iconX, iconY3, 2, iconX, iconY3, 18);
          lg.addColorStop(0, 'rgba(253,224,71,0.95)');
          lg.addColorStop(1, 'rgba(250,204,21,0)');
          ctx.fillStyle = lg;
          ctx.beginPath();
          ctx.arc(iconX, iconY3, 18, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = state.actuatorOn ? '#fde047' : isPaper ? '#cbd5e1' : '#475569';
        ctx.strokeStyle = state.actuatorOn ? '#f59e0b' : muted;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(iconX, iconY3, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (params.mode === 'thermistor') {
        // 警报灯
        if (state.actuatorOn) {
          const pulse = 13 + 5 * Math.abs(Math.sin(state.t * 6));
          ctx.strokeStyle = 'rgba(239,68,68,0.65)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(iconX, iconY3, pulse, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = state.actuatorOn ? '#ef4444' : isPaper ? '#cbd5e1' : '#475569';
        ctx.beginPath();
        ctx.arc(iconX, iconY3, 9.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 电磁电子门禁锁
        ctx.strokeStyle = onCol;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(iconX, iconY3 - 5, 6.5, Math.PI, state.actuatorOn ? Math.PI * 1.75 : Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = state.actuatorOn ? accentGreen : isPaper ? '#94a3b8' : '#475569';
        ctx.beginPath();
        ctx.roundRect(iconX - 10, iconY3 - 3, 20, 14, 3);
        ctx.fill();
      }

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = ink;
      ctx.font = labFont(11, viewport, 700, false);
      ctx.fillText(`③ 执行器：${meta.actuator}`, tx, y3 + 8);
      ctx.fillStyle = state.actuatorOn ? (params.mode === 'thermistor' ? accentRose : accentGreen) : muted;
      ctx.font = labFont(11.5, viewport, 700, true);
      ctx.fillText(
        state.actuatorOn ? '● 已触发导通 (ON)' : '○ 低于阈值待机 (OFF)',
        tx,
        y3 + 8 + Math.round(17 * fs)
      );
      ctx.restore();
    }

    // 2. 右侧：传感器转换特性分析仪 U_out(刺激量) 与触发阈值区
    if (activeLayers.has('transfer-plot')) {
      const pTL = worldToScreen(0.08, 1.56, viewport);
      const pBR = worldToScreen(2.64, -1.16, viewport);
      const panel = drawInstrumentPanel(
        ctx,
        pTL.x,
        pTL.y,
        pBR.x - pTL.x,
        pBR.y - pTL.y,
        `转移特性曲线 U_out(${meta.name})`,
        isPaper,
        viewport
      );

      ctx.save();
      const ox = panel.innerL + 8;
      const oy = panel.innerB - 14;
      const pw = Math.max(80, panel.innerR - ox - 6);
      const ph = Math.max(70, oy - panel.innerT - 10);

      // 仪器网格
      ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.28)' : 'rgba(148,163,184,0.16)';
      ctx.lineWidth = 1;
      for (let i = 1; i <= 4; i++) {
        const gx = ox + (pw * i) / 4;
        const gy = oy - (ph * i) / 4;
        ctx.beginPath();
        ctx.moveTo(gx, oy - ph);
        ctx.lineTo(gx, oy);
        ctx.moveTo(ox, gy);
        ctx.lineTo(ox + pw, gy);
        ctx.stroke();
      }

      // 阈值导通触发区阴影 (U_out >= U_th)
      const thY = oy - (clamp(params.thresholdV, 0, params.supplyV) / params.supplyV) * ph;
      ctx.fillStyle = isPaper ? 'rgba(34,197,94,0.13)' : 'rgba(74,222,128,0.13)';
      ctx.fillRect(ox, oy - ph, pw, thY - (oy - ph));

      // 坐标轴
      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ox, oy - ph);
      ctx.lineTo(ox, oy);
      ctx.lineTo(ox + pw, oy);
      ctx.stroke();

      // 红色触发阈值虚线
      ctx.strokeStyle = accentRose;
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(ox, thY);
      ctx.lineTo(ox + pw, thY);
      ctx.stroke();
      ctx.setLineDash([]);

      // 输出电压转移曲线
      ctx.strokeStyle = accentGreen;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      for (let i = 0; i <= 80; i++) {
        const xVal = (100 * i) / 80;
        const sample = sensorsLabEngine.createInitialState({ ...params, autoCycle: false, stimulus: xVal });
        const px = ox + (xVal / 100) * pw;
        const py = oy - (sample.outputVoltageV / params.supplyV) * ph;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // 当前工作点投影虚线与发光圆点
      const cx = ox + stimRatio * pw;
      const cy = oy - (state.outputVoltageV / params.supplyV) * ph;
      ctx.strokeStyle = accentAmber;
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx, oy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(ox, cy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = state.actuatorOn ? accentGreen : accentAmber;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 轴刻度与标签
      ctx.fillStyle = accentRose;
      ctx.font = labFont(10.5, viewport, 700, true);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`触发区 U_th=${params.thresholdV.toFixed(2)}V`, ox + pw - 4, thY - 4);

      ctx.fillStyle = muted;
      ctx.font = labFont(10, viewport, 600, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (const t of [0, 25, 50, 75, 100]) {
        ctx.fillText(`${t}`, ox + (t / 100) * pw, oy + 4);
      }
      ctx.textAlign = 'right';
      ctx.fillText(`${meta.name} (${meta.unit || '格'})`, ox + pw, oy + 17);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${params.supplyV}V`, ox - 5, oy - ph);
      ctx.fillText('0V', ox - 5, oy);
      ctx.restore();
    }

    // 3. 底部直操提示（已消灭假滑槽，改为直接拖右侧曲线工作点/扫描线及红色阈值线）
    const tip = worldToScreen(1.36, -1.42, viewport);
    ctx.save();
    ctx.fillStyle = muted;
    ctx.font = labFont(10.5, viewport, 600, false);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`左右拖曲线工作点调${meta.name} · 上下拖红虚线调阈值`, tip.x, tip.y);
    ctx.restore();
  },
};
export default sensorsLabPlugin;
