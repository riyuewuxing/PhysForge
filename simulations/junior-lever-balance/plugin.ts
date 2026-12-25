import { worldToScreen, type ControlHandle, type DiagramIR, type ForceVectorItem, type FormulaDisplayItem, type SimulationPluginV2 } from '@physforge/sim-sdk';
import { degToRad } from '@physforge/physics-core';
import { createSafeDefaultView } from '../textbookFraming.js';
import { drawCrispVector, labFont } from '../textbookVisualKit.js';
import { leverBalanceEngine, type LeverBalanceParams, type LeverBalanceState } from './engine.js';

export const juniorLeverBalancePlugin: SimulationPluginV2<LeverBalanceParams, LeverBalanceState> = {
  meta: {
    id: 'junior-lever-balance',
    title: '杠杆平衡条件与力臂探究',
    textbookRef: '人教版 八年级下册 第十二章 第1节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },
  paramSchema: [
    { key: 'fulcrumX', kind: 'number', label: '支点偏移 x_O', unit: 'm', min: -0.15, max: 0.15, step: 0.05, defaultValue: 0 },
    { key: 'leftForceN', kind: 'number', label: '左侧拉力 F₁', unit: 'N', min: 0, max: 10, step: 0.5, defaultValue: 2 },
    { key: 'leftArmM', kind: 'number', label: '左侧挂点 L₁', unit: 'm', min: 0.05, max: 0.45, step: 0.05, defaultValue: 0.3 },
    { key: 'leftAngleDeg', kind: 'number', label: '左侧偏角 θ₁ (90°沿杆)', unit: '°', min: 0, max: 90, step: 5, defaultValue: 0 },
    { key: 'rightForceN', kind: 'number', label: '右侧拉力 F₂', unit: 'N', min: 0, max: 10, step: 0.5, defaultValue: 3 },
    { key: 'rightArmM', kind: 'number', label: '右侧挂点 L₂', unit: 'm', min: 0.05, max: 0.45, step: 0.05, defaultValue: 0.2 },
    { key: 'rightAngleDeg', kind: 'number', label: '右侧偏角 θ₂ (90°沿杆)', unit: '°', min: 0, max: 90, step: 5, defaultValue: 0 },
  ],
  presets: [
    {
      id: 'balanced-2n-3n',
      name: '1. 经典平衡 (2 N×0.30 m = 3 N×0.20 m)',
      description: '支点居中、垂直向下施力，左侧与右侧力矩大小相等方向相反。',
      params: { fulcrumX: 0, leftForceN: 2, leftArmM: 0.3, leftAngleDeg: 0, rightForceN: 3, rightArmM: 0.2, rightAngleDeg: 0 },
    },
    {
      id: 'along-rod-zero-torque',
      name: '2. 沿杆施力零力矩 (θ = 90°)',
      description: '力作用线经过支点时垂直力臂为 0，转矩严格为 0。',
      params: { fulcrumX: 0, leftForceN: 4, leftArmM: 0.3, leftAngleDeg: 90, rightForceN: 0, rightArmM: 0.2, rightAngleDeg: 0 },
    },
    {
      id: 'unbalanced-fulcrum-shift',
      name: '3. 移动支点破坏平衡',
      description: '将支点向右偏移 0.05 m，左侧力臂增大导致逆时针倾斜。',
      params: { fulcrumX: 0.05, leftForceN: 2, leftArmM: 0.3, leftAngleDeg: 0, rightForceN: 3, rightArmM: 0.2, rightAngleDeg: 0 },
    },
  ],
  engine: leverBalanceEngine,
  defaultView: createSafeDefaultView({ minX: -0.65, maxX: 0.65, minY: -0.42, maxY: 0.34 }),
  layers: [
    { id: 'lever', label: '杠杆与支点', defaultVisible: true },
    { id: 'vectors', label: '力矢量与垂直力臂', defaultVisible: true },
    { id: 'readout', label: '力矩读数', defaultVisible: true },
  ],
  telemetryChannels: [
    { key: 'leftTorqueNm', label: '左力矩 τ₁', unit: 'N·m', color: '#38bdf8' },
    { key: 'rightTorqueNm', label: '右力矩 τ₂', unit: 'N·m', color: '#fbbf24' },
    { key: 'netTorqueNm', label: '净力矩 Στ', unit: 'N·m', color: '#fb7185' },
  ],
  formatFormulas: (s): FormulaDisplayItem[] => [
    {
      id: 'lever-law',
      label: '杠杆平衡条件',
      latex: 'F_1 d_1 = F_2 d_2,\\quad d = r|\\cos\\theta|',
      substitutedLatex: `\\tau_1=${s.leftTorqueNm.toFixed(2)}\\,\\mathrm{N\\cdot m},\\;\\tau_2=${s.rightTorqueNm.toFixed(2)}\\,\\mathrm{N\\cdot m},\\;\\Sigma\\tau=${s.netTorqueNm.toFixed(2)}\\,\\mathrm{N\\cdot m}`,
    },
  ],
  getControlHandles: (s, p): ControlHandle[] => {
    const cosT = Math.cos(s.tiltRad);
    const sinT = Math.sin(s.tiltRad);
    const leftDx = -p.leftArmM - p.fulcrumX;
    const rightDx = p.rightArmM - p.fulcrumX;
    return [
      {
        id: 'fulcrum',
        label: `支点 x=${p.fulcrumX.toFixed(2)} m`,
        position: { x: p.fulcrumX, y: -0.05 },
        handleKind: 'point',
        requiredLayer: 'lever',
        color: '#34d399',
        showWhenIdle: false,
        onDrag: (wp) => ({ fulcrumX: Math.max(-0.15, Math.min(0.15, Math.round(wp.x * 20) / 20)) }),
      },
      {
        id: 'left-load',
        label: `左挂点 ${p.leftArmM.toFixed(2)} m`,
        position: { x: p.fulcrumX + leftDx * cosT, y: leftDx * sinT },
        handleKind: 'point',
        requiredLayer: 'lever',
        color: '#38bdf8',
        showWhenIdle: false,
        onDrag: (wp) => ({ leftArmM: Math.max(0.05, Math.min(0.45, Math.round(Math.abs(wp.x) * 20) / 20)) }),
      },
      {
        id: 'right-load',
        label: `右挂点 ${p.rightArmM.toFixed(2)} m`,
        position: { x: p.fulcrumX + rightDx * cosT, y: rightDx * sinT },
        handleKind: 'point',
        requiredLayer: 'lever',
        color: '#fbbf24',
        showWhenIdle: false,
        onDrag: (wp) => ({ rightArmM: Math.max(0.05, Math.min(0.45, Math.round(Math.abs(wp.x) * 20) / 20)) }),
      },
    ];
  },
  getForceVectors: (s, p): ForceVectorItem[] => {
    const cosT = Math.cos(s.tiltRad);
    const sinT = Math.sin(s.tiltRad);
    const leftDx = -p.leftArmM - p.fulcrumX;
    const rightDx = p.rightArmM - p.fulcrumX;
    return [
      { id: 'f1', label: 'F₁', origin: { x: p.fulcrumX + leftDx * cosT, y: leftDx * sinT }, force: { x: p.leftForceN * Math.sin(degToRad(p.leftAngleDeg)), y: -p.leftForceN * Math.cos(degToRad(p.leftAngleDeg)) }, color: '#38bdf8', unit: 'N' },
      { id: 'f2', label: 'F₂', origin: { x: p.fulcrumX + rightDx * cosT, y: rightDx * sinT }, force: { x: p.rightForceN * Math.sin(degToRad(p.rightAngleDeg)), y: -p.rightForceN * Math.cos(degToRad(p.rightAngleDeg)) }, color: '#fbbf24', unit: 'N' },
    ];
  },
  exportDiagramIR: (s, p): DiagramIR => ({
    width: 800,
    height: 460,
    viewBox: { minX: -0.6, maxX: 0.6, minY: -0.4, maxY: 0.35 },
    title: '杠杆平衡条件探究',
    primitives: [
      { kind: 'line', x1: -0.5, y1: 0, x2: 0.5, y2: 0 },
      { kind: 'text', x: p.fulcrumX, y: -0.1, text: 'O', align: 'middle' },
      { kind: 'text', x: -p.leftArmM, y: -0.14, text: `F₁=${p.leftForceN}N`, align: 'middle' },
      { kind: 'text', x: p.rightArmM, y: -0.14, text: `F₂=${p.rightForceN}N`, align: 'middle' },
      { kind: 'text', x: 0, y: 0.2, text: `Στ=${s.netTorqueNm.toFixed(2)}N·m`, align: 'middle' },
    ],
  }),
  renderCanvas: (ctx, s, p, vp, activeLayers) => {
    const paper = vp.theme === 'projector';
    const ink = paper ? '#0f172a' : '#f1f5f9';
    const pivotW = { x: p.fulcrumX, y: 0 };
    const pivotS = worldToScreen(pivotW.x, pivotW.y, vp);
    const cosT = Math.cos(s.tiltRad);
    const sinT = Math.sin(s.tiltRad);
    const mapBar = (dx: number) => worldToScreen(pivotW.x + dx * cosT, pivotW.y + dx * sinT, vp);

    if (activeLayers.has('lever')) {
      // Fulcrum triangle
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.moveTo(pivotS.x, pivotS.y);
      ctx.lineTo(pivotS.x - 18, pivotS.y + 34);
      ctx.lineTo(pivotS.x + 18, pivotS.y + 34);
      ctx.closePath();
      ctx.fill();

      // Lever beam
      const bL = mapBar(-0.5 - p.fulcrumX);
      const bR = mapBar(0.5 - p.fulcrumX);
      ctx.strokeStyle = paper ? '#1e293b' : '#f8fafc';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bL.x, bL.y);
      ctx.lineTo(bR.x, bR.y);
      ctx.stroke();

      // Ruler ticks every 0.1 m
      ctx.strokeStyle = paper ? '#64748b' : '#0f172a';
      ctx.lineWidth = 1.5;
      for (let k = -4; k <= 4; k++) {
        const tp = mapBar(k * 0.1 - p.fulcrumX);
        ctx.beginPath();
        ctx.moveTo(tp.x, tp.y - 4);
        ctx.lineTo(tp.x, tp.y + 4);
        ctx.stroke();
      }
    }

    if (activeLayers.has('vectors')) {
      const drawLoad = (dx: number, fN: number, angDeg: number, color: string, label: string) => {
        if (fN <= 0.001) return;
        const pAttach = mapBar(dx);
        const rad = degToRad(angDeg);
        const len = Math.max(24, Math.min(96, fN * 18));
        drawCrispVector(ctx, pAttach.x, pAttach.y, pAttach.x + Math.sin(rad) * len, pAttach.y + Math.cos(rad) * len, color, `${label}=${fN.toFixed(1)}N`, paper, vp);
      };
      drawLoad(-p.leftArmM - p.fulcrumX, p.leftForceN, p.leftAngleDeg, '#38bdf8', 'F₁');
      drawLoad(p.rightArmM - p.fulcrumX, p.rightForceN, p.rightAngleDeg, '#fbbf24', 'F₂');
    }

    if (activeLayers.has('readout')) {
      ctx.textAlign = 'left';
      ctx.fillStyle = ink;
      ctx.font = labFont(12, vp, 700);
      ctx.fillText(`左力矩 τ₁=${s.leftTorqueNm.toFixed(2)} N·m (d₁=${s.leftPerpArmM.toFixed(2)} m) · 右力矩 τ₂=${s.rightTorqueNm.toFixed(2)} N·m (d₂=${s.rightPerpArmM.toFixed(2)} m)`, 20, 108);
      ctx.fillStyle = s.balanced ? '#22c55e' : '#fb7185';
      ctx.fillText(s.balanced ? '状态：平衡（Στ = 0）' : `状态：不平衡（Στ = ${s.netTorqueNm.toFixed(2)} N·m，向${s.tiltSign > 0 ? '左' : '右'}倾斜）`, 20, 130);
    }
  },
};

export default juniorLeverBalancePlugin;
