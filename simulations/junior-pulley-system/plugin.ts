import { worldToScreen, type ControlHandle, type DiagramIR, type FormulaDisplayItem, type SimulationPluginV2 } from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import { drawCrispVector, labFont } from '../textbookVisualKit.js';
import { pulleySystemEngine, type PulleySystemParams, type PulleySystemState } from './engine.js';

const PULLEY_WORLD_PER_M = 0.45;
const FIX_PULLEY_Y = 0.85;
const MOV_PULLEY_BASE_Y = -0.35;
const FREE_END_BASE_Y = 0.5;
const FREE_END_X = 0.62;

function getPulleyGeometry(p: PulleySystemParams) {
  const n = Math.max(1, Math.min(4, Math.round(Number.isFinite(p.supportingStrands) ? p.supportingStrands : 2)));
  const h = Math.max(0, Math.min(0.6, Number.isFinite(p.liftHeightM) ? p.liftHeightM : 0.2));
  const movY = MOV_PULLEY_BASE_Y + h * PULLEY_WORLD_PER_M;
  const ropeEndY = FREE_END_BASE_Y - n * h * PULLEY_WORLD_PER_M;
  return { n, h, fixY: FIX_PULLEY_Y, movY, ropeEndX: FREE_END_X, ropeEndY };
}

