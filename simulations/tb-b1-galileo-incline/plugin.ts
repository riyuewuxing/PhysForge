import {
  getPixelsPerMeter,
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type DirectScalarGroup,
  type ForceVectorItem,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { drawInfiniteParallaxTrack, resolveDeadZoneCamera1D } from '../motionCameraKit.js';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  drawCrispVector,
  drawLabCart,
  drawLabTrack,
  labFont,
} from '../textbookVisualKit.js';
import {
  galileoInclineEngine,
  type GalileoInclineParams,
  type GalileoInclineState,
} from './engine.js';
import { galileoInclinePresets } from './presets.js';

const LEFT_ANGLE_RAD = (35 * Math.PI) / 180;
const VIS_SCALE = 0.42; // 1 m physical track -> 0.42 world units

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width = 2.6
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 3) return;
  const ux = dx / len;
  const uy = dy / len;
  const head = Math.min(10, Math.max(6, len * 0.25));
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - ux * head * 0.7, y2 - uy * head * 0.7);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - ux * head - uy * head * 0.45, y2 - uy * head + ux * head * 0.45);
  ctx.lineTo(x2 - ux * head + uy * head * 0.45, y2 - uy * head - ux * head * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export const galileoInclinePlugin: SimulationPluginV2<GalileoInclineParams, GalileoInclineState> = {
  meta: {
    id: 'tb-b1-galileo-incline',
    title: '伽利略理想斜面与牛顿第一/三定律',
    textbookRef: '人教版 必修第一册 第四章 第1、3节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '实验专题',
      defaultValue: 'galileo-incline',
      options: [
        { label: '伽利略理想双斜面与外推', value: 'galileo-incline' },
        { label: '牛顿第三定律双车力传感器对拉', value: 'action-reaction' },
      ],
    },
    {
      key: 'rightAngleDeg',
      kind: 'number',
      label: '右斜面倾角 β',
      unit: '°',
      min: 0,
      max: 45,
      step: 1,
      defaultValue: 25,
    },
    {
      key: 'frictionMu',
      kind: 'number',
      label: '轨道动摩擦因数 μ',
      min: 0,
      max: 0.25,
      step: 0.01,
      defaultValue: 0,
    },
    {
      key: 'releaseHeightM',
      kind: 'number',
      label: '左侧释放高度 h₀',
      unit: 'm',
      min: 1.0,
      max: 4.0,
      step: 0.1,
      defaultValue: 2.5,
    },
    {
      key: 'massRatio',
      kind: 'number',
      label: '双车质量比 m_B / m_A',
      min: 0.5,
      max: 4.0,
      step: 0.5,
      defaultValue: 2.0,
    },
  ],

  presets: galileoInclinePresets,

  layers: [
    { id: 'reference-line', label: '等高基准虚线 (h₀)', defaultVisible: true },
    { id: 'vectors', label: '速度与相互作用力矢量', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'y', label: '小球高度 y', unit: 'm', color: '#38bdf8' },
    { key: 'v', label: '切向速度 v', unit: 'm/s', color: '#fbbf24' },
    { key: 'forceAB', label: '作用力 F_AB', unit: 'N', color: '#4ade80' },
    { key: 'forceBA', label: '反作用力 F_BA', unit: 'N', color: '#fb7185' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.72, maxX: 2.79, minY: -1.13, maxY: 1.6 }),

  engine: galileoInclineEngine,

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    if (params.mode === 'action-reaction') {
      return [
        {
          id: 'newton3-mass-ratio',
          label: `质量比 m_B/m_A=${params.massRatio.toFixed(1)}`,
          keys: ['massRatio'],
          position: { x: -1.45, y: 1.25 },
          requiredLayer: 'vectors',
        },
      ];
    }
    return [
      {
        id: 'galileo-friction',
        label: `摩擦 μ=${params.frictionMu.toFixed(2)} / h₀=${params.releaseHeightM.toFixed(1)}m`,
        keys: ['frictionMu', 'releaseHeightM'],
        position: { x: 0.0, y: 1.35 },
        requiredLayer: 'reference-line',
      },
    ];
  },

  getControlHandles(_state, params): ControlHandle[] {
    if (params.mode === 'action-reaction') {
      const rx = 0.9 + params.massRatio * 0.25;
      return [
        {
          id: 'mass-ratio-handle',
          label: `左右拖小车 B 调质量比 m_B/m_A = ${params.massRatio.toFixed(1)}`,
          position: { x: rx, y: 0.35 },
          origin: { x: 0.9, y: 0.35 },
          hitSegment: { from: { x: 0.9, y: 0.35 }, to: { x: Math.max(rx, 1.5), y: 0.35 } },
          showLabelWhenIdle: false,
          handleKind: 'point',
          color: '#fb7185',
          onDrag(worldPos) {
            const nextRatio = clamp(Math.round(((worldPos.x - 0.9) / 0.25) * 2) / 2, 0.5, 4.0);
            return { massRatio: nextRatio };
          },
        },
      ];
    }

    const rightRad = (params.rightAngleDeg * Math.PI) / 180;
    const len = 5.4 * VIS_SCALE;
    const rightEnd = { x: len * Math.cos(rightRad), y: -0.9 + len * Math.sin(rightRad) };
    const leftH = params.releaseHeightM * VIS_SCALE;
    const leftBallPos = { x: -leftH / Math.tan(LEFT_ANGLE_RAD), y: -0.9 + leftH };
    const leftTop = { x: -(4.0 * VIS_SCALE) / Math.tan(LEFT_ANGLE_RAD), y: -0.9 + 4.0 * VIS_SCALE };
    return [
      {
        id: 'right-angle-handle',
        label: `拖动右侧斜面板调倾角 β = ${params.rightAngleDeg.toFixed(0)}°`,
        position: rightEnd,
        origin: { x: 0, y: -0.9 },
        hitSegment: { from: { x: 0, y: -0.9 }, to: rightEnd },
        showLabelWhenIdle: false,
        handleKind: 'angle',
        color: '#38bdf8',
        onDrag(worldPos) {
          const dx = Math.max(0.2, worldPos.x);
          const dy = Math.max(0, worldPos.y - -0.9);
          const nextDeg = clamp(Math.round((Math.atan2(dy, dx) * 180) / Math.PI), 0, 45);
          return { rightAngleDeg: nextDeg };
        },
      },
      {
        id: 'left-release-height',
        label: `沿左斜面拖动调释放高度 h₀ = ${params.releaseHeightM.toFixed(1)} m`,
        position: leftBallPos,
        origin: { x: 0, y: -0.9 },
        hitSegment: { from: { x: 0, y: -0.9 }, to: leftTop },
        showLabelWhenIdle: false,
        handleKind: 'point',
        color: '#fbbf24',
        onDrag(worldPos) {
          const nextH = clamp(Math.round(((worldPos.y + 0.9) / VIS_SCALE) * 5) / 5, 1.0, 4.0);
          return { releaseHeightM: nextH };
        },
      },
    ];
  },

  getForceVectors(state, params): ForceVectorItem[] {
    if (params.mode === 'action-reaction') {
      return [
        {
          id: 'f-ab',
          label: `F_AB = ${state.forceAB.toFixed(1)} N`,
          origin: { x: clamp(state.cartBX, 0.15, 2.2), y: -0.1 },
          force: { x: state.forceAB, y: 0 },
          color: '#4ade80',
        },
        {
          id: 'f-ba',
          label: `F_BA = ${state.forceBA.toFixed(1)} N`,
          origin: { x: clamp(state.cartAX, -2.2, -0.15), y: -0.1 },
          force: { x: state.forceBA, y: 0 },
          color: '#fb7185',
        },
      ];
    }

    const visX = clamp(state.x * VIS_SCALE, -2.4, 2.4);
    const visY = -0.9 + state.y * VIS_SCALE;
    return [
      {
        id: 'ball-gravity',
        label: 'mg = 9.8 N/kg',
        origin: { x: visX, y: visY },
        force: { x: 0, y: -9.8 },
        color: '#fbbf24',
        category: 'gravity',
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    if (params.mode === 'action-reaction') {
      const mA = 2.0;
      const mB = 2.0 * params.massRatio;
      return [
        {
          id: 'newton-third',
          label: '牛顿第三定律（与质量/运动状态无关）',
          latex: '\\vec{F}_{AB} = -\\vec{F}_{BA}',
          substitutedLatex: `F_{AB} = ${state.forceAB.toFixed(2)}\\,\\text{N},\\quad F_{BA} = ${state.forceBA.toFixed(2)}\\,\\text{N}`,
        },
        {
          id: 'newton-second-diff',
          label: '加速度反比于质量（解释“鸡蛋碰石头”）',
          latex: 'a_A = \\frac{F_{BA}}{m_A},\\quad a_B = \\frac{F_{AB}}{m_B}',
          substitutedLatex: `m_A=${mA.toFixed(1)}\\,\\text{kg},\\,m_B=${mB.toFixed(1)}\\,\\text{kg} \\Rightarrow |a_A/a_B| = ${params.massRatio.toFixed(1)}`,
        },
      ];
    }

    return [
      {
        id: 'galileo-energy',
        label: '理想斜面等高外推原理',
        latex: '\\frac{1}{2}v^2 + g y = g h_0 - W_{\\text{阻}}',
        substitutedLatex: `h_0 = ${params.releaseHeightM.toFixed(2)}\\,\\text{m},\\quad y = ${state.y.toFixed(2)}\\,\\text{m},\\quad h_{\\text{右峰}} = ${state.peakRightHeightM.toFixed(2)}\\,\\text{m}`,
      },
      {
        id: 'galileo-speed',
        label: '轨道瞬时切向速度',
        latex: 'v = \\pm\\sqrt{2 g (h_0 - y)}',
        substitutedLatex: `v = ${state.v.toFixed(2)}\\,\\text{m/s},\\quad \\beta = ${params.rightAngleDeg.toFixed(0)}^\\circ`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    if (params.mode === 'action-reaction') {
      return {
        width: 800,
        height: 550,
        viewBox: { minX: -2.6, maxX: 2.6, minY: -1.5, maxY: 1.5 },
        title: '牛顿第三定律双车力传感器对拉图',
        primitives: [
          { kind: 'hatchedGround', x1: -2.4, y1: -0.45, x2: 2.4, y2: -0.45, depth: 0.16 },
          { kind: 'block', cx: -0.9, cy: -0.15, width: 0.65, height: 0.45, label: 'A (2kg)' },
          { kind: 'block', cx: 0.9, cy: -0.15, width: 0.85, height: 0.55, label: `B (${(2 * params.massRatio).toFixed(1)}kg)` },
          { kind: 'spring', x1: -0.55, y1: -0.15, x2: 0.45, y2: -0.15, coils: 5, amplitude: 0.08 },
          { kind: 'text', x: 0, y: 0.85, text: `F_AB=${state.forceAB.toFixed(1)}N | F_BA=${state.forceBA.toFixed(1)}N`, align: 'middle' },
        ],
      };
    }

    const rightRad = (params.rightAngleDeg * Math.PI) / 180;
    const lEndX = -5.4 * VIS_SCALE * Math.cos(LEFT_ANGLE_RAD);
    const lEndY = -0.9 + 5.4 * VIS_SCALE * Math.sin(LEFT_ANGLE_RAD);
    const rEndX = 5.4 * VIS_SCALE * Math.cos(rightRad);
    const rEndY = -0.9 + 5.4 * VIS_SCALE * Math.sin(rightRad);
    return {
      width: 800,
      height: 550,
      viewBox: { minX: -2.6, maxX: 2.6, minY: -1.5, maxY: 1.6 },
      title: '伽利略理想双斜面实验图',
      primitives: [
        { kind: 'polyline', points: [{ x: lEndX, y: lEndY }, { x: 0, y: -0.9 }, { x: rEndX, y: rEndY }] },
        { kind: 'circle', cx: clamp(state.x * VIS_SCALE, -2.2, 2.2), cy: -0.9 + state.y * VIS_SCALE + 0.08, r: 0.08, fill: true },
        { kind: 'text', x: 0, y: 1.15, text: `h0=${params.releaseHeightM.toFixed(1)}m | β=${params.rightAngleDeg.toFixed(0)}° | μ=${params.frictionMu.toFixed(2)}`, align: 'middle' },
      ],
    };
  },

  renderCanvas(ctx, state, params, viewport, activeLayers) {
    const isPaper = viewport.theme === 'projector';
    const ppm = getPixelsPerMeter(viewport);
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const panelFill = isPaper ? 'rgba(241,245,249,0.92)' : 'rgba(15,23,42,0.78)';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';

    if (params.mode === 'action-reaction') {
      const groundY = -0.5;
      const gL = worldToScreen(-2.6, groundY, viewport);
      const gR = worldToScreen(2.6, groundY, viewport);
      const railH = Math.max(10, ppm * 0.085);

      ctx.save();
      drawLabTrack(ctx, gL.x, gL.y, gR.x, railH, isPaper, true);
      const railTopY = gL.y - railH * 0.5;

      // 动态对称标尺（彻底消除两车卡死在 ±2.05 但车轮原地空转，一眼看清 m_A|x_A| = m_B|x_B|）
      const maxAbsM = Math.max(2.0, Math.ceil(Math.max(Math.abs(state.cartAX), Math.abs(state.cartBX)) * 1.18));
      const scaleM = 1.45 / maxAbsM;
      const xA = -0.55 + state.cartAX * scaleM;
      const xB = 0.55 + state.cartBX * scaleM;
      const pA = worldToScreen(xA, groundY, viewport);
      const pB = worldToScreen(xB, groundY, viewport);

      // 静止中心 0m 对称刻度标尺
      const tickStep = maxAbsM <= 3 ? 1 : maxAbsM <= 8 ? 2 : Math.ceil(maxAbsM / 3);
      ctx.font = labFont(9.5, viewport, 600, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (let m = -Math.floor(maxAbsM / tickStep) * tickStep; m <= maxAbsM; m += tickStep) {
        const wx = m * scaleM;
        if (Math.abs(wx) > 2.38) continue;
        const pt = worldToScreen(wx, groundY, viewport);
        ctx.strokeStyle = m === 0 ? accentAmber : borderCol;
        ctx.lineWidth = m === 0 ? 2 : 1.2;
        ctx.beginPath();
        ctx.moveTo(pt.x, gL.y + railH * 0.5);
        ctx.lineTo(pt.x, gL.y + railH * 0.5 + (m === 0 ? 8 : 6));
        ctx.stroke();
        ctx.fillStyle = m === 0 ? accentAmber : muted;
        ctx.fillText(m === 0 ? '0m(质心)' : `${m > 0 ? '+' : ''}${m}m`, pt.x, gL.y + railH * 0.5 + 8);
      }

      const aW = Math.max(82, ppm * 0.84);
      const aH = Math.max(42, ppm * 0.42);
      const bScale = clamp(0.95 + params.massRatio * 0.14, 0.95, 1.38);
      const bW = aW * bScale;
      const bH = aH * clamp(0.92 + params.massRatio * 0.08, 0.92, 1.24);

      drawLabCart(ctx, pA.x, railTopY, aW, aH, {
        wheelPhaseRad: state.cartAX * 5,
        readoutText: 'A · 2.0kg',
        accentColor: accentBlue,
        showWeights: false,
        showTapeClamp: false,
        isPaper,
        viewport,
      });

      drawLabCart(ctx, pB.x, railTopY, bW, bH, {
        wheelPhaseRad: state.cartBX * 5,
        readoutText: `B · ${(2 * params.massRatio).toFixed(1)}kg`,
        accentColor: accentRose,
        showWeights: params.massRatio > 1.2,
        showTapeClamp: false,
        isPaper,
        viewport,
      });

      // 中间双向数字力传感器耦合模块
      const sensorY = railTopY - aH * 0.52;
      const sL = pA.x + aW * 0.5 + 8;
      const sR = pB.x - bW * 0.5 - 8;
      const midX = (sL + sR) * 0.5;
      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sL, sensorY);
      ctx.lineTo(sR, sensorY);
      ctx.stroke();

      ctx.fillStyle = isPaper ? '#0f172a' : '#0b1220';
      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(midX - 34, sensorY - 12, 68, 24, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fde68a';
      ctx.font = labFont(10.5, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('力传感器', midX, sensorY);

      // 相互作用力发光矢量（等大反向，清晰胶囊读数）
      if (activeLayers.has('vectors') && Math.abs(state.forceAB) > 0.2) {
        const lenPx = clamp(state.forceAB * ppm * 0.045, -ppm * 0.85, ppm * 0.85);
        const fY = railTopY - Math.max(aH, bH) - 24;
        drawCrispVector(ctx, pA.x, fY, pA.x - lenPx, fY, accentRose, `F_BA = ${state.forceBA.toFixed(1)} N`, isPaper, viewport, -15);
        drawCrispVector(ctx, pB.x, fY, pB.x + lenPx, fY, accentGreen, `F_AB = ${state.forceAB.toFixed(1)} N`, isPaper, viewport, -15);
      }

      // 顶部实时牛三定量对照卡片
      const cardTL = worldToScreen(-1.75, 1.38, viewport);
      const cardBR = worldToScreen(1.75, 0.78, viewport);
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(cardTL.x, cardTL.y, cardBR.x - cardTL.x, cardBR.y - cardTL.y, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ink;
      ctx.font = labFont(12.5, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        `F_AB = ${state.forceAB.toFixed(2)} N   |   F_BA = ${state.forceBA.toFixed(2)} N   |   F_AB + F_BA = ${(state.forceAB + state.forceBA).toFixed(4)} N`,
        (cardTL.x + cardBR.x) / 2,
        (cardTL.y + cardBR.y) / 2
      );
      ctx.restore();
      return;
    }

    // 伽利略理想斜面模式
    const baseY = -0.9;
    const rightRad = (params.rightAngleDeg * Math.PI) / 180;
    const trackLen = 5.4 * VIS_SCALE;
    const isHorizontalExtrap = params.rightAngleDeg === 0;

    ctx.save();
    // 等高基准虚线 h₀
    if (activeLayers.has('reference-line')) {
      const hY = baseY + params.releaseHeightM * VIS_SCALE;
      const hL = worldToScreen(-2.4, hY, viewport);
      const hR = worldToScreen(2.4, hY, viewport);
      ctx.strokeStyle = accentAmber;
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(hL.x, hL.y);
      ctx.lineTo(hR.x, hR.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = accentAmber;
      ctx.font = '600 11px ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`初始高度 h₀=${params.releaseHeightM.toFixed(1)}m`, hR.x, hR.y - 8);
    }

    let visX: number;
    if (isHorizontalExtrap) {
      // β = 0° 水平无限外推：死区起跑 + 开放视差无限水平面（滚过谷底 2.74 m 后左斜坡平稳退出、小球恒速无限前行！）
      const cam = resolveDeadZoneCamera1D(Math.max(0, state.x), {
        originWorld: 0,
        scaleWorldPerM: VIS_SCALE,
        deadZoneMaxWorld: 1.15,
      });
      const zeroW = cam.mapMeterToWorld(0);
      const pClipL = worldToScreen(-2.58, 1.55, viewport);
      const pClipR = worldToScreen(2.58, -1.12, viewport);

      drawInfiniteParallaxTrack(ctx, viewport, cam, {
        leftWorldX: -2.55,
        rightWorldX: 2.55,
        trackWorldY: baseY,
        thicknessPx: Math.max(9, ppm * 0.075),
        parallaxHeightWorld: 0.78,
        surfaceStyle: 'lab',
        isPaper,
        originLabel: '谷底 0m',
        bodyPosM: Math.max(0, state.x),
      });

      // 裁剪区内绘制随世界坐标平滑左退的左侧 35° 斜坡与谷底倾角标注
      ctx.save();
      ctx.beginPath();
      ctx.rect(pClipL.x, pClipL.y, Math.max(40, pClipR.x - pClipL.x), Math.max(40, pClipR.y - pClipL.y));
      ctx.clip();

      const pLeftTop = worldToScreen(
        zeroW - trackLen * Math.cos(LEFT_ANGLE_RAD),
        baseY + trackLen * Math.sin(LEFT_ANGLE_RAD),
        viewport
      );
      const pLeftBase = worldToScreen(zeroW - trackLen * Math.cos(LEFT_ANGLE_RAD), baseY, viewport);
      const pBend = worldToScreen(zeroW, baseY, viewport);
      if (pBend.x > pClipL.x - 10) {
        ctx.fillStyle = isPaper ? 'rgba(148,163,184,0.28)' : 'rgba(30,41,59,0.78)';
        ctx.beginPath();
        ctx.moveTo(pLeftBase.x, pLeftBase.y);
        ctx.lineTo(pLeftTop.x, pLeftTop.y);
        ctx.lineTo(pBend.x, pBend.y);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = isPaper ? '#1e293b' : '#cbd5e1';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(pLeftTop.x, pLeftTop.y);
        ctx.lineTo(pBend.x, pBend.y);
        ctx.stroke();

        ctx.fillStyle = muted;
        ctx.font = '600 11px ui-monospace, monospace';
        ctx.textAlign = 'left';
        ctx.fillText('35°', pBend.x - 42, pBend.y - 8);
        ctx.fillText('β=0° (无限水平外推)', pBend.x + 14, pBend.y - 8);
      }
      ctx.restore();

      visX = state.x < 0 ? zeroW + state.x * VIS_SCALE : cam.bodyWorld;
    } else {
      const pLeftTop = worldToScreen(-trackLen * Math.cos(LEFT_ANGLE_RAD), baseY + trackLen * Math.sin(LEFT_ANGLE_RAD), viewport);
      const pBend = worldToScreen(0, baseY, viewport);
      const pRightEnd = worldToScreen(trackLen * Math.cos(rightRad), baseY + trackLen * Math.sin(rightRad), viewport);

      // 斜面实体三角楔块填充（增强视觉厚度与课堂投影辨识度）
      const pLeftBase = worldToScreen(-trackLen * Math.cos(LEFT_ANGLE_RAD), baseY, viewport);
      const pRightBase = worldToScreen(trackLen * Math.cos(rightRad), baseY, viewport);
      ctx.fillStyle = isPaper ? 'rgba(148,163,184,0.28)' : 'rgba(30,41,59,0.78)';
      ctx.beginPath();
      ctx.moveTo(pLeftBase.x, pLeftBase.y);
      ctx.lineTo(pLeftTop.x, pLeftTop.y);
      ctx.lineTo(pBend.x, pBend.y);
      ctx.closePath();
      ctx.fill();
      if (params.rightAngleDeg > 0.5) {
        ctx.beginPath();
        ctx.moveTo(pBend.x, pBend.y);
        ctx.lineTo(pRightEnd.x, pRightEnd.y);
        ctx.lineTo(pRightBase.x, pRightBase.y);
        ctx.closePath();
        ctx.fill();
      }
      // 水平底边基准线
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pLeftBase.x - 16, pBend.y);
      ctx.lineTo(pRightBase.x + 16, pBend.y);
      ctx.stroke();

      // 轨道主体
      ctx.strokeStyle = isPaper ? '#1e293b' : '#cbd5e1';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pLeftTop.x, pLeftTop.y);
      ctx.lineTo(pBend.x, pBend.y);
      ctx.lineTo(pRightEnd.x, pRightEnd.y);
      ctx.stroke();

      // 两侧倾角标注
      ctx.fillStyle = muted;
      ctx.font = '600 11px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('35°', pBend.x - 42, pBend.y - 8);
      ctx.fillText(`β=${params.rightAngleDeg.toFixed(0)}°`, pBend.x + 14, pBend.y - 8);
      visX = clamp(state.x * VIS_SCALE, -trackLen, trackLen);
    }
    const visY = baseY + state.y * VIS_SCALE;
    const ballP = worldToScreen(visX, visY + 0.085, viewport);
    const rBall = Math.max(8, ppm * 0.085);

    const grad = ctx.createRadialGradient(ballP.x - rBall * 0.3, ballP.y - rBall * 0.3, 1, ballP.x, ballP.y, rBall);
    grad.addColorStop(0, '#e0f2fe');
    grad.addColorStop(0.5, accentBlue);
    grad.addColorStop(1, isPaper ? '#075985' : '#0c4a6e');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(ballP.x, ballP.y, rBall, 0, Math.PI * 2);
    ctx.fill();

    // 状态与高度数值卡
    const infoTL = worldToScreen(-1.55, 1.48, viewport);
    const infoBR = worldToScreen(1.55, 0.96, viewport);
    ctx.fillStyle = panelFill;
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(infoTL.x, infoTL.y, infoBR.x - infoTL.x, infoBR.y - infoTL.y, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      `当前高度 y=${state.y.toFixed(2)}m | 右侧最高点=${state.peakRightHeightM.toFixed(2)}m | v=${state.v.toFixed(2)}m/s | μ=${params.frictionMu.toFixed(2)}`,
      (infoTL.x + infoBR.x) / 2,
      (infoTL.y + infoBR.y) / 2
    );
    ctx.restore();
  },
};
export default galileoInclinePlugin;
