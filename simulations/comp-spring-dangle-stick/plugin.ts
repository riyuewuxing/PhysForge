import {
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type ForceVectorItem,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { getAttachmentPoint, getStickInertia } from '@physforge/physics-core';
import { createSafeDefaultView } from '../textbookFraming.js';
import { drawCrispVector, labFont } from '../textbookVisualKit.js';

function drawAngledSpring(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  coils: number,
  amp: number,
  color: string
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 12) return;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const pad = Math.min(12, len * 0.14);
  const body = len - pad * 2;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 + ux * pad, y1 + uy * pad);
  const segs = coils * 2;
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const sign = i % 2 === 1 ? 1 : -1;
    ctx.lineTo(x1 + ux * (pad + body * t) + nx * amp * sign, y1 + uy * (pad + body * t) + ny * amp * sign);
  }
  ctx.lineTo(x2 - ux * pad, y2 - uy * pad);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}
import {
  dangleStickSimEngine,
  type DangleStickSimParams,
  type DangleStickSimState,
} from './engine.js';

export const compSpringDangleStickPlugin: SimulationPluginV2<DangleStickSimParams, DangleStickSimState> = {
  meta: {
    id: 'comp-spring-dangle-stick',
    title: '弹簧悬挂刚性细棒耦合振动',
    textbookRef: '物理竞赛专题 · 刚体平面运动与耦合振动',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '压轴专题',
    version: '1.0.0',
  },
  paramSchema: [
    { key: 'massKg', kind: 'number', label: '刚杆质量 m', unit: 'kg', min: 0.5, max: 4, step: 0.5, defaultValue: 1.5 },
    { key: 'lengthM', kind: 'number', label: '刚杆长度 L', unit: 'm', min: 0.5, max: 1.6, step: 0.1, defaultValue: 1.0 },
    { key: 'stiffnessK', kind: 'number', label: '弹簧劲度系数 k', unit: 'N/m', min: 15, max: 100, step: 5, defaultValue: 45 },
    { key: 'restLengthM', kind: 'number', label: '弹簧原长 ℓ₀', unit: 'm', min: 0.2, max: 0.8, step: 0.05, defaultValue: 0.45 },
    { key: 'inertiaFactor', kind: 'number', label: '转动惯量系数 I/(mL²/12)', min: 0.5, max: 3.0, step: 0.5, defaultValue: 1.0 },
    { key: 'initOffsetX', kind: 'number', label: '初始质心偏置 x₀', unit: 'm', min: -0.6, max: 0.6, step: 0.05, defaultValue: 0.15 },
    { key: 'initOffsetY', kind: 'number', label: '初始竖直偏置 y₀', unit: 'm', min: -0.4, max: 0.4, step: 0.05, defaultValue: 0.0 },
    { key: 'initAngleOffsetDeg', kind: 'number', label: '初始倾角偏离 Δθ₀', unit: '°', min: -60, max: 60, step: 5, defaultValue: 30 },
  ],
  presets: [
    {
      id: 'coupled-eccentric-swing',
      name: '1. 偏心耦合摆动（平动+转动+相轨迹）',
      description: '拖动杆端或质心后释放，同时展示弹簧伸长、刚杆力矩、四项能量分账及 (θ, ω) 相轨迹。',
      params: { massKg: 1.5, lengthM: 1.0, stiffnessK: 45, restLengthM: 0.45, inertiaFactor: 1.0, initOffsetX: 0.15, initOffsetY: 0, initAngleOffsetDeg: 30 },
    },
    {
      id: 'vertical-equilibrium',
      name: '2. 竖直静平衡（Δℓ = mg/k，零力矩）',
      description: '验证均匀刚杆竖直悬挂静平衡伸长量严格等于 mg/k，合力矩严格为零。',
      params: { massKg: 1.5, lengthM: 1.0, stiffnessK: 45, restLengthM: 0.45, inertiaFactor: 1.0, initOffsetX: 0, initOffsetY: 0, initAngleOffsetDeg: 0 },
    },
    {
      id: 'pure-vertical-oscillation',
      name: '3. 纯竖直小振动（T = 2π√(m/k)）',
      description: '无倾角仅竖直偏移释放，刚杆保持竖直且角速度恒为零。',
      params: { massKg: 1.5, lengthM: 1.0, stiffnessK: 45, restLengthM: 0.45, inertiaFactor: 1.0, initOffsetX: 0, initOffsetY: -0.15, initAngleOffsetDeg: 0 },
    },
    {
      id: 'inertia-compare-ends',
      name: '4. 质量集中于两端对比（I = mL²/4）',
      description: '保持质量与杆长不变，将惯量提高为均匀杆 3 倍，观察角加速度与摆频明显变慢。',
      params: { massKg: 1.5, lengthM: 1.0, stiffnessK: 45, restLengthM: 0.45, inertiaFactor: 3.0, initOffsetX: 0.15, initOffsetY: 0, initAngleOffsetDeg: 30 },
    },
  ],
  engine: dangleStickSimEngine,
  defaultView: createSafeDefaultView({ minX: -1.8, maxX: 2.2, minY: -1.6, maxY: 1.65 }),
  layers: [
    { id: 'apparatus', label: '弹簧与刚杆本体', defaultVisible: true },
    { id: 'vectors', label: '弹簧力与重力矢量', defaultVisible: true },
    { id: 'phase', label: '质心轨迹与 (θ, ω) 相轨迹', defaultVisible: true },
  ],
  telemetryChannels: [
    { key: 'torqueNm', label: '合力矩 τ', unit: 'N·m', color: '#fb7185' },
    { key: 'totalEnergyJ', label: '总机械能 E', unit: 'J', color: '#34d399' },
    { key: 'thetaDeg', label: '摆角 Δθ', unit: '°', color: '#38bdf8' },
  ],
  formatFormulas: (s, p): FormulaDisplayItem[] => [
    {
      id: 'dangle-eom',
      label: '刚杆质心平动与绕质心转动',
      latex: 'm\\ddot{\\mathbf{r}}=\\mathbf{F}-mg\\hat{y},\\quad I\\ddot{\\theta}=(\\mathbf{a}-\\mathbf{r})\\times\\mathbf{F}',
      substitutedLatex: `\\tau=${s.torqueNm.toFixed(2)}\\,\\mathrm{N\\cdot m},\\quad L=${s.stickLengthM.toFixed(3)}\\,\\mathrm{m},\\quad I=${getStickInertia({ massKg: p.massKg, lengthM: p.lengthM, stiffnessK: p.stiffnessK, restLengthM: p.restLengthM, anchorX: 0, anchorY: 1.1, gravityG: 9.8, inertiaFactor: p.inertiaFactor }).toFixed(3)}\\,\\mathrm{kg\\cdot m^2}`,
    },
    {
      id: 'dangle-energy',
      label: '能量分账与误差审计',
      latex: 'E = K_{\\text{平}}+K_{\\text{转}}+U_g+U_s',
      substitutedLatex: `E=${s.energyJ.toFixed(3)}\\,\\mathrm{J},\\quad \\delta E/E=${s.energyRelErr.toExponential(2)}`,
    },
  ],
  getControlHandles: (s, p): ControlHandle[] => {
    const coreP = { massKg: p.massKg, lengthM: p.lengthM, stiffnessK: p.stiffnessK, restLengthM: p.restLengthM, anchorX: 0, anchorY: 1.1, gravityG: 9.8, inertiaFactor: p.inertiaFactor };
    const attach = getAttachmentPoint(s.stick, coreP);
    const eqAttachY = 1.1 - (p.restLengthM + (p.massKg * 9.8) / p.stiffnessK);
    const eqComY = eqAttachY - p.lengthM * 0.5;
    return [
      {
        id: 'stick-com',
        label: '拖动质心 r',
        position: { x: s.stick.x, y: s.stick.y },
        handleKind: 'point',
        requiredLayer: 'apparatus',
        color: '#34d399',
        showWhenIdle: false,
        onDrag: (wp) => ({
          initOffsetX: Math.max(-0.6, Math.min(0.6, Math.round(wp.x * 20) / 20)),
          initOffsetY: Math.max(-0.4, Math.min(0.4, Math.round((wp.y - eqComY) * 20) / 20)),
        }),
      },
      {
        id: 'stick-end',
        label: '拖动杆端 a',
        position: attach,
        handleKind: 'angle',
        requiredLayer: 'apparatus',
        color: '#fbbf24',
        showWhenIdle: false,
        onDrag: (wp) => {
          const ang = (Math.atan2(wp.y - s.stick.y, wp.x - s.stick.x) - Math.PI * 0.5) * (180 / Math.PI);
          return { initAngleOffsetDeg: Math.max(-60, Math.min(60, Math.round(ang / 5) * 5)) };
        },
      },
    ];
  },
  getForceVectors: (s, p): ForceVectorItem[] => {
    const coreP = { massKg: p.massKg, lengthM: p.lengthM, stiffnessK: p.stiffnessK, restLengthM: p.restLengthM, anchorX: 0, anchorY: 1.1, gravityG: 9.8, inertiaFactor: p.inertiaFactor };
    const a = getAttachmentPoint(s.stick, coreP);
    const dx = -a.x;
    const dy = 1.1 - a.y;
    const dist = Math.max(1e-6, Math.hypot(dx, dy));
    return [
      { id: 'spring-f', label: 'F弹', origin: a, force: { x: (s.springForceN * dx) / dist, y: (s.springForceN * dy) / dist }, color: '#38bdf8', unit: 'N' },
      { id: 'gravity', label: 'mg', origin: { x: s.stick.x, y: s.stick.y }, force: { x: 0, y: -p.massKg * 9.8 }, color: '#fbbf24', unit: 'N' },
    ];
  },
  exportDiagramIR: (s, p): DiagramIR => {
    const half = p.lengthM * 0.5;
    const ax = s.stick.x + half * Math.cos(s.stick.theta);
    const ay = s.stick.y + half * Math.sin(s.stick.theta);
    const bx = s.stick.x - half * Math.cos(s.stick.theta);
    const by = s.stick.y - half * Math.sin(s.stick.theta);
    return {
      width: 800,
      height: 520,
      viewBox: { minX: -1.6, maxX: 1.6, minY: -1.4, maxY: 1.4 },
      title: '弹簧悬挂刚性细棒耦合振动',
      primitives: [
        { kind: 'line', x1: -0.4, y1: 1.1, x2: 0.4, y2: 1.1 },
        { kind: 'line', x1: 0, y1: 1.1, x2: ax, y2: ay, dashed: true },
        { kind: 'line', x1: ax, y1: ay, x2: bx, y2: by },
        { kind: 'text', x: 0.65, y: 0.7, text: `L=${s.stickLengthM.toFixed(3)}m`, align: 'start' },
      ],
    };
  },
  renderCanvas: (ctx, s, p, vp, activeLayers) => {
    const paper = vp.theme === 'projector';
    const ink = paper ? '#0f172a' : '#f1f5f9';
    const muted = paper ? '#475569' : '#94a3b8';
    const coreP = { massKg: p.massKg, lengthM: p.lengthM, stiffnessK: p.stiffnessK, restLengthM: p.restLengthM, anchorX: 0, anchorY: 1.1, gravityG: 9.8, inertiaFactor: p.inertiaFactor };
    const anchor = worldToScreen(0, 1.1, vp);
    const attachW = getAttachmentPoint(s.stick, coreP);
    const half = p.lengthM * 0.5;
    const endBW = { x: s.stick.x - half * Math.cos(s.stick.theta), y: s.stick.y - half * Math.sin(s.stick.theta) };
    const ptA = worldToScreen(attachW.x, attachW.y, vp);
    const ptB = worldToScreen(endBW.x, endBW.y, vp);
    const ptC = worldToScreen(s.stick.x, s.stick.y, vp);

    // COM trail
    if (activeLayers.has('phase') && s.trail.length > 1) {
      ctx.strokeStyle = paper ? 'rgba(16,185,129,0.55)' : 'rgba(52,211,153,0.48)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      s.trail.forEach((pt, idx) => {
        const sp = worldToScreen(pt.x, pt.y, vp);
        if (idx === 0) ctx.moveTo(sp.x, sp.y);
        else ctx.lineTo(sp.x, sp.y);
      });
      ctx.stroke();
    }

    if (activeLayers.has('apparatus')) {
      // Ceiling support
      ctx.strokeStyle = paper ? '#334155' : '#cbd5e1';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(anchor.x - 42, anchor.y);
      ctx.lineTo(anchor.x + 42, anchor.y);
      ctx.stroke();

      // Helical spring
      drawAngledSpring(ctx, anchor.x, anchor.y, ptA.x, ptA.y, 10, 10, '#38bdf8');

      // Rigid stick
      ctx.strokeStyle = paper ? '#1e293b' : '#f8fafc';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ptA.x, ptA.y);
      ctx.lineTo(ptB.x, ptB.y);
      ctx.stroke();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(ptA.x, ptA.y);
      ctx.lineTo(ptB.x, ptB.y);
      ctx.stroke();

      // Attachment pin & COM marker
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(ptA.x, ptA.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(ptC.x, ptC.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    if (activeLayers.has('vectors')) {
      const dx = -attachW.x;
      const dy = 1.1 - attachW.y;
      const dist = Math.max(1e-6, Math.hypot(dx, dy));
      const fs = Math.min(80, Math.max(20, Math.abs(s.springForceN) * 2.2));
      drawCrispVector(ctx, ptA.x, ptA.y, ptA.x + (dx / dist) * fs * Math.sign(s.springForceN || 1), ptA.y - (dy / dist) * fs * Math.sign(s.springForceN || 1), '#38bdf8', `F弹=${s.springForceN.toFixed(1)} N`, paper, vp);
      drawCrispVector(ctx, ptC.x - 16, ptC.y, ptC.x - 16, ptC.y + Math.min(72, p.massKg * 9.8 * 2.2), '#fbbf24', `mg=${(p.massKg * 9.8).toFixed(1)} N`, paper, vp, 16);
    }

    // Phase portrait inset (Δθ, ω)
    if (activeLayers.has('phase')) {
      const boxW = 160;
      const boxH = 120;
      const bx = vp.width - boxW - 296;
      const by = 64;
      if (bx > 180) {
        ctx.fillStyle = paper ? 'rgba(255,255,255,0.9)' : 'rgba(15,23,42,0.82)';
        ctx.strokeStyle = paper ? 'rgba(15,23,42,0.18)' : 'rgba(148,163,184,0.28)';
        ctx.lineWidth = 1;
        ctx.fillRect(bx, by, boxW, boxH);
        ctx.strokeRect(bx, by, boxW, boxH);
        ctx.fillStyle = ink;
        ctx.font = labFont(11, vp, 700);
        ctx.textAlign = 'left';
        ctx.fillText('相轨迹 (Δθ, ω)', bx + 8, by + 15);
        const cx = bx + boxW * 0.5;
        const cy = by + boxH * 0.56;
        ctx.strokeStyle = muted;
        ctx.beginPath();
        ctx.moveTo(bx + 10, cy);
        ctx.lineTo(bx + boxW - 10, cy);
        ctx.moveTo(cx, by + 22);
        ctx.lineTo(cx, by + boxH - 10);
        ctx.stroke();
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        s.trail.forEach((pt, idx) => {
          const px = cx + Math.max(-1.2, Math.min(1.2, pt.thetaOff)) * 52;
          const py = cy - Math.max(-6, Math.min(6, pt.omega)) * 6.5;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
      }
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = ink;
    ctx.font = labFont(12, vp, 700);
    ctx.fillText(`杆长 L = ${s.stickLengthM.toFixed(3)} m · 伸长 Δℓ = ${s.springExtensionM.toFixed(3)} m · 力矩 τ = ${s.torqueNm.toFixed(2)} N·m`, 18, 108);
    ctx.fillStyle = muted;
    ctx.font = labFont(11, vp, 500);
    ctx.fillText(`E = ${s.energyJ.toFixed(3)} J (K平=${s.transKeJ.toFixed(2)}, K转=${s.rotKeJ.toFixed(2)}, Ug=${s.gravPeJ.toFixed(2)}, Us=${s.springPeJ.toFixed(2)}) · δE/E=${s.energyRelErr.toExponential(1)}`, 18, 130);
  },
};

export default compSpringDangleStickPlugin;
