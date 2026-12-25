import { worldToScreen, type ControlHandle, type DiagramIR, type FormulaDisplayItem, type SimulationPluginV2 } from '@physforge/sim-sdk';
import { degToRad } from '@physforge/physics-core';
import { createSafeDefaultView } from '../textbookFraming.js';
import { labFont } from '../textbookVisualKit.js';
import { planeMirrorEngine, type PlaneMirrorParams, type PlaneMirrorState } from './engine.js';

export const juniorPlaneMirrorPlugin: SimulationPluginV2<PlaneMirrorParams, PlaneMirrorState> = {
  meta: {
    id: 'junior-plane-mirror',
    title: '平面镜成像与反射对称',
    textbookRef: '人教版 八年级上册 第四章 第2–3节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },
  paramSchema: [
    { key: 'objectX', kind: 'number', label: '物体横坐标 x', unit: 'm', min: -0.6, max: -0.05, step: 0.05, defaultValue: -0.3 },
    { key: 'objectY', kind: 'number', label: '物体纵坐标 y', unit: 'm', min: -0.4, max: 0.4, step: 0.05, defaultValue: 0 },
    { key: 'mirrorAngleDeg', kind: 'number', label: '镜面倾角 α', unit: '°', min: -45, max: 45, step: 5, defaultValue: 0 },
    { key: 'mirrorHalfLength', kind: 'number', label: '镜面半长 L/2', unit: 'm', min: 0.1, max: 0.55, step: 0.01, defaultValue: 0.4 },
    { key: 'eyeX', kind: 'number', label: '观察眼 x', unit: 'm', min: -0.65, max: -0.1, step: 0.05, defaultValue: -0.45 },
    { key: 'eyeY', kind: 'number', label: '观察眼 y', unit: 'm', min: -0.5, max: 0.5, step: 0.05, defaultValue: 0.3 },
  ],
  presets: [
    {
      id: 'vertical-030m-symmetric',
      name: '1. 竖直镜面 (物距 0.30 m → 像距 0.30 m)',
      description: '标准验收工况：物距 0.30 m，像距 0.30 m，物像相距 0.60 m，显示垂足与虚线反向延长线。',
      params: { objectX: -0.3, objectY: 0, mirrorAngleDeg: 0, mirrorHalfLength: 0.4, eyeX: -0.45, eyeY: 0.3 },
    },
    {
      id: 'rotated-mirror-30deg',
      name: '2. 斜置镜面 30°（仍严格对称）',
      description: '旋转平面镜 30°，连线仍垂直于镜面且物距等于像距。',
      params: { objectX: -0.3, objectY: 0.05, mirrorAngleDeg: 30, mirrorHalfLength: 0.45, eyeX: -0.45, eyeY: 0.35 },
    },
    {
      id: 'finite-mirror-outside-fov',
      name: '3. 有限镜面视野外（像存在但不可见）',
      description: '缩短镜面半长并上移观察眼，虚像依然存在但反射点超出有限镜面范围。',
      params: { objectX: -0.3, objectY: -0.05, mirrorAngleDeg: 0, mirrorHalfLength: 0.12, eyeX: -0.4, eyeY: 0.45 },
    },
  ],
  engine: planeMirrorEngine,
  classroomStatic: () => true,
  defaultView: createSafeDefaultView({ minX: -0.85, maxX: 0.85, minY: -0.62, maxY: 0.62 }),
  layers: [
    { id: 'mirror', label: '平面镜与垂足', defaultVisible: true },
    { id: 'rays', label: '反射光线与反向延长线', defaultVisible: true },
    { id: 'labels', label: '距离与角度标注', defaultVisible: true },
  ],
  telemetryChannels: [
    { key: 'objectDistM', label: '物距', unit: 'm', color: '#38bdf8' },
    { key: 'imageDistM', label: '像距', unit: 'm', color: '#a78bfa' },
    { key: 'objectImageDistM', label: '物像距', unit: 'm', color: '#34d399' },
  ],
  formatFormulas: (s): FormulaDisplayItem[] => [
    {
      id: 'mirror-sym',
      label: '平面镜成像对称律',
      latex: 'd_{\\text{像}} = d_{\\text{物}},\\quad |\\mathbf{P}\\mathbf{P}\'| = 2d_{\\text{物}}',
      substitutedLatex: `d_{\\text{物}}=${s.objectDistM.toFixed(2)}\\,\\mathrm{m},\\quad d_{\\text{像}}=${s.imageDistM.toFixed(2)}\\,\\mathrm{m},\\quad |\\mathbf{P}\\mathbf{P}\'|=${s.objectImageDistM.toFixed(2)}\\,\\mathrm{m}`,
    },
    {
      id: 'reflect-law',
      label: '反射定律与可见性',
      latex: '\\theta_r = \\theta_i',
      substitutedLatex: `\\theta_i=${s.incidenceDeg.toFixed(1)}^\\circ,\\quad \\theta_r=${s.reflectionDeg.toFixed(1)}^\\circ\\;(${s.imageVisibleFromEye ? '\\text{可见}' : '\\text{镜面外}'})`,
    },
  ],
  getControlHandles: (_s, p): ControlHandle[] => [
    {
      id: 'object-pos',
      label: '拖动物体 P',
      position: { x: p.objectX, y: p.objectY },
      handleKind: 'point',
      requiredLayer: 'mirror',
      color: '#fbbf24',
      showWhenIdle: false,
      onDrag: (wp) => ({
        objectX: Math.max(-0.6, Math.min(-0.05, Math.round(wp.x * 20) / 20)),
        objectY: Math.max(-0.4, Math.min(0.4, Math.round(wp.y * 20) / 20)),
      }),
    },
    {
      id: 'eye-pos',
      label: '拖动观察眼 E',
      position: { x: p.eyeX, y: p.eyeY },
      handleKind: 'point',
      requiredLayer: 'rays',
      color: '#38bdf8',
      showWhenIdle: false,
      onDrag: (wp) => ({
        eyeX: Math.max(-0.65, Math.min(-0.1, Math.round(wp.x * 20) / 20)),
        eyeY: Math.max(-0.5, Math.min(0.5, Math.round(wp.y * 20) / 20)),
      }),
    },
  ],
  exportDiagramIR: (s, p): DiagramIR => {
    const a = degToRad(p.mirrorAngleDeg);
    const tx = -Math.sin(a) * p.mirrorHalfLength;
    const ty = Math.cos(a) * p.mirrorHalfLength;
    return {
      width: 800,
      height: 500,
      viewBox: { minX: -0.8, maxX: 0.8, minY: -0.6, maxY: 0.6 },
      title: '平面镜成像与反射对称',
      primitives: [
        { kind: 'line', x1: -tx, y1: -ty, x2: tx, y2: ty },
        { kind: 'line', x1: s.objectX, y1: s.objectY, x2: s.imageX, y2: s.imageY, dashed: true },
        { kind: 'text', x: s.objectX, y: s.objectY + 0.06, text: 'P(物)', align: 'middle' },
        { kind: 'text', x: s.imageX, y: s.imageY + 0.06, text: "P'(虚像)", align: 'middle' },
      ],
    };
  },
  renderCanvas: (ctx, s, p, vp, activeLayers) => {
    const paper = vp.theme === 'projector';
    const ink = paper ? '#0f172a' : '#f1f5f9';
    const muted = paper ? '#475569' : '#94a3b8';
    const a = degToRad(p.mirrorAngleDeg);
    const tx = -Math.sin(a);
    const ty = Math.cos(a);
    const nx = Math.cos(a);
    const ny = Math.sin(a);

    const m1 = worldToScreen(-tx * p.mirrorHalfLength, -ty * p.mirrorHalfLength, vp);
    const m2 = worldToScreen(tx * p.mirrorHalfLength, ty * p.mirrorHalfLength, vp);
    const e1 = worldToScreen(-tx * 0.62, -ty * 0.62, vp);
    const e2 = worldToScreen(tx * 0.62, ty * 0.62, vp);
    const ptP = worldToScreen(s.objectX, s.objectY, vp);
    const ptI = worldToScreen(s.imageX, s.imageY, vp);
    const ptH = worldToScreen(s.footX, s.footY, vp);
    const ptE = worldToScreen(p.eyeX, p.eyeY, vp);
    const ptR = worldToScreen(s.reflectionX, s.reflectionY, vp);

    if (activeLayers.has('mirror')) {
      // Extended dashed mirror plane reference line
      ctx.save();
      ctx.strokeStyle = paper ? 'rgba(100,116,139,0.45)' : 'rgba(148,163,184,0.35)';
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(e1.x, e1.y);
      ctx.lineTo(e2.x, e2.y);
      ctx.stroke();
      ctx.restore();

      // Solid finite mirror + hatched back side
      ctx.strokeStyle = paper ? '#0284c7' : '#38bdf8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(m1.x, m1.y);
      ctx.lineTo(m2.x, m2.y);
      ctx.stroke();
      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.2;
      for (let i = -5; i <= 5; i++) {
        const f = i / 5;
        const bx = tx * p.mirrorHalfLength * f;
        const by = ty * p.mirrorHalfLength * f;
        const a0 = worldToScreen(bx, by, vp);
        const a1 = worldToScreen(bx + nx * 0.035 - tx * 0.025, by + ny * 0.035 - ty * 0.025, vp);
        ctx.beginPath();
        ctx.moveTo(a0.x, a0.y);
        ctx.lineTo(a1.x, a1.y);
        ctx.stroke();
      }

      // Perpendicular line P - H - P' (dashed)
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = paper ? '#64748b' : '#94a3b8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ptP.x, ptP.y);
      ctx.lineTo(ptI.x, ptI.y);
      ctx.stroke();
      ctx.restore();

      // Right-angle marker at foot H
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(ptH.x, ptH.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = labFont(11, vp, 500);
      ctx.fillText('垂足 H', ptH.x + 8, ptH.y + 14);
    }

    if (activeLayers.has('rays') && s.hasReflectionHit) {
      // Incident ray P -> R
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(ptP.x, ptP.y);
      ctx.lineTo(ptR.x, ptR.y);
      ctx.stroke();

      // Reflected ray R -> E (solid if within finite mirror, faded dashed if outside)
      ctx.save();
      ctx.strokeStyle = s.imageVisibleFromEye ? '#38bdf8' : 'rgba(244,63,94,0.75)';
      ctx.lineWidth = 2.2;
      if (!s.imageVisibleFromEye) ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(ptR.x, ptR.y);
      ctx.lineTo(ptE.x, ptE.y);
      ctx.stroke();
      ctx.restore();

      // Dashed backward virtual extension ray R -> P'
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = paper ? '#7c3aed' : '#c084fc';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(ptR.x, ptR.y);
      ctx.lineTo(ptI.x, ptI.y);
      ctx.stroke();
      ctx.restore();

      // Normal at reflection point R
      const n0 = worldToScreen(s.reflectionX - nx * 0.16, s.reflectionY - ny * 0.16, vp);
      const n1 = worldToScreen(s.reflectionX + nx * 0.1, s.reflectionY + ny * 0.1, vp);
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(n0.x, n0.y);
      ctx.lineTo(n1.x, n1.y);
      ctx.stroke();
      ctx.restore();
    }

    // Object P, Virtual Image P', Eye E
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(ptP.x, ptP.y, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#c084fc';
    ctx.fillStyle = 'rgba(192,132,252,0.22)';
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 2]);
    ctx.beginPath();
    ctx.arc(ptI.x, ptI.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(ptE.x, ptE.y, 7, 0, Math.PI * 2);
    ctx.fill();

    if (activeLayers.has('labels')) {
      ctx.fillStyle = ink;
      ctx.font = labFont(12, vp, 700);
      ctx.textAlign = 'center';
      ctx.fillText(`物 P (${s.objectDistM.toFixed(2)} m)`, ptP.x, ptP.y - 16);
      ctx.fillStyle = paper ? '#6d28d9' : '#d8b4fe';
      ctx.fillText(`虚像 P' (${s.imageDistM.toFixed(2)} m)`, ptI.x, ptI.y - 16);
      ctx.fillStyle = '#38bdf8';
      ctx.fillText('眼 E', ptE.x, ptE.y - 13);

      ctx.textAlign = 'left';
      ctx.fillStyle = s.imageVisibleFromEye ? '#22c55e' : '#fb7185';
      ctx.font = labFont(12, vp, 700);
      ctx.fillText(
        s.imageVisibleFromEye ? '有限镜面可见：虚像在反射视野内' : '有限镜面视野外：虚像仍存在，但镜面未截获视线',
        20,
        108
      );
      ctx.fillStyle = ink;
      ctx.font = labFont(12, vp, 500);
      ctx.fillText(
        `物距 = ${s.objectDistM.toFixed(2)} m · 像距 = ${s.imageDistM.toFixed(2)} m`,
        20,
        128
      );
      ctx.fillText(
        `物像距 = ${s.objectImageDistM.toFixed(2)} m · θi=θr=${s.incidenceDeg.toFixed(1)}°`,
        20,
        148
      );
    }
  },
};

export default juniorPlaneMirrorPlugin;
