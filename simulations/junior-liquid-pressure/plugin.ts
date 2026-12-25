import { worldToScreen, type ControlHandle, type DiagramIR, type FormulaDisplayItem, type SimulationPluginV2 } from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import { labFont } from '../textbookVisualKit.js';
import { liquidPressureEngine, type LiquidPressureParams, type LiquidPressureState } from './engine.js';

const LIQUID_SURF_Y = 0.52;
const LIQUID_SCALE_WORLD_PER_M = 1.9;
const LIQUID_MAX_DEPTH_M = 0.6;
const LIQUID_BOT_Y = LIQUID_SURF_Y - LIQUID_MAX_DEPTH_M * LIQUID_SCALE_WORLD_PER_M;

export const juniorLiquidPressurePlugin: SimulationPluginV2<LiquidPressureParams, LiquidPressureState> = {
  meta: {
    id: 'junior-liquid-pressure',
    title: '液体压强与连通器液位',
    textbookRef: '人教版 八年级下册 第九章 第2节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },
  paramSchema: [
    {
      key: 'vesselShape',
      kind: 'select',
      label: '容器形状',
      defaultValue: 'cylinder',
      options: [
        { label: '直柱形开口容器', value: 'cylinder' },
        { label: '上宽下窄开口容器', value: 'flared' },
        { label: '上窄下宽开口容器', value: 'narrow' },
        { label: '连通器（多支管液位等高）', value: 'communicating' },
      ],
    },
    { key: 'liquidDensityKgM3', kind: 'number', label: '液体密度 ρ', unit: 'kg/m³', min: 600, max: 1600, step: 50, defaultValue: 1000 },
    { key: 'depthM', kind: 'number', label: '探头水深 h', unit: 'm', min: 0, max: 0.5, step: 0.05, defaultValue: 0.2 },
  ],
  presets: [
    {
      id: 'water-20cm-1960pa',
      name: '1. 水深 0.20 m (表压 1960 Pa)',
      description: '标准验收工况：开口静止纯水在 h=0.20 m 处表压 p=ρgh=1960 Pa。',
      params: { vesselShape: 'cylinder', liquidDensityKgM3: 1000, depthM: 0.2 },
    },
    {
      id: 'vessel-shape-compare',
      name: '2. 上宽下窄容器（同深表压不变）',
      description: '改变容器形状但保持液面与探头深度不变，表压与 U 形管液面差严格不变。',
      params: { vesselShape: 'flared', liquidDensityKgM3: 1000, depthM: 0.2 },
    },
    {
      id: 'communicating-vessels',
      name: '3. 连通器（静止时各支管液面等高）',
      description: '同种静止液体在开口连通器中自由液面处于同一水平面。',
      params: { vesselShape: 'communicating', liquidDensityKgM3: 1000, depthM: 0.2 },
    },
  ],
  engine: liquidPressureEngine,
  classroomStatic: () => true,
  defaultView: createSafeDefaultView({ minX: -1.5, maxX: 1.6, minY: -0.85, maxY: 0.9 }),
  layers: [
    { id: 'vessel', label: '开口容器与液面', defaultVisible: true },
    { id: 'probe', label: '压强探头与 U 形管', defaultVisible: true },
    { id: 'readout', label: '表压读数', defaultVisible: true },
  ],
  telemetryChannels: [
    { key: 'gaugePressurePa', label: '表压 p', unit: 'Pa', color: '#38bdf8' },
    { key: 'manometerDiffCm', label: 'U形管液位差', unit: 'cm', color: '#fbbf24' },
  ],
  formatFormulas: (s, p): FormulaDisplayItem[] => [
    {
      id: 'hydrostatic',
      label: '液体内部表压公式（开口容器，不含大气压）',
      latex: 'p = \\rho g h',
      substitutedLatex: `p = ${p.liquidDensityKgM3.toFixed(0)} \\times 9.8 \\times ${s.depthM.toFixed(2)} = ${s.gaugePressurePa.toFixed(0)}\\,\\mathrm{Pa}`,
    },
  ],
  getControlHandles: (_s, p): ControlHandle[] => [
    {
      id: 'probe-depth',
      label: `拖动探头深度 h=${p.depthM.toFixed(2)} m`,
      position: { x: -0.35, y: LIQUID_SURF_Y - p.depthM * LIQUID_SCALE_WORLD_PER_M },
      handleKind: 'point',
      requiredLayer: 'probe',
      color: '#fbbf24',
      showWhenIdle: false,
      onDrag: (wp) => ({ depthM: Math.max(0, Math.min(0.5, Math.round(((LIQUID_SURF_Y - wp.y) / LIQUID_SCALE_WORLD_PER_M) * 20) / 20)) }),
    },
  ],
  exportDiagramIR: (s, p): DiagramIR => ({
    width: 800,
    height: 480,
    viewBox: { minX: -1.4, maxX: 1.4, minY: -0.8, maxY: 0.9 },
    title: '液体压强与连通器液位',
    primitives: [
      { kind: 'line', x1: -0.8, y1: LIQUID_BOT_Y, x2: 0.2, y2: LIQUID_BOT_Y },
      { kind: 'line', x1: -0.8, y1: LIQUID_SURF_Y, x2: 0.2, y2: LIQUID_SURF_Y, dashed: true },
      { kind: 'circle', cx: -0.35, cy: LIQUID_SURF_Y - s.depthM * LIQUID_SCALE_WORLD_PER_M, r: 0.05 },
      { kind: 'text', x: 0.4, y: 0.1, text: `p=${s.gaugePressurePa.toFixed(0)}Pa (h=${p.depthM.toFixed(2)}m)`, align: 'start' },
    ],
  }),
  renderCanvas: (ctx, s, p, vp, activeLayers) => {
    const paper = vp.theme === 'projector';
    const ink = paper ? '#0f172a' : '#f1f5f9';
    const muted = paper ? '#475569' : '#94a3b8';
    const surfY = LIQUID_SURF_Y;
    const botY = LIQUID_BOT_Y;

    if (activeLayers.has('vessel')) {
      const topHalf = p.vesselShape === 'flared' ? 0.68 : p.vesselShape === 'narrow' ? 0.28 : 0.48;
      const botHalf = 0.48;
      const vcx = -0.35;
      ctx.fillStyle = paper ? 'rgba(14,165,233,0.28)' : 'rgba(56,189,248,0.26)';
      ctx.strokeStyle = paper ? '#334155' : '#cbd5e1';
      ctx.lineWidth = 3;

      if (p.vesselShape === 'communicating') {
        const left = worldToScreen(-0.94, botY, vp);
        const right = worldToScreen(0.24, botY, vp);
        const pipeTop = worldToScreen(-0.94, botY + 0.12, vp);
        // Connecting horizontal manifold at the BOTTOM of the communicating vessels
        ctx.fillRect(left.x, pipeTop.y, right.x - left.x, left.y - pipeTop.y);
        ctx.strokeRect(left.x, pipeTop.y, right.x - left.x, left.y - pipeTop.y);
        [-0.85, -0.35, 0.15].forEach((tx, idx) => {
          const w = idx === 1 ? 0.14 : 0.09;
          const p0 = worldToScreen(tx - w, surfY, vp);
          const p1 = worldToScreen(tx + w, botY, vp);
          ctx.fillRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
          ctx.strokeRect(p0.x, p0.y - 24, p1.x - p0.x, p1.y - p0.y + 24);
        });
      } else {
        const tl = worldToScreen(vcx - topHalf, surfY, vp);
        const tr = worldToScreen(vcx + topHalf, surfY, vp);
        const bl = worldToScreen(vcx - botHalf, botY, vp);
        const br = worldToScreen(vcx + botHalf, botY, vp);
        ctx.beginPath();
        ctx.moveTo(tl.x, tl.y);
        ctx.lineTo(tr.x, tr.y);
        ctx.lineTo(br.x, br.y);
        ctx.lineTo(bl.x, bl.y);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = paper ? '#0284c7' : '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(tl.x, tl.y);
        ctx.lineTo(tr.x, tr.y);
        ctx.stroke();
        ctx.strokeStyle = paper ? '#334155' : '#cbd5e1';
        ctx.beginPath();
        ctx.moveTo(tl.x, tl.y - 18);
        ctx.lineTo(bl.x, bl.y);
        ctx.lineTo(br.x, br.y);
        ctx.lineTo(tr.x, tr.y - 18);
        ctx.stroke();
      }
    }

    if (activeLayers.has('probe')) {
      const py = surfY - s.depthM * 1.9;
      const probe = worldToScreen(-0.35, py, vp);
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(probe.x, probe.y, 10, 0, Math.PI * 2);
      ctx.fill();

      // U-tube manometer
      const uxL = 0.55;
      const uxR = 0.85;
      const uTop = 0.55;
      const uBot = -0.55;
      const pLT = worldToScreen(uxL, uTop, vp);
      const pLB = worldToScreen(uxL, uBot, vp);
      const pRB = worldToScreen(uxR, uBot, vp);
      const pRT = worldToScreen(uxR, uTop, vp);
      const halfDiff = Math.min(0.42, (s.manometerDiffCm / 60) * 0.42);
      const leftLvl = worldToScreen(uxL, -halfDiff, vp);
      const rightLvl = worldToScreen(uxR, halfDiff, vp);

      ctx.strokeStyle = paper ? '#334155' : '#cbd5e1';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(pLT.x, pLT.y);
      ctx.lineTo(pLB.x, pLB.y);
      ctx.lineTo(pRB.x, pRB.y);
      ctx.lineTo(pRT.x, pRT.y);
      ctx.stroke();

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(pLB.x, leftLvl.y);
      ctx.lineTo(pLB.x, pLB.y);
      ctx.lineTo(pRB.x, pRB.y);
      ctx.lineTo(pRB.x, rightLvl.y);
      ctx.stroke();

      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(probe.x, probe.y);
      ctx.lineTo(pLT.x, pLT.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = ink;
      ctx.font = labFont(11, vp, 600);
      ctx.textAlign = 'center';
      ctx.fillText(`Δh=${s.manometerDiffCm.toFixed(1)} cm（缩尺）`, (pLT.x + pRT.x) * 0.5, pLB.y + 18);
    }

    if (activeLayers.has('readout')) {
      const anchor = worldToScreen(-0.94, botY - 0.14, vp);
      ctx.textAlign = 'left';
      ctx.fillStyle = ink;
      ctx.font = labFont(12, vp, 700);
      ctx.fillText(`深度 h=${s.depthM.toFixed(2)} m · 表压 p=${s.gaugePressurePa.toFixed(0)} Pa · U形管高度差 Δh=${s.manometerDiffCm.toFixed(1)} cm`, anchor.x, anchor.y);
      ctx.fillStyle = muted;
      ctx.font = labFont(11, vp, 500);
      ctx.fillText('开口容器自由液面表压 = 0 Pa（不含大气压；等深处表压相同）', anchor.x, anchor.y + 20);
    }
  },
};

export default juniorLiquidPressurePlugin;
