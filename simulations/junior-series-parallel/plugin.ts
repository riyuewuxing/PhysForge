import { worldToScreen, type ControlHandle, type DiagramIR, type FormulaDisplayItem, type SimulationPluginV2 } from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import { labFont } from '../textbookVisualKit.js';
import { juniorSeriesParallelEngine, type JuniorSeriesParallelParams, type JuniorSeriesParallelState } from './engine.js';

export const juniorSeriesParallelPlugin: SimulationPluginV2<
  JuniorSeriesParallelParams,
  JuniorSeriesParallelState
> = {
  meta: {
    id: 'junior-series-parallel',
    title: '串并联电路电流与电压规律',
    textbookRef: '人教版 九年级物理 第十五章 第4–5节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },
  paramSchema: [
    {
      key: 'topology',
      kind: 'select',
      label: '连接方式',
      defaultValue: 'series',
      options: [
        { label: '串联 (R₁ + R₂)', value: 'series' },
        { label: '并联 (R₁ || R₂)', value: 'parallel' },
      ],
    },
    { key: 'emfV', kind: 'number', label: '理想电源 E', unit: 'V', min: 1, max: 12, step: 0.5, defaultValue: 6 },
    { key: 'r1Ohm', kind: 'number', label: '电阻 R₁', unit: 'Ω', min: 1, max: 20, step: 1, defaultValue: 6 },
    { key: 'r2Ohm', kind: 'number', label: '电阻 R₂', unit: 'Ω', min: 1, max: 20, step: 1, defaultValue: 6 },
    { key: 'switchClosed', kind: 'boolean', label: '闭合开关 S', defaultValue: true },
    { key: 'shortFault', kind: 'boolean', label: '模拟导线短路故障', defaultValue: false },
  ],
  presets: [
    {
      id: 'series-6v-6ohm-6ohm',
      name: '1. 理想串联 6 V（两只 6 Ω → 0.50 A）',
      description: '标准验收工况：理想 6 V 电源串联两只 6 Ω 电阻，总电流 0.50 A，各分压 3.00 V。',
      params: { topology: 'series', emfV: 6, r1Ohm: 6, r2Ohm: 6, switchClosed: true, shortFault: false },
    },
    {
      id: 'parallel-6v-6ohm-6ohm',
      name: '2. 理想并联 6 V（两只 6 Ω → 2.00 A）',
      description: '标准验收工况：同一对 6 Ω 电阻并联接在 6 V 电源，干路 2.00 A、各支路 1.00 A。',
      params: { topology: 'parallel', emfV: 6, r1Ohm: 6, r2Ohm: 6, switchClosed: true, shortFault: false },
    },
    {
      id: 'switch-open-zero-current',
      name: '3. 开关断开（开路零电流）',
      description: '干路开关 S 断开后，各处电流均为 0.00 A。',
      params: { topology: 'parallel', emfV: 6, r1Ohm: 6, r2Ohm: 6, switchClosed: false, shortFault: false },
    },
    {
      id: 'short-circuit-warning',
      name: '4. 理想电源短路告警（无有限解）',
      description: '理想电源正负极直连短路时不存在有限电流解，显式告警提示风险。',
      params: { topology: 'parallel', emfV: 6, r1Ohm: 6, r2Ohm: 6, switchClosed: true, shortFault: true },
    },
  ],
  engine: juniorSeriesParallelEngine,
  classroomStatic: () => true,
  defaultView: createSafeDefaultView({ minX: -2.2, maxX: 2.2, minY: -1.4, maxY: 1.4 }),
  layers: [
    { id: 'circuit', label: '电路原理图', defaultVisible: true },
    { id: 'meters', label: '电流表与电压表', defaultVisible: true },
    { id: 'readout', label: '定量读数与告警', defaultVisible: true },
  ],
  telemetryChannels: [
    { key: 'totalCurrentA', label: '干路电流 I', unit: 'A', color: '#38bdf8' },
    { key: 'branch1CurrentA', label: '支路电流 I₁', unit: 'A', color: '#34d399' },
    { key: 'branch2CurrentA', label: '支路电流 I₂', unit: 'A', color: '#fbbf24' },
  ],
  formatFormulas: (s): FormulaDisplayItem[] => {
    if (!s.switchClosed) {
      return [
        {
          id: 'open-circuit',
          label: '开关断开（开路，R_eq = ∞）',
          latex: 'I_{\\text{总}} = I_1 = I_2 = 0\\,\\mathrm{A},\\; R_{\\text{eq}} \\to \\infty',
          substitutedLatex: 'S\\text{ 断开} \\Rightarrow \\text{开路},\\; I = 0.00\\,\\mathrm{A}',
        },
      ];
    }
    if (s.shortCircuit) {
      return [
        {
          id: 'short-circuit',
          label: '理想电源短路（无有限电流解）',
          latex: 'R_{\\text{eq}} = 0\\;\\Rightarrow\\;\\text{无有限电流解}',
          substitutedLatex: '\\text{短路故障：非正常零电流}',
        },
      ];
    }
    if (s.topology === 'series') {
      return [
        {
          id: 'series-law',
          label: '串联电路规律',
          latex: 'I = I_1 = I_2 = \\frac{E}{R_1+R_2},\\; U_1+U_2=E',
          substitutedLatex: `I=${s.totalCurrentA.toFixed(2)}\\,\\mathrm{A},\\; U_1=${s.u1V.toFixed(2)}\\,\\mathrm{V},\\; U_2=${s.u2V.toFixed(2)}\\,\\mathrm{V}`,
        },
      ];
    }
    return [
      {
        id: 'parallel-law',
        label: '并联电路规律',
        latex: 'I = I_1 + I_2,\\; I_1=\\frac{E}{R_1},\\; I_2=\\frac{E}{R_2}',
        substitutedLatex: `I=${s.totalCurrentA.toFixed(2)}\\,\\mathrm{A},\\; I_1=${s.branch1CurrentA.toFixed(2)}\\,\\mathrm{A},\\; I_2=${s.branch2CurrentA.toFixed(2)}\\,\\mathrm{A}`,
      },
    ];
  },
  getControlHandles: (_s, p): ControlHandle[] => [
    {
      id: 'switch-toggle',
      label: p.switchClosed ? '点击断开开关 S' : '点击闭合开关 S',
      position: { x: -0.95, y: -0.65 },
      handleKind: 'point',
      requiredLayer: 'circuit',
      color: p.switchClosed ? '#34d399' : '#fbbf24',
      showWhenIdle: false,
      onDrag: (wp) => ({ switchClosed: wp.y < -0.6 }),
    },
  ],
  exportDiagramIR: (s): DiagramIR => ({
    width: 800,
    height: 460,
    viewBox: { minX: -2.0, maxX: 2.0, minY: -1.2, maxY: 1.2 },
    title: s.topology === 'series' ? '串联电路原理图' : '并联电路原理图',
    primitives: [
      { kind: 'line', x1: -1.3, y1: 0.7, x2: 1.3, y2: 0.7 },
      { kind: 'line', x1: -1.3, y1: -0.7, x2: 1.3, y2: -0.7 },
      { kind: 'line', x1: -1.3, y1: 0.7, x2: -1.3, y2: -0.7 },
      { kind: 'line', x1: 1.3, y1: 0.7, x2: 1.3, y2: -0.7 },
      { kind: 'text', x: 0, y: 0.95, text: s.shortCircuit ? '短路故障：无有限解' : !s.switchClosed ? '开路（R_eq=∞，I=0）' : `I总=${s.totalCurrentA.toFixed(2)}A (R_eq=${(s.reqOhm ?? 0).toFixed(1)}Ω)`, align: 'middle' },
    ],
  }),
  renderCanvas: (ctx, s, _p, vp, activeLayers) => {
    const paper = vp.theme === 'projector';
    const ink = paper ? '#0f172a' : '#f1f5f9';
    const muted = paper ? '#475569' : '#94a3b8';
    const wireCol = s.shortCircuit ? '#fb7185' : s.switchClosed ? '#38bdf8' : muted;

    const pt = (x: number, y: number) => worldToScreen(x, y, vp);
    const L = -1.35;
    const R = 1.15;
    const T = 0.55;
    const B = -0.65;

    const drawBoxResistor = (cx: number, cy: number, label: string, sub: string) => {
      const p0 = pt(cx - 0.28, cy + 0.12);
      const p1 = pt(cx + 0.28, cy - 0.12);
      ctx.fillStyle = paper ? '#ffffff' : '#0f172a';
      ctx.strokeStyle = paper ? '#0f172a' : '#e2e8f0';
      ctx.lineWidth = 2.2;
      ctx.fillRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
      ctx.strokeRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
      ctx.fillStyle = ink;
      ctx.font = labFont(12, vp, 700);
      ctx.textAlign = 'center';
      ctx.fillText(label, (p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5 + 4);
      ctx.fillStyle = '#38bdf8';
      ctx.font = labFont(11, vp, 600);
      ctx.fillText(sub, (p0.x + p1.x) * 0.5, p0.y - 8);
    };

    const drawMeter = (x: number, y: number, sym: string, reading: string, color: string) => {
      const c = pt(x, y);
      ctx.fillStyle = paper ? '#ffffff' : '#0f172a';
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(c.x, c.y, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = labFont(13, vp, 700);
      ctx.textAlign = 'center';
      ctx.fillText(sym, c.x, c.y + 5);
      ctx.fillStyle = ink;
      ctx.font = labFont(11, vp, 600);
      ctx.fillText(reading, c.x, c.y + 34);
    };

    if (activeLayers.has('circuit')) {
      ctx.strokeStyle = wireCol;
      ctx.lineWidth = 2.8;

      // Outer loop left (battery), bottom (switch)
      const batTop = pt(L, 0.14);
      const batBot = pt(L, -0.14);
      const tl = pt(L, T);
      const bl = pt(L, B);
      const swL = pt(-0.65, B);
      const swR = pt(-0.25, B);
      const br = pt(R, B);
      const tr = pt(R, T);

      ctx.beginPath();
      ctx.moveTo(batTop.x, batTop.y);
      ctx.lineTo(tl.x, tl.y);
      ctx.moveTo(batBot.x, batBot.y);
      ctx.lineTo(bl.x, bl.y);
      ctx.lineTo(swL.x, swL.y);
      ctx.moveTo(swR.x, swR.y);
      ctx.lineTo(br.x, br.y);
      ctx.stroke();

      // Ideal DC battery symbol
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(batTop.x - 20, batTop.y);
      ctx.lineTo(batTop.x + 20, batTop.y);
      ctx.stroke();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(batBot.x - 10, batBot.y);
      ctx.lineTo(batBot.x + 10, batBot.y);
      ctx.stroke();
      ctx.fillStyle = ink;
      ctx.font = labFont(12, vp, 700);
      ctx.textAlign = 'right';
      ctx.fillText(`E=${s.emfV.toFixed(1)} V`, batTop.x - 26, (batTop.y + batBot.y) * 0.5 + 4);
      ctx.fillStyle = muted;
      ctx.font = labFont(10, vp, 500);
      ctx.fillText('(理想 r=0)', batTop.x - 26, (batTop.y + batBot.y) * 0.5 + 19);

      // Switch S
      ctx.strokeStyle = s.switchClosed ? '#34d399' : '#fbbf24';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(swL.x, swL.y);
      if (s.switchClosed) {
        ctx.lineTo(swR.x, swR.y);
      } else {
        ctx.lineTo(swR.x - 4, swR.y - 24);
      }
      ctx.stroke();
      ctx.fillStyle = ink;
      ctx.font = labFont(11, vp, 700);
      ctx.textAlign = 'center';
      ctx.fillText(s.switchClosed ? 'S (闭合)' : 'S (断开)', (swL.x + swR.x) * 0.5, swL.y + 20);

      // Topology branches
      ctx.strokeStyle = wireCol;
      ctx.lineWidth = 2.8;
      if (s.topology === 'series') {
        ctx.beginPath();
        ctx.moveTo(tl.x, tl.y);
        ctx.lineTo(tr.x, tr.y);
        ctx.lineTo(br.x, br.y);
        ctx.stroke();
        drawBoxResistor(-0.45, T, `R₁=${s.r1Ohm} Ω`, `U₁=${s.u1V.toFixed(2)} V`);
        drawBoxResistor(0.55, T, `R₂=${s.r2Ohm} Ω`, `U₂=${s.u2V.toFixed(2)} V`);
      } else {
        const branch1Y = T;
        const branch2Y = -0.05;
        ctx.beginPath();
        ctx.moveTo(tl.x, tl.y);
        ctx.lineTo(tr.x, tr.y);
        ctx.lineTo(br.x, br.y);
        const l2 = pt(-0.6, branch2Y);
        const r2 = pt(0.95, branch2Y);
        const lTop = pt(-0.6, branch1Y);
        const rTop = pt(0.95, branch1Y);
        ctx.moveTo(lTop.x, lTop.y);
        ctx.lineTo(l2.x, l2.y);
        ctx.lineTo(r2.x, r2.y);
        ctx.lineTo(rTop.x, rTop.y);
        ctx.stroke();
        drawBoxResistor(0.18, branch1Y, `R₁=${s.r1Ohm} Ω`, `I₁=${s.branch1CurrentA.toFixed(2)} A`);
        drawBoxResistor(0.18, branch2Y, `R₂=${s.r2Ohm} Ω`, `I₂=${s.branch2CurrentA.toFixed(2)} A`);
      }

      if (s.shortCircuit) {
        const scL = pt(-0.95, 0.2);
        const scR = pt(-0.95, -0.45);
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 4;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(pt(L, 0.2).x, scL.y);
        ctx.lineTo(scL.x, scL.y);
        ctx.lineTo(scR.x, scR.y);
        ctx.lineTo(pt(L, -0.45).x, scR.y);
        ctx.stroke();
        ctx.setLineDash([]);
        const warnP = pt(-0.95, -0.1);
        ctx.fillStyle = '#fb7185';
        ctx.font = labFont(12, vp, 700);
        ctx.textAlign = 'left';
        ctx.fillText('短路故障：无有限电流解！', warnP.x + 10, warnP.y + 4);
      }
    }

    if (activeLayers.has('meters')) {
      drawMeter(0.65, B, 'A', s.shortCircuit ? '超量程' : `I总=${s.totalCurrentA.toFixed(2)} A`, '#38bdf8');
      drawMeter(-1.05, T, 'V', `U=${s.totalVoltageV.toFixed(2)} V`, '#a78bfa');
    }

    if (activeLayers.has('readout')) {
      const anchor = pt(-1.35, -0.98);
      ctx.textAlign = 'left';
      ctx.fillStyle = s.shortCircuit ? '#fb7185' : ink;
      ctx.font = labFont(12, vp, 700);
      if (s.shortCircuit) {
        ctx.fillText('理想电源零欧姆短路故障：无有限电流解（非正常零电流），请断开 S 或取消短路！', anchor.x, anchor.y);
      } else if (!s.switchClosed) {
        ctx.fillText('开关断开（开路，R_eq=∞）：干路及各支路电流均为 0.00 A', anchor.x, anchor.y);
      } else if (s.topology === 'series') {
        ctx.fillText(`串联：R_eq=${(s.reqOhm ?? 0).toFixed(1)} Ω · I总=I₁=I₂=${s.totalCurrentA.toFixed(2)} A · U₁=${s.u1V.toFixed(2)} V, U₂=${s.u2V.toFixed(2)} V`, anchor.x, anchor.y);
      } else {
        ctx.fillText(`并联：R_eq=${(s.reqOhm ?? 0).toFixed(1)} Ω · I总=${s.totalCurrentA.toFixed(2)} A (I₁=${s.branch1CurrentA.toFixed(2)} A + I₂=${s.branch2CurrentA.toFixed(2)} A) · U₁=U₂=${s.emfV.toFixed(2)} V`, anchor.x, anchor.y);
      }
    }
  },
};

export default juniorSeriesParallelPlugin;
