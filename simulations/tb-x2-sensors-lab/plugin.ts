import {
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  sensorsLabEngine,
  type SensorsLabParams,
  type SensorsLabState,
} from './engine.js';
import { sensorsLabPresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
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
      step: 2,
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

  defaultView: createSafeDefaultView({ minX: -2.72, maxX: 2.72, minY: -1.65, maxY: 1.64 }),

  engine: sensorsLabEngine,

  getControlHandles(state, params): ControlHandle[] {
    const x = -2.3 + clamp(state.effectiveStimulus / 100, 0, 1) * 2.0;
    const meta = stimulusMeta(params.mode);
    return [
      {
        id: 'drag-stimulus',
        label: `${meta.name} ${state.effectiveStimulus.toFixed(0)}${meta.unit}`,
        position: { x, y: -1.42 },
        origin: { x: -2.3, y: -1.42 },
        handleKind: 'point',
        color: '#fbbf24',
        onDrag(worldPos) {
          const f = clamp((worldPos.x + 2.3) / 2.0, 0, 1);
          return { autoCycle: false, stimulus: Math.round(f * 100) };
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
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const panelFill = isPaper ? 'rgba(241,245,249,0.92)' : 'rgba(15,23,42,0.74)';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';
    const meta = stimulusMeta(params.mode);

    // 1. 左侧：三段式传感器信息流（外界物理量 → 敏感元件/分压电路 → 执行器）
    if (activeLayers.has('signal-chain')) {
      const boxTL = worldToScreen(-2.6, 1.52, viewport);
      const boxBR = worldToScreen(-0.1, -1.1, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(boxTL.x, boxTL.y, boxBR.x - boxTL.x, boxBR.y - boxTL.y, 12);
      ctx.fill();
      ctx.stroke();

      const steps = [
        {
          y: 0.95,
          title: `① 非电学量输入：${meta.name}`,
          val: `${state.effectiveStimulus.toFixed(0)} ${meta.unit}`,
          col: '#fbbf24',
        },
        {
          y: 0.15,
          title: params.mode === 'hall' ? '② 霍尔元件磁电转换' : `② 敏感电阻分压 (R_sen=${state.sensorKOhm.toFixed(1)} kΩ)`,
          val: `输出 U_out = ${state.outputVoltageV.toFixed(2)} V (阈值 ${params.thresholdV.toFixed(2)} V)`,
          col: '#38bdf8',
        },
        {
          y: -0.65,
          title: `③ 执行器状态：${meta.actuator}`,
          val: state.actuatorOn ? '● 已触发导通（工作 ON）' : '○ 未达阈值（待机 OFF）',
          col: state.actuatorOn ? '#22c55e' : '#94a3b8',
        },
      ];

      for (const st of steps) {
        const tl = worldToScreen(-2.42, st.y + 0.3, viewport);
        const br = worldToScreen(-0.28, st.y - 0.28, viewport);
        ctx.fillStyle = isPaper ? '#ffffff' : 'rgba(30,41,59,0.75)';
        ctx.strokeStyle = st.col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = ink;
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(st.title, (tl.x + br.x) / 2, tl.y + 15);
        ctx.fillStyle = st.col;
        ctx.font = '700 12px ui-monospace, monospace';
        ctx.fillText(st.val, (tl.x + br.x) / 2, br.y - 12);
      }
      ctx.restore();
    }

    // 2. 右侧：U_out(刺激量) 响应曲线与阈值水平线
    if (activeLayers.has('transfer-plot')) {
      const pTL = worldToScreen(0.15, 1.52, viewport);
      const pBR = worldToScreen(2.6, -1.1, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y, 12);
      ctx.fill();
      ctx.stroke();

      const ox = pTL.x + 36;
      const oy = pBR.y - 30;
      const pw = pBR.x - pTL.x - 52;
      const ph = pBR.y - pTL.y - 60;

      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ox, oy - ph);
      ctx.lineTo(ox, oy);
      ctx.lineTo(ox + pw, oy);
      ctx.stroke();

      // 阈值触发阴影区 (U >= U_th)
      const thY = oy - (clamp(params.thresholdV, 0, params.supplyV) / params.supplyV) * ph;
      ctx.fillStyle = isPaper ? 'rgba(34,197,94,0.12)' : 'rgba(74,222,128,0.12)';
      ctx.fillRect(ox, oy - ph, pw, thY - (oy - ph));
      ctx.strokeStyle = '#fb7185';
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(ox, thY);
      ctx.lineTo(ox + pw, thY);
      ctx.stroke();
      ctx.setLineDash([]);

      // 输出电压曲线
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2.6;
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

      // 当前工作点
      const cx = ox + (state.effectiveStimulus / 100) * pw;
      const cy = oy - (state.outputVoltageV / params.supplyV) * ph;
      ctx.fillStyle = state.actuatorOn ? '#22c55e' : '#fbbf24';
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = ink;
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`转换特性曲线 U_out(${meta.name}) 与触发阈值线`, pTL.x + 12, pTL.y + 18);
      ctx.fillStyle = '#fb7185';
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.fillText(`阈值 U_th=${params.thresholdV.toFixed(2)}V`, ox + 6, thY - 6);
      ctx.restore();
    }
  },
};
