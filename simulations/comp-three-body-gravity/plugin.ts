import {
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import { labFont } from '../textbookVisualKit.js';
import {
  threeBodyGravityEngine,
  threeBodyPhysicalDays,
  threeBodyPhysicalSeconds,
  type ThreeBodyParams,
  type ThreeBodyState,
} from './engine.js';

const BODY_COLORS = ['#fbbf24', '#38bdf8', '#fb7185'] as const;

interface TBLabelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function tbRectsOverlap(a: TBLabelRect, b: TBLabelRect, gap = 0): boolean {
  return !(
    a.x + a.w + gap <= b.x ||
    b.x + b.w + gap <= a.x ||
    a.y + a.h + gap <= b.y ||
    b.y + b.h + gap <= a.y
  );
}

function tbRectCircleDist(r: TBLabelRect, cx: number, cy: number, cr: number): number {
  const px = Math.max(r.x, Math.min(cx, r.x + r.w));
  const py = Math.max(r.y, Math.min(cy, r.y + r.h));
  return Math.hypot(px - cx, py - cy) - cr;
}

function tbClamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function tbPlaceLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  anchorX: number,
  anchorY: number,
  anchorR: number,
  color: string,
  preferredOffsets: readonly { dx: number; dy: number }[],
  placed: TBLabelRect[],
  circleObstacles: readonly { x: number; y: number; r: number }[],
  bounds: TBLabelRect,
  fontPx: number,
  vp: { width: number; height: number }
): void {
  ctx.save();
  ctx.font = labFont(fontPx, vp, 700);
  const w = Math.max(24, ctx.measureText(text).width + 6);
  const h = Math.round(fontPx * 1.35);

  const candidates: Array<{ dx: number; dy: number }> = [...preferredOffsets];
  for (const dist of [anchorR + 18, anchorR + 34, anchorR + 52, anchorR + 72]) {
    for (let k = 0; k < 12; k++) {
      const ang = (k * Math.PI * 2) / 12;
      candidates.push({
        dx: Math.cos(ang) * dist,
        dy: Math.sin(ang) * dist,
      });
    }
  }

  let best: { rect: TBLabelRect; cx: number; cy: number; score: number } | null = null;
  for (let idx = 0; idx < candidates.length; idx++) {
    const c = candidates[idx]!;
    const cx = tbClamp(anchorX + c.dx, bounds.x + w * 0.5, bounds.x + bounds.w - w * 0.5);
    const cy = tbClamp(anchorY + c.dy, bounds.y + h * 0.5, bounds.y + bounds.h - h * 0.5);
    const rect: TBLabelRect = { x: cx - w * 0.5, y: cy - h * 0.5, w, h };

    let score = Math.hypot(c.dx, c.dy) * 0.9 + (idx < preferredOffsets.length ? 0 : 12);
    for (const obs of placed) {
      if (tbRectsOverlap(rect, obs, 4)) score += 100000;
      else if (tbRectsOverlap(rect, obs, 8)) score += 500;
    }
    for (const co of circleObstacles) {
      const d = tbRectCircleDist(rect, co.x, co.y, co.r);
      if (d < 4) score += 80000 + (4 - d) * 2000;
      else if (d < 10) score += 300;
    }
    if (Math.abs(cx - (anchorX + c.dx)) > 1 || Math.abs(cy - (anchorY + c.dy)) > 1) {
      score += 400;
    }
    if (!best || score < best.score) {
      best = { rect, cx, cy, score };
    }
  }

  if (best) {
    placed.push(best.rect);
    const edgeDist = tbRectCircleDist(best.rect, anchorX, anchorY, anchorR);
    if (edgeDist > 16) {
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(anchorX, anchorY);
      ctx.lineTo(best.cx, best.cy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, best.cx, best.cy);
  }
  ctx.restore();
}

export const compThreeBodyGravityPlugin: SimulationPluginV2<ThreeBodyParams, ThreeBodyState> = {
  meta: {
    id: 'comp-three-body-gravity',
    title: '引力三体互相施力系统（非限制性）',
    textbookRef: '物理竞赛专题 · 天体力学与真实三体问题',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '压轴专题',
    version: '1.0.0',
  },
  paramSchema: [
    {
      key: 'scenario',
      kind: 'select',
      label: '三体构型',
      defaultValue: 'hierarchical',
      options: [
        { label: '主双体 + 可调质量第三体（微扰对比）', value: 'hierarchical' },
        { label: '8 字形等质量周期三体 (Chenciner–Montgomery)', value: 'figure-eight' },
        { label: '近遇强相互作用（含碰撞半径保护）', value: 'close-encounter' },
      ],
    },
    { key: 'm1', kind: 'number', label: '天体 1 质量 m₁', min: 0.2, max: 3, step: 0.1, defaultValue: 1.0 },
    { key: 'm2', kind: 'number', label: '天体 2 质量 m₂', min: 0.2, max: 3, step: 0.1, defaultValue: 1.0 },
    { key: 'm3', kind: 'number', label: '天体 3 质量 m₃（可归零）', min: 0, max: 2, step: 0.1, defaultValue: 0.4 },
    { key: 'collisionRadius', kind: 'number', label: '碰撞停驻半径 r_coll', min: 0.04, max: 0.3, step: 0.02, defaultValue: 0.08 },
  ],
  presets: [
    {
      id: 'hierarchical-massive-m3',
      name: '1. 三体互相施力（改变 m₃ 扰动主双体）',
      description: '三个天体彼此施加万有引力；调整 m₃ 可直接观测主双体 m₁、m₂ 轨道与系统质心的变化。',
      params: { scenario: 'hierarchical', m1: 1.0, m2: 1.0, m3: 0.4, collisionRadius: 0.08 },
    },
    {
      id: 'm3-zero-limit-binary',
      name: '2. m₃ → 0 极限（还原二体问题）',
      description: '第三体质量设为 0 时不再对主双体产生反作用，质心回到主双体中心。',
      params: { scenario: 'hierarchical', m1: 1.0, m2: 1.0, m3: 0, collisionRadius: 0.08 },
    },
    {
      id: 'mutual-figure-eight',
      name: '3. 8 字形周期三体解',
      description: '三颗等质量天体沿同一 8 字形轨道互相追逐，检验总动量、角动量与机械能守恒。',
      params: { scenario: 'figure-eight', m1: 1.0, m2: 1.0, m3: 1.0, collisionRadius: 0.08 },
    },
    {
      id: 'close-encounter-event',
      name: '4. 近遇强引力与碰撞保护',
      description: '近遇时自动加密积分步长；若距离小于碰撞半径则精确触发停驻，避免奇点发散。',
      params: { scenario: 'close-encounter', m1: 1.0, m2: 1.0, m3: 1.0, collisionRadius: 0.14 },
    },
  ],
  engine: threeBodyGravityEngine,
  defaultView: createSafeDefaultView({ minX: -2.6, maxX: 2.6, minY: -2.0, maxY: 2.0 }),
  layers: [
    { id: 'trails', label: '三体轨道尾迹', defaultVisible: true },
    { id: 'com', label: '系统质心标记', defaultVisible: true },
    { id: 'forces', label: '守恒量与近遇读数', defaultVisible: true },
  ],
  telemetryChannels: [
    { key: 'totalEnergy', label: '总能量 E', unit: '', color: '#34d399' },
    { key: 'totalAngularMomentum', label: '总角动量 Lz', unit: '', color: '#38bdf8' },
    { key: 'minSeparation', label: '最小间距 d_min', unit: '', color: '#fb7185' },
  ],
  formatFormulas: (s, p): FormulaDisplayItem[] => {
    const unequalFig8 =
      p.scenario === 'figure-eight' &&
      (Math.abs(p.m1 - p.m2) > 1e-9 || Math.abs(p.m1 - p.m3) > 1e-9);
    const tDays = threeBodyPhysicalDays(s.t);
    const tSec = threeBodyPhysicalSeconds(s.t);
    const items: FormulaDisplayItem[] = [
      {
        id: 'three-body-newton',
        label: unequalFig8 ? '真实三体相互引力（当前非等质量，不再是周期 8 字轨道）' : '真实三体相互引力（无量纲 G = 1）',
        latex: 'm_i\\ddot{\\mathbf{r}}_i = \\sum_{j\\ne i} G m_i m_j \\frac{\\mathbf{r}_j-\\mathbf{r}_i}{|\\mathbf{r}_j-\\mathbf{r}_i|^3}',
        substitutedLatex: `\\begin{gathered}t^*=${s.t.toFixed(4)}\\;(${tDays.toFixed(2)}\\,\\text{d})\\\\t_{\\text{phys}}=${tSec.toExponential(2)}\\,\\text{s}\\\\R_{\\text{cm}}=(${s.comX.toFixed(3)},\\,${s.comY.toFixed(3)})\\\\d_{\\min}=${s.minSeparation.toFixed(3)}\\end{gathered}`,
      },
      {
        id: 'three-body-cons',
        label: '动量、角动量与机械能审计',
        latex: '\\begin{gathered}\\mathbf{P}=\\sum m_i\\mathbf{v}_i\\\\L_z=\\sum m_i(x_iv_{yi}-y_iv_{xi})\\end{gathered}',
        substitutedLatex: `\\begin{gathered}E=${s.totalEnergy.toFixed(4)}\\\\L_z=${s.totalAngularMomentum.toFixed(4)}\\\\|\\mathbf{P}|=${Math.hypot(s.px, s.py).toFixed(4)}\\end{gathered}`,
      },
    ];
    return items;
  },
  getControlHandles: (s, p): ControlHandle[] => [
    {
      id: 'm3-mass',
      label: `调整 m₃=${p.m3.toFixed(1)}`,
      position: { x: s.bodies[2].x, y: s.bodies[2].y },
      handleKind: 'radius',
      requiredLayer: 'forces',
      color: '#fb7185',
      showWhenIdle: false,
      onDrag: (wp) => {
        const dist = Math.hypot(wp.x - s.bodies[2].x, wp.y - s.bodies[2].y);
        return { m3: Math.max(0, Math.min(2, Math.round(dist * 10) / 10)) };
      },
    },
  ],
  exportDiagramIR: (s): DiagramIR => ({
    width: 800,
    height: 520,
    viewBox: { minX: -2.4, maxX: 2.4, minY: -2.0, maxY: 2.0 },
    title: '引力三体互相施力系统',
    primitives: [
      { kind: 'circle', cx: s.bodies[0].x, cy: s.bodies[0].y, r: 0.08 },
      { kind: 'circle', cx: s.bodies[1].x, cy: s.bodies[1].y, r: 0.08 },
      { kind: 'circle', cx: s.bodies[2].x, cy: s.bodies[2].y, r: 0.06 },
      { kind: 'text', x: s.comX, y: s.comY - 0.14, text: 'CM', align: 'middle' },
    ],
  }),
  renderCanvas: (ctx, s, p, vp, activeLayers) => {
    const paper = vp.theme === 'projector';
    const ink = paper ? '#0f172a' : '#f1f5f9';
    const muted = paper ? '#475569' : '#94a3b8';

    if (activeLayers.has('trails')) {
      s.trails.forEach((trail, idx) => {
        if (trail.length < 2) return;
        ctx.strokeStyle = BODY_COLORS[idx]!;
        ctx.globalAlpha = 0.72;
        ctx.lineWidth = 2;
        ctx.beginPath();
        trail.forEach((pt, k) => {
          const sp = worldToScreen(pt.x, pt.y, vp);
          if (k === 0) ctx.moveTo(sp.x, sp.y);
          else ctx.lineTo(sp.x, sp.y);
        });
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
    }

    const ms = [p.m1, p.m2, p.m3];
    const bodySpecs = s.bodies.map((b, idx) => {
      const sp = worldToScreen(b.x, b.y, vp);
      const r = idx === 2 && ms[2]! === 0 ? 5 : 6 + Math.sqrt(Math.max(0.1, ms[idx]!)) * 6;
      return { b, idx, sp, r };
    });

    const circleObstacles: Array<{ x: number; y: number; r: number }> = bodySpecs.map(({ sp, r }) => ({
      x: sp.x,
      y: sp.y,
      r: r + 2,
    }));
    const placedLabels: TBLabelRect[] = [];
    if (activeLayers.has('forces')) {
      placedLabels.push({ x: 14, y: 90, w: Math.min(vp.width - 28, 420), h: 52 });
    }
    if (vp.overlayOcclusions) {
      for (const oc of vp.overlayOcclusions) {
        placedLabels.push({ x: oc.left, y: oc.top, w: Math.max(0, oc.right - oc.left), h: Math.max(0, oc.bottom - oc.top) });
      }
    }
    const labelBounds: TBLabelRect = {
      x: 12,
      y: 12,
      w: Math.max(120, vp.width - 24),
      h: Math.max(120, vp.height - 24),
    };

    const cm = activeLayers.has('com') ? worldToScreen(s.comX, s.comY, vp) : null;
    if (cm) {
      circleObstacles.push({ x: cm.x, y: cm.y, r: 9 });
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cm.x - 7, cm.y);
      ctx.lineTo(cm.x + 7, cm.y);
      ctx.moveTo(cm.x, cm.y - 7);
      ctx.lineTo(cm.x, cm.y + 7);
      ctx.stroke();
    }

    bodySpecs.forEach(({ idx, sp, r }) => {
      ctx.fillStyle = BODY_COLORS[idx]!;
      ctx.globalAlpha = idx === 2 && ms[2]! === 0 ? 0.45 : 1;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    });

    bodySpecs.forEach(({ idx, sp, r }) => {
      const preferred =
        idx === 0
          ? [{ dx: -(r + 28), dy: 0 }, { dx: -(r + 28), dy: -20 }, { dx: 0, dy: -(r + 16) }]
          : idx === 1
            ? [{ dx: r + 28, dy: 0 }, { dx: r + 28, dy: 20 }, { dx: 0, dy: r + 18 }]
            : [{ dx: 0, dy: -(r + 16) }, { dx: -(r + 28), dy: -16 }, { dx: r + 28, dy: -16 }];
      tbPlaceLabel(
        ctx,
        `m${idx === 0 ? '₁' : idx === 1 ? '₂' : '₃'}=${ms[idx]!.toFixed(1)}`,
        sp.x,
        sp.y,
        r,
        ink,
        preferred,
        placedLabels,
        circleObstacles,
        labelBounds,
        11,
        vp
      );
    });

    if (cm) {
      tbPlaceLabel(
        ctx,
        '质心 CM',
        cm.x,
        cm.y,
        9,
        '#34d399',
        [
          { dx: 0, dy: 22 },
          { dx: 0, dy: -22 },
          { dx: -44, dy: 18 },
          { dx: 44, dy: 18 },
        ],
        placedLabels,
        circleObstacles,
        labelBounds,
        11,
        vp
      );
    }

    if (activeLayers.has('forces')) {
      const tDays = threeBodyPhysicalDays(s.t);
      const tSec = threeBodyPhysicalSeconds(s.t);
      ctx.textAlign = 'left';
      ctx.fillStyle = ink;
      ctx.font = labFont(12, vp, 700);
      ctx.fillText(
        `t*=${s.t.toFixed(4)} (${tDays.toFixed(2)} d / ${tSec.toExponential(2)} s) · CM=(${s.comX.toFixed(3)}, ${s.comY.toFixed(3)}) · d_min=${s.minSeparation.toFixed(3)}`,
        18,
        108
      );
      ctx.fillStyle = s.collidedPair ? '#fb7185' : muted;
      ctx.font = labFont(11, vp, 500);
      const unequalFig8 =
        p.scenario === 'figure-eight' &&
        (Math.abs(p.m1 - p.m2) > 1e-9 || Math.abs(p.m1 - p.m3) > 1e-9);
      ctx.fillText(
        s.collidedPair
          ? `触发碰撞半径保护：天体 ${s.collidedPair} 停止演化（t*=${s.t.toFixed(4)} ≈ ${tDays.toFixed(2)} d，无奇点发散）`
          : unequalFig8
            ? `E=${s.totalEnergy.toFixed(4)} · Lz=${s.totalAngularMomentum.toFixed(4)} · |P|=${Math.hypot(s.px, s.py).toFixed(4)} · 非等质量不再周期`
            : `E=${s.totalEnergy.toFixed(4)} · Lz=${s.totalAngularMomentum.toFixed(4)} · |P|=${Math.hypot(s.px, s.py).toFixed(4)} · 真实三体（G=1）`,
        18,
        130
      );
    }
  },
};

export default compThreeBodyGravityPlugin;
