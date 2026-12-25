import { worldToScreen, type ControlHandle, type DiagramIR, type FormulaDisplayItem, type SimulationPluginV2 } from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import { labFont } from '../textbookVisualKit.js';
import {
  applyOhmsLawAction,
  juniorOhmsLawEngine,
  type JuniorOhmsLawParams,
  type JuniorOhmsLawState,
} from './engine.js';

export const juniorOhmsLawPlugin: SimulationPluginV2<JuniorOhmsLawParams, JuniorOhmsLawState> = {
  meta: {
    id: 'junior-ohms-law',
    title: '欧姆定律与定值电阻 I–U 探究',
    textbookRef: '人教版 九年级物理 第十七章 第1–2节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },
  paramSchema: [
    { key: 'resistanceOhm', kind: 'number', label: '定值电阻 R', unit: 'Ω', min: 0, max: 50, step: 1, defaultValue: 10 },
    { key: 'voltageV', kind: 'number', label: '负载电压 U', unit: 'V', min: 0, max: 12, step: 0.5, defaultValue: 3 },
    {
      key: 'sampleInit',
      kind: 'select',
      label: '初始数据点',
      defaultValue: 'seeded-4pts',
      options: [
        { label: '预采 4 组点 (1–4 V)', value: 'seeded-4pts' },
        { label: '空白记录（手动逐点采集）', value: 'blank' },
      ],
    },
  ],
  presets: [
    {
      id: 'fixed-10ohm-iu-curve',
      name: '1. 10 Ω 定值电阻 I–U 图像 (3 V → 0.30 A)',
      description: '标准验收工况：横轴 U、纵轴 I，10 Ω 下 3 V 对应 0.30 A，斜率 0.100 A/V。',
      params: { resistanceOhm: 10, voltageV: 3, sampleInit: 'seeded-4pts' },
    },
    {
      id: 'fixed-20ohm-compare',
      name: '2. 20 Ω 定值电阻对比 (斜率 0.050 A/V)',
      description: '切换电阻后独立成组拟合，验证斜率 k = 1/R 减半且不与旧组混拟合。',
      params: { resistanceOhm: 20, voltageV: 6, sampleInit: 'seeded-4pts' },
    },
    {
      id: 'manual-blank-10ohm',
      name: '3. 空白记录手动逐点采集 (10 Ω)',
      description: '调节电压 U 后点击“采集当前 (U, I) 点”逐组绘制正比直线。',
      params: { resistanceOhm: 10, voltageV: 3, sampleInit: 'blank' },
    },
    {
      id: 'zero-resistance-limit',
      name: '4. 零阻值短路极限告警 (R = 0 Ω)',
      description: 'R = 0 时显式报错提示短路保护，不输出无穷大电流。',
      params: { resistanceOhm: 0, voltageV: 3, sampleInit: 'blank' },
    },
  ],
  actions: [
    { id: 'record-sample', label: '采集 (U, I) 点' },
    { id: 'clear-samples', label: '清空数据点' },
  ],
  classroomStatic: () => true,
  applyParamEdit: (state, _prevParams, nextParams, changedKeys) => {
    if (changedKeys.includes('sampleInit')) return { mode: 'reset' };
    if (changedKeys.every((key) => key === 'voltageV' || key === 'resistanceOhm')) {
      return {
        mode: 'reuse',
        nextState: juniorOhmsLawEngine.step(state, nextParams, 0).nextState,
      };
    }
    return { mode: 'reset' };
  },
  applyAction: (state, params, actionId) => ({
    nextState: applyOhmsLawAction(state, params, actionId),
    events: [],
    handled: actionId === 'record-sample' || actionId === 'clear-samples',
  }),
  engine: juniorOhmsLawEngine,
  defaultView: createSafeDefaultView({ minX: -2.3, maxX: 2.3, minY: -1.35, maxY: 1.35 }),
  layers: [
    { id: 'circuit', label: '伏安法测试电路', defaultVisible: true },
    { id: 'plot', label: 'I–U 图像与拟合直线', defaultVisible: true },
    { id: 'readout', label: '斜率与数据表', defaultVisible: true },
  ],
  telemetryChannels: [
    { key: 'currentA', label: '电流 I', unit: 'A', color: '#38bdf8' },
    { key: 'voltageV', label: '电压 U', unit: 'V', color: '#fbbf24' },
    { key: 'slopeAperV', label: '斜率 1/R', unit: 'A/V', color: '#34d399' },
  ],
  formatFormulas: (s): FormulaDisplayItem[] => {
    if (s.shortCircuit) {
      return [
        {
          id: 'ohms-short',
          label: '零阻值短路保护',
          latex: 'R = 0\\;\\Omega \\Rightarrow \\text{短路超界，无有限电流}',
          substitutedLatex: '\\text{请将 R 调至正值 } (R > 0)',
        },
      ];
    }
    const slopeTex =
      s.fitSlopeAperV !== null
        ? `k_{\\text{拟合}}=${s.fitSlopeAperV.toFixed(3)}\\,\\mathrm{A/V}`
        : `\\text{未拟合}\\;(1/R=${s.theoreticalSlopeAperV.toFixed(3)}\\,\\mathrm{A/V})`;
    return [
      {
        id: 'ohms-law',
        label: '定值电阻欧姆定律（I–U 正比）',
        latex: 'I = \\frac{U}{R},\\quad k = \\frac{\\Delta I}{\\Delta U} = \\frac{1}{R}',
        substitutedLatex: `U=${s.voltageV.toFixed(1)}\\,\\mathrm{V},\\; I=${s.currentA.toFixed(2)}\\,\\mathrm{A},\\; ${slopeTex},\\; n=${s.samples.length}`,
      },
    ];
  },
  getControlHandles: (_s, p): ControlHandle[] => [
    {
      id: 'voltage-slider-handle',
      label: `电压 U=${p.voltageV.toFixed(1)} V`,
      position: { x: 0.25 + (p.voltageV / 12) * 1.65, y: -0.78 },
      handleKind: 'point',
      requiredLayer: 'plot',
      color: '#fbbf24',
      showWhenIdle: false,
      onDrag: (wp) => ({
        voltageV: Math.max(0, Math.min(12, Math.round(((wp.x - 0.25) / 1.65) * 24) / 2)),
      }),
    },
  ],
  exportDiagramIR: (s): DiagramIR => ({
    width: 800,
    height: 460,
    viewBox: { minX: -2.2, maxX: 2.2, minY: -1.3, maxY: 1.3 },
    title: '定值电阻 I–U 图像',
    primitives: [
      { kind: 'line', x1: 0.2, y1: -0.7, x2: 1.9, y2: -0.7 },
      { kind: 'line', x1: 0.2, y1: -0.7, x2: 0.2, y2: 0.65 },
      { kind: 'text', x: 1.05, y: -0.95, text: 'U (V)', align: 'middle' },
      { kind: 'text', x: 0.05, y: 0.72, text: 'I (A)', align: 'middle' },
      { kind: 'text', x: -1.1, y: 0, text: s.shortCircuit ? 'R=0Ω 短路' : `R=${s.activeResistanceOhm}Ω, k=${s.theoreticalSlopeAperV.toFixed(3)}A/V`, align: 'middle' },
    ],
  }),
  renderCanvas: (ctx, s, _p, vp, activeLayers) => {
    const paper = vp.theme === 'projector';
    const ink = paper ? '#0f172a' : '#f1f5f9';
    const muted = paper ? '#475569' : '#94a3b8';
    const pt = (x: number, y: number) => worldToScreen(x, y, vp);

    // Left: Simple Volt-Ampere Circuit
    if (activeLayers.has('circuit')) {
      const lx = -1.95;
      const rx = -0.35;
      const ty = 0.25;
      const by = -0.55;
      const pTL = pt(lx, ty);
      const pTR = pt(rx, ty);
      const pBR = pt(rx, by);
      const pBL = pt(lx, by);
      ctx.strokeStyle = s.shortCircuit ? '#fb7185' : '#38bdf8';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(pTL.x, pTL.y);
      ctx.lineTo(pTR.x, pTR.y);
      ctx.lineTo(pBR.x, pBR.y);
      ctx.lineTo(pBL.x, pBL.y);
      ctx.closePath();
      ctx.stroke();

      // Fixed resistor R on top edge
      const rL = pt(-1.42, ty + 0.11);
      const rR = pt(-0.88, ty - 0.11);
      ctx.fillStyle = paper ? '#ffffff' : '#0f172a';
      ctx.strokeStyle = s.shortCircuit ? '#fb7185' : ink;
      ctx.fillRect(rL.x, rL.y, rR.x - rL.x, rR.y - rL.y);
      ctx.strokeRect(rL.x, rL.y, rR.x - rL.x, rR.y - rL.y);
      ctx.fillStyle = ink;
      ctx.font = labFont(12, vp, 700);
      ctx.textAlign = 'center';
      ctx.fillText(`R=${s.activeResistanceOhm} Ω`, (rL.x + rR.x) * 0.5, (rL.y + rR.y) * 0.5 + 4);

      // Voltmeter V across R
      const vC = pt(-1.15, ty + 0.34);
      ctx.strokeStyle = '#a78bfa';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(rL.x, (rL.y + rR.y) * 0.5);
      ctx.lineTo(rL.x, vC.y);
      ctx.lineTo(rR.x, vC.y);
      ctx.lineTo(rR.x, (rL.y + rR.y) * 0.5);
      ctx.stroke();
      ctx.fillStyle = paper ? '#ffffff' : '#0f172a';
      ctx.beginPath();
      ctx.arc(vC.x, vC.y, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#a78bfa';
      ctx.font = labFont(11, vp, 700);
      ctx.fillText('V', vC.x, vC.y + 4);
      ctx.fillStyle = ink;
      ctx.fillText(`U=${s.voltageV.toFixed(1)} V`, vC.x, vC.y - 20);

      // Ammeter A on bottom edge
      const aC = pt(-1.15, by);
      ctx.fillStyle = paper ? '#ffffff' : '#0f172a';
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(aC.x, aC.y, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#34d399';
      ctx.fillText('A', aC.x, aC.y + 4);
      ctx.fillStyle = s.shortCircuit ? '#fb7185' : ink;
      ctx.fillText(s.shortCircuit ? '短路!' : `I=${s.currentA.toFixed(2)} A`, aC.x, aC.y + 30);
    }

    // Right: Authentic I–U Graph (x = U [V], y = I [A]), title positioned safely BELOW ExperimentBanner
    if (activeLayers.has('plot')) {
      const x0 = 0.25;
      const y0 = -0.68;
      const plotW = 1.65;
      const plotH = 1.25;
      const o = pt(x0, y0);
      const xEnd = pt(x0 + plotW, y0);
      const yEnd = pt(x0, y0 + plotH);

      const uMax = 12;
      const iMax = Math.max(1.2, ...s.samples.map((p) => p.i), s.currentA, 0.01) * 1.1;
      const mapU = (u: number) => pt(x0 + (u / uMax) * plotW, y0).x;
      const mapI = (i: number) => pt(x0, y0 + Math.min(1, i / iMax) * plotH).y;

      // Axes background card
      ctx.fillStyle = paper ? 'rgba(241,245,249,0.75)' : 'rgba(15,23,42,0.55)';
      ctx.fillRect(o.x - 42, yEnd.y - 34, xEnd.x - o.x + 68, o.y - yEnd.y + 68);

      // Title safely inside plot card (well below banner!)
      ctx.fillStyle = ink;
      ctx.font = labFont(12, vp, 700);
      ctx.textAlign = 'left';
      ctx.fillText(`定值电阻 I–U 图像 (横轴 U / 纵轴 I)`, o.x, yEnd.y - 14);

      // Grid & ticks
      ctx.strokeStyle = paper ? 'rgba(15,23,42,0.12)' : 'rgba(148,163,184,0.18)';
      ctx.lineWidth = 1;
      for (const uTick of [0, 3, 6, 9, 12]) {
        const tx = mapU(uTick);
        ctx.beginPath();
        ctx.moveTo(tx, o.y);
        ctx.lineTo(tx, yEnd.y);
        ctx.stroke();
        ctx.fillStyle = muted;
        ctx.font = labFont(10, vp, 500);
        ctx.textAlign = 'center';
        ctx.fillText(String(uTick), tx, o.y + 15);
      }
      ctx.fillStyle = ink;
      ctx.font = labFont(11, vp, 600);
      ctx.fillText('U (V)', (o.x + xEnd.x) * 0.5, o.y + 30);

      for (let k = 0; k <= 4; k++) {
        const iv = (iMax * k) / 4;
        const ty = mapI(iv);
        ctx.beginPath();
        ctx.moveTo(o.x, ty);
        ctx.lineTo(xEnd.x, ty);
        ctx.stroke();
        ctx.fillStyle = muted;
        ctx.font = labFont(10, vp, 500);
        ctx.textAlign = 'right';
        ctx.fillText(iv.toFixed(2), o.x - 6, ty + 3);
      }

      // Solid axes
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(o.x, yEnd.y);
      ctx.lineTo(o.x, o.y);
      ctx.lineTo(xEnd.x, o.y);
      ctx.stroke();

      // Archived previous resistance groups (dashed faded, never mixed!)
      for (const grp of s.archivedGroups) {
        ctx.strokeStyle = 'rgba(148,163,184,0.5)';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(mapU(0), mapI(0));
        ctx.lineTo(mapU(uMax), mapI(grp.slopeAperV * uMax));
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Active group linear fit (solid sky blue)
      if (!s.shortCircuit && s.fitSlopeAperV !== null) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(mapU(0), mapI(0));
        ctx.lineTo(mapU(uMax), mapI(s.fitSlopeAperV * uMax));
        ctx.stroke();
      } else if (!s.shortCircuit) {
        ctx.strokeStyle = 'rgba(56,189,248,0.4)';
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(mapU(0), mapI(0));
        ctx.lineTo(mapU(uMax), mapI(s.theoreticalSlopeAperV * uMax));
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Active scatter points
      for (const sample of s.samples) {
        const sx = mapU(sample.u);
        const sy = mapI(sample.i);
        ctx.fillStyle = '#34d399';
        ctx.beginPath();
        ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Current operating point marker
      if (!s.shortCircuit) {
        const cx = mapU(s.voltageV);
        const cy = mapI(s.currentA);
        ctx.fillStyle = '#fbbf24';
        ctx.strokeStyle = paper ? '#0f172a' : '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx, cy, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = ink;
        ctx.font = labFont(11, vp, 700);
        ctx.textAlign = 'left';
        ctx.fillText(`(${s.voltageV.toFixed(1)} V, ${s.currentA.toFixed(2)} A)`, Math.min(xEnd.x - 95, cx + 10), Math.min(o.y - 8, cy + 18));
      }
    }

    if (activeLayers.has('readout')) {
      const anchor = pt(-1.95, -0.92);
      ctx.textAlign = 'left';
      ctx.fillStyle = s.shortCircuit ? '#fb7185' : ink;
      ctx.font = labFont(12, vp, 700);
      if (s.shortCircuit) {
        ctx.fillText('R = 0 Ω 短路保护：无有限电流解，禁止记录无效点或混入拟合。', anchor.x, anchor.y);
      } else {
        const slopeStr = s.fitSlopeAperV !== null ? `${s.fitSlopeAperV.toFixed(3)} A/V` : '待采点（未拟合）';
        ctx.fillText(`当前 R=${s.activeResistanceOhm} Ω · 采样点数 n=${s.samples.length} · 拟合斜率=${slopeStr} · 理论 1/R=${s.theoreticalSlopeAperV.toFixed(3)} A/V`, anchor.x, anchor.y);
        // Compact sample data table underneath the circuit/readout line
        const rowAnchor = pt(-1.95, -1.09);
        ctx.font = labFont(10.5, vp, 500);
        ctx.fillStyle = muted;
        if (s.samples.length === 0) {
          ctx.fillText('已录数据表：(空) — 调电压后点击「采集 (U, I) 点」', rowAnchor.x, rowAnchor.y);
        } else {
          const pairs = s.samples.slice(0, 6).map((ptItem) => `(${ptItem.u.toFixed(1)}V, ${ptItem.i.toFixed(2)}A)`).join('  ');
          const more = s.samples.length > 6 ? `  …共${s.samples.length}点` : '';
          ctx.fillText(`已录数据表 [R=${s.activeResistanceOhm}Ω]: ${pairs}${more}`, rowAnchor.x, rowAnchor.y);
        }
      }
    }
  },
};

export default juniorOhmsLawPlugin;