export const juniorPulleySystemPlugin: SimulationPluginV2<PulleySystemParams, PulleySystemState> = {
  meta: {
    id: 'junior-pulley-system',
    title: '滑轮组省力与绳端位移关系',
    textbookRef: '人教版 八年级下册 第十二章 第2节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },
  paramSchema: [
    { key: 'supportingStrands', kind: 'number', label: '承重绳股数 n', min: 1, max: 4, step: 1, defaultValue: 2 },
    { key: 'loadWeightN', kind: 'number', label: '重物重力 G', unit: 'N', min: 20, max: 200, step: 10, defaultValue: 100 },
    { key: 'movablePulleyWeightN', kind: 'number', label: '动滑轮自重 G动', unit: 'N', min: 0, max: 60, step: 5, defaultValue: 0 },
    { key: 'liftHeightM', kind: 'number', label: '提升高度 h', unit: 'm', min: 0, max: 0.6, step: 0.05, defaultValue: 0.2 },
  ],
  presets: [
    {
      id: 'two-strand-ideal-100n',
      name: '1. 理想两股提升 100 N (F=50 N, s=0.4 m)',
      description: '标准验收工况：n=2、G动=0、提升 0.20 m 拉绳 0.40 m。',
      params: { supportingStrands: 2, loadWeightN: 100, movablePulleyWeightN: 0, liftHeightM: 0.2 },
    },
    {
      id: 'two-strand-with-movable-weight',
      name: '2. 计入动滑轮自重 20 N (η=83.3%)',
      description: '加入动滑轮自重后拉力增至 60 N，机械效率降为 83.3%。',
      params: { supportingStrands: 2, loadWeightN: 100, movablePulleyWeightN: 20, liftHeightM: 0.2 },
    },
    {
      id: 'fixed-pulley-n1',
      name: '3. 单个定滑轮 (n=1, F=G, s=h)',
      description: '定滑轮只改变力的方向，不省力也不费距离。',
      params: { supportingStrands: 1, loadWeightN: 100, movablePulleyWeightN: 0, liftHeightM: 0.2 },
    },
  ],
  engine: pulleySystemEngine,
  classroomStatic: () => true,
  defaultView: createSafeDefaultView({ minX: -1.2, maxX: 1.6, minY: -1.1, maxY: 1.48 }),
  layers: [
    { id: 'apparatus', label: '滑轮与绳路', defaultVisible: true },
    { id: 'vectors', label: '拉力与重力矢量', defaultVisible: true },
    { id: 'readout', label: '功与效率读数', defaultVisible: true },
  ],
  telemetryChannels: [
    { key: 'pullForceN', label: '拉力 F', unit: 'N', color: '#38bdf8' },
    { key: 'ropePullDistanceM', label: '拉绳 s', unit: 'm', color: '#fbbf24' },
    { key: 'efficiency', label: '效率 η', unit: '', color: '#34d399' },
  ],
  formatFormulas: (s, p): FormulaDisplayItem[] => [
    {
      id: 'pulley-law',
      label: '滑轮组力与距离关系',
      latex: 'F = \\frac{G + G_{\\text{动}}}{n},\\quad s = nh',
      substitutedLatex: `F=${s.pullForceN.toFixed(1)}\\,\\mathrm{N},\\quad s=${s.ropePullDistanceM.toFixed(2)}\\,\\mathrm{m}\\;(n=${Math.round(p.supportingStrands)})`,
    },
  ],
  getControlHandles: (_s, p): ControlHandle[] => {
    const geom = getPulleyGeometry(p);
    return [
      {
        id: 'rope-end',
        label: `拖动绳端 (h=${geom.h.toFixed(2)} m, s=${(geom.n * geom.h).toFixed(2)} m)`,
        position: { x: geom.ropeEndX, y: geom.ropeEndY },
        handleKind: 'point',
        requiredLayer: 'apparatus',
        color: '#38bdf8',
        showWhenIdle: false,
        onDrag: (wp) => ({
          liftHeightM: Math.max(0, Math.min(0.6, Math.round(((FREE_END_BASE_Y - wp.y) / (geom.n * PULLEY_WORLD_PER_M)) * 20) / 20)),
        }),
      },
    ];
  },
  exportDiagramIR: (s, p): DiagramIR => {
    const geom = getPulleyGeometry(p);
    return {
      width: 800,
      height: 520,
      viewBox: { minX: -1.2, maxX: 1.4, minY: -1.2, maxY: 1.2 },
      title: '滑轮组省力与绳端位移关系',
      primitives: [
        { kind: 'line', x1: -0.6, y1: 1.05, x2: 0.6, y2: 1.05 },
        { kind: 'circle', cx: 0, cy: geom.fixY, r: 0.12 },
        { kind: 'line', x1: geom.ropeEndX, y1: geom.fixY, x2: geom.ropeEndX, y2: geom.ropeEndY },
        { kind: 'block', cx: 0, cy: geom.n >= 2 ? geom.movY - 0.25 : geom.movY - 0.12, width: 0.4, height: 0.28, label: `G=${p.loadWeightN}N` },
        { kind: 'text', x: 0.72, y: geom.ropeEndY, text: `F=${s.pullForceN.toFixed(1)}N (n=${geom.n}, s=${s.ropePullDistanceM.toFixed(2)}m)`, align: 'start' },
      ],
    };
  },
  renderCanvas: (ctx, s, p, vp, activeLayers) => {
    const paper = vp.theme === 'projector';
    const ink = paper ? '#0f172a' : '#f1f5f9';
    const muted = paper ? '#475569' : '#94a3b8';
    const geom = getPulleyGeometry(p);
    const { n } = geom;
    const fixS = worldToScreen(0, geom.fixY, vp);
    const movS = worldToScreen(0, geom.movY, vp);
    const endS = worldToScreen(geom.ropeEndX, geom.ropeEndY, vp);
    const ceilL = worldToScreen(-0.55, 1.08, vp);
    const ceilR = worldToScreen(0.55, 1.08, vp);

    if (activeLayers.has('apparatus')) {
      ctx.strokeStyle = paper ? '#334155' : '#cbd5e1';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(ceilL.x, ceilL.y);
      ctx.lineTo(ceilR.x, ceilR.y);
      ctx.stroke();

      // Fixed pulley
      ctx.fillStyle = paper ? '#cbd5e1' : '#334155';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(fixS.x, fixS.y, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(fixS.x, fixS.y - 24);
      ctx.lineTo(fixS.x, ceilL.y);
      ctx.stroke();

      // Draw supporting rope strands
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.4;
      for (let i = 0; i < n; i++) {
        const offset = (i - (n - 1) * 0.5) * 18;
        ctx.beginPath();
        ctx.moveTo(fixS.x + offset, fixS.y);
        ctx.lineTo(movS.x + offset, n === 1 ? movS.y + 8 : movS.y);
        ctx.stroke();
      }
      // Free rope end strictly obeys s = n * h in uniform world scale
      ctx.beginPath();
      ctx.moveTo(fixS.x + 24, fixS.y);
      ctx.lineTo(endS.x, endS.y);
      ctx.stroke();

      if (n >= 2) {
        ctx.fillStyle = paper ? '#e2e8f0' : '#475569';
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(movS.x, movS.y, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Load block
      const blockTop = n >= 2 ? movS.y + 28 : movS.y;
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = paper ? '#0f172a' : '#f8fafc';
      ctx.lineWidth = 2;
      ctx.fillRect(movS.x - 36, blockTop, 72, 48);
      ctx.strokeRect(movS.x - 36, blockTop, 72, 48);
      ctx.fillStyle = '#ffffff';
      ctx.font = labFont(12, vp, 700);
      ctx.textAlign = 'center';
      ctx.fillText(`G=${p.loadWeightN.toFixed(0)} N`, movS.x, blockTop + 28);

      if (activeLayers.has('vectors')) {
        drawCrispVector(ctx, endS.x, endS.y, endS.x, endS.y + 52, '#38bdf8', `F=${s.pullForceN.toFixed(1)} N`, paper, vp);
      }
    }

    if (activeLayers.has('readout')) {
      ctx.textAlign = 'left';
      ctx.fillStyle = ink;
      ctx.font = labFont(12, vp, 700);
      ctx.fillText(`承重股数 n=${n} · 拉力 F=${s.pullForceN.toFixed(1)} N · 效率 η=${(s.efficiency * 100).toFixed(1)}%`, 20, 108);
      ctx.fillStyle = muted;
      ctx.font = labFont(11, vp, 500);
      ctx.fillText(`提升 h=${s.liftHeightM.toFixed(2)} m · 拉绳 s=${s.ropePullDistanceM.toFixed(2)} m · W有=${s.usefulWorkJ.toFixed(1)} J · W总=${s.totalWorkJ.toFixed(1)} J`, 20, 130);
    }
  },
};

export default juniorPulleySystemPlugin;
