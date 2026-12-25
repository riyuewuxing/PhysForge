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
import {
  drawInfiniteParallaxShaft,
  resolveDeadZoneCamera1D,
  type DeadZoneCamera1DState,
} from '../motionCameraKit.js';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  drawCrispVector,
  drawHelicalSpring,
  labFont,
} from '../textbookVisualKit.js';
import {
  apparentWeightEngine,
  type ApparentWeightParams,
  type ApparentWeightState,
} from './engine.js';
import { apparentWeightPresets } from './presets.js';

const ACCEL_HANDLE_X = 2.15;
const ACCEL_HANDLE_BASE_Y = 0.0;
const ACCEL_SCALE_Y = 0.16; // m per (m/s²)
const SHAFT_CENTER_X = -0.42;
const SHAFT_WIDTH = 2.26;
const SHAFT_BOTTOM_Y = -2.02;
const SHAFT_TOP_Y = 2.16;
const CABIN_W = 1.88;
const CABIN_H = 2.12;
const CABIN_ORIGIN_BOTTOM_Y = -1.25;
const CABIN_DEADZONE_MIN_Y = -1.65; // 下行死区 ~1.67 m
const CABIN_DEADZONE_MAX_Y = -0.65; // 上行死区 ~2.50 m
const CABIN_SCALE_WORLD_PER_M = 0.24;

function getElevatorCameraY(state: ApparentWeightState): DeadZoneCamera1DState {
  return resolveDeadZoneCamera1D(state.y, {
    originWorld: CABIN_ORIGIN_BOTTOM_Y,
    scaleWorldPerM: CABIN_SCALE_WORLD_PER_M,
    deadZoneMinWorld: CABIN_DEADZONE_MIN_Y,
    deadZoneMaxWorld: CABIN_DEADZONE_MAX_Y,
  });
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function regimeLabel(regime: ApparentWeightState['weightRegime']): { text: string; color: string; paperColor: string } {
  if (regime === 1) return { text: '超重状态 (a 向上 · N > mg)', color: '#fb7185', paperColor: '#be123c' };
  if (regime === -2) return { text: '完全失重 (a = -g · N = 0)', color: '#fbbf24', paperColor: '#92400e' };
  if (regime === -1) return { text: '失重状态 (a 向下 · N < mg)', color: '#38bdf8', paperColor: '#0369a1' };
  return { text: '正常状态 (a = 0 · N = mg)', color: '#4ade80', paperColor: '#166534' };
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
  const head = Math.min(11, Math.max(6, len * 0.28));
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

export const apparentWeightPlugin: SimulationPluginV2<ApparentWeightParams, ApparentWeightState> = {
  meta: {
    id: 'tb-b1-apparent-weight',
    title: '超重和失重（电梯台秤与侧孔水瓶）',
    textbookRef: '人教版 必修第一册 第四章 第6节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '实验模式',
      defaultValue: 'constant-accel',
      options: [
        { label: '恒定加速度（自由设 a 与 v₀）', value: 'constant-accel' },
        { label: '电梯完整三阶段（加速→匀速→减速）', value: 'full-trip' },
        { label: '剪断缆绳（完全失重）', value: 'free-fall' },
      ],
    },
    {
      key: 'massKg',
      kind: 'number',
      label: '物体质量 m',
      unit: 'kg',
      min: 10,
      max: 100,
      step: 5,
      defaultValue: 60,
    },
    {
      key: 'accelA',
      kind: 'number',
      label: '电梯加速度 a（向上为正）',
      unit: 'm/s²',
      min: -9.8,
      max: 8.0,
      step: 0.1,
      defaultValue: 2.5,
    },
    {
      key: 'v0',
      kind: 'number',
      label: '初速度 v₀（向上为正）',
      unit: 'm/s',
      min: -12,
      max: 12,
      step: 1,
      defaultValue: 0,
    },
    {
      key: 'gravityG',
      kind: 'number',
      label: '重力加速度 g',
      unit: 'm/s²',
      min: 1.6,
      max: 12.0,
      step: 0.2,
      defaultValue: 9.8,
    },
    {
      key: 'stageDurationS',
      kind: 'number',
      label: '三阶段每段时长',
      unit: 's',
      min: 1.0,
      max: 4.0,
      step: 0.5,
      defaultValue: 2.0,
    },
    {
      key: 'showBottle',
      kind: 'boolean',
      label: '显示侧孔水瓶失重实验',
      defaultValue: true,
    },
  ],

  presets: apparentWeightPresets,

  layers: [
    { id: 'shaft', label: '井道楼层标尺', defaultVisible: true },
    { id: 'forces', label: '实时受力矢量 (N 与 mg)', defaultVisible: true },
    { id: 'dial', label: '指针台秤表盘', defaultVisible: true },
    { id: 'bottle', label: '侧孔水瓶水流演示', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'normalForceN', label: '台秤支持力 N', unit: 'N', color: '#38bdf8' },
    { key: 'trueWeightN', label: '真实重力 mg', unit: 'N', color: '#94a3b8' },
    { key: 'v', label: '电梯速度 v', unit: 'm/s', color: '#fbbf24' },
    { key: 'a', label: '电梯加速度 a', unit: 'm/s²', color: '#f472b6' },
    { key: 'apparentMassKg', label: '台秤视重质量', unit: 'kg', color: '#4ade80' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.15, maxX: 2.75, minY: -2.15, maxY: 2.35 }),

  engine: apparentWeightEngine,

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    return [
      {
        id: 'elevator-rider',
        label: `乘客 m=${params.massKg}kg / v₀=${params.v0}m/s`,
        keys: ['massKg', 'v0', 'gravityG'],
        position: { x: -1.72, y: 1.82 },
        requiredLayer: 'shaft',
      },
    ];
  },

  getControlHandles(state, params): ControlHandle[] {
    const effectiveA = params.mode === 'free-fall' ? -params.gravityG : params.accelA;
    const handleY = ACCEL_HANDLE_BASE_Y + clamp(effectiveA, -params.gravityG, 8) * ACCEL_SCALE_Y;
    const cabinTop = getElevatorCameraY(state).bodyWorld + CABIN_H;
    const cableMidY = Math.min(SHAFT_TOP_Y - 0.15, cabinTop + 0.35);
    return [
      {
        id: 'elevator-accel-a',
        label: `上下拖加速度标尺调 a = ${state.a >= 0 ? '+' : ''}${state.a.toFixed(1)} m/s²`,
        position: { x: ACCEL_HANDLE_X, y: handleY },
        origin: { x: ACCEL_HANDLE_X, y: ACCEL_HANDLE_BASE_Y },
        hitSegment: {
          from: { x: ACCEL_HANDLE_X, y: Math.min(ACCEL_HANDLE_BASE_Y - 0.55, handleY) },
          to: { x: ACCEL_HANDLE_X, y: Math.max(ACCEL_HANDLE_BASE_Y + 0.55, handleY) },
        },
        showLabelWhenIdle: false,
        handleKind: 'vector',
        color: state.a > 0.05 ? '#fb7185' : state.a < -0.05 ? '#38bdf8' : '#4ade80',
        onDrag(worldPos): Record<string, number | boolean | string> {
          const nextA = clamp(
            Math.round(((worldPos.y - ACCEL_HANDLE_BASE_Y) / ACCEL_SCALE_Y) * 5) / 5,
            -params.gravityG,
            8.0
          );
          if (params.mode === 'free-fall') {
            return { mode: 'constant-accel', accelA: nextA };
          }
          return { accelA: nextA };
        },
      },
      {
        id: 'elevator-cable-pull',
        label: `上下拖曳引缆绳调 a = ${state.a >= 0 ? '+' : ''}${state.a.toFixed(1)} m/s²`,
        position: { x: SHAFT_CENTER_X, y: cableMidY },
        origin: { x: SHAFT_CENTER_X, y: cabinTop },
        hitSegment: { from: { x: SHAFT_CENTER_X, y: cabinTop }, to: { x: SHAFT_CENTER_X, y: SHAFT_TOP_Y - 0.05 } },
        showWhenIdle: false,
        requiredLayer: 'shaft',
        handleKind: 'vector',
        color: '#fbbf24',
        onDrag(worldPos): Record<string, number | boolean | string> {
          const nextA = clamp(Math.round(((worldPos.y - cableMidY) / 0.14) * 5) / 5, -params.gravityG, 8.0);
          return params.mode === 'free-fall' ? { mode: 'constant-accel', accelA: nextA } : { accelA: nextA };
        },
      },
    ];
  },

  getForceVectors(state, params): ForceVectorItem[] {
    const mg = params.massKg * params.gravityG;
    const cabinBottom = getElevatorCameraY(state).bodyWorld;
    const bodyX = SHAFT_CENTER_X - 0.22;
    const vectors: ForceVectorItem[] = [
      {
        id: 'gravity-mg',
        label: `G = mg = ${mg.toFixed(0)} N`,
        origin: { x: bodyX, y: cabinBottom + 1.05 },
        force: { x: 0, y: -mg },
        color: '#f59e0b',
      },
    ];
    if (state.normalForceN > 1e-4) {
      vectors.push({
        id: 'normal-n',
        label: `N = ${state.normalForceN.toFixed(0)} N`,
        origin: { x: bodyX, y: cabinBottom + 0.35 },
        force: { x: 0, y: state.normalForceN },
        color: '#38bdf8',
      });
    }
    return vectors;
  },

  referenceFrames: [
    {
      id: 'elevator-frame',
      label: '电梯轿厢参考系（非惯性系）',
      getOrigin(state) {
        return { x: 0, y: Math.max(-4, Math.min(4, state.y * 0.06)) };
      },
      getVelocity(state) {
        return { x: 0, y: state.v };
      },
    },
  ],

  formatFormulas(state, params): FormulaDisplayItem[] {
    const mg = params.massKg * params.gravityG;
    const signA = state.a >= 0 ? '+' : '';
    return [
      {
        id: 'newton-second',
        label: '牛顿第二定律（取向上为正）',
        latex: 'N - mg = ma \\Rightarrow N = m(g + a)',
        substitutedLatex: `N = ${params.massKg.toFixed(0)}\\times(${params.gravityG.toFixed(1)} ${signA}${state.a.toFixed(1)}) = ${state.normalForceN.toFixed(1)}\\,\\text{N}`,
      },
      {
        id: 'apparent-mass',
        label: '台秤视重与真实重力对比',
        latex: 'm_{\\text{视}} = \\frac{N}{g},\\quad G = mg',
        substitutedLatex: `m_{\\text{视}} = ${state.apparentMassKg.toFixed(1)}\\,\\text{kg},\\quad G = ${mg.toFixed(1)}\\,\\text{N}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    const mg = params.massKg * params.gravityG;
    const scaleF = 0.0014;
    return {
      width: 800,
      height: 550,
      viewBox: { minX: -3.2, maxX: 3.4, minY: -2.2, maxY: 2.3 },
      title: '超重和失重（电梯台秤受力示意图）',
      primitives: [
        { kind: 'rect', x: -1.55, y: -1.15, width: 2.1, height: 2.4 },
        { kind: 'rect', x: -1.1, y: -1.05, width: 1.1, height: 0.32, hatch: true },
        { kind: 'block', cx: -0.55, cy: -0.25, width: 0.54, height: 0.96, label: `m=${params.massKg.toFixed(0)}kg` },
        {
          kind: 'arrow',
          x1: -0.55,
          y1: -0.25,
          x2: -0.55,
          y2: -0.25 - mg * scaleF,
          label: `G = ${mg.toFixed(0)} N`,
        },
        ...(state.normalForceN > 1e-4
          ? [
              {
                kind: 'arrow' as const,
                x1: -0.55,
                y1: -0.73,
                x2: -0.55,
                y2: -0.73 + state.normalForceN * scaleF,
                label: `N = ${state.normalForceN.toFixed(0)} N`,
              },
            ]
          : []),
        {
          kind: 'text',
          x: 1.5,
          y: 1.6,
          text: `${regimeLabel(state.weightRegime).text} | v=${state.v.toFixed(1)} m/s`,
          align: 'middle',
        },
      ],
    };
  },

  renderCanvas(ctx, state, params, viewport, activeLayers) {
    const isPaper = viewport.theme === 'projector';
    const ppm = getPixelsPerMeter(viewport);
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const panelFill = isPaper ? 'rgba(241,245,249,0.92)' : 'rgba(15,23,42,0.72)';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';
    const regime = regimeLabel(state.weightRegime);
    const accent = isPaper ? regime.paperColor : regime.color;

    // 竖直死区跟拍相机：轿厢先从 1F 静止井道真实向上/向下启动移出死区窗，再平滑切换随轿厢视差跟拍
    const camY = getElevatorCameraY(state);
    const cabinW = CABIN_W;
    const cabinH = CABIN_H;
    const cabinCenterX = SHAFT_CENTER_X;
    const cabinLeft = cabinCenterX - cabinW * 0.5;
    const cabinBottom = camY.bodyWorld;
    const cabinTop = cabinBottom + cabinH;

    // 1. 开放式视差竖直井道（0.35× 背墙接缝 + 1.0× 导轨锚栓与楼层标尺，上下渐隐）
    if (activeLayers.has('shaft')) {
      drawInfiniteParallaxShaft(ctx, viewport, camY, {
        centerWorldX: SHAFT_CENTER_X,
        widthWorld: SHAFT_WIDTH,
        bottomWorldY: SHAFT_BOTTOM_Y,
        topWorldY: SHAFT_TOP_Y,
        floorHeightM: 3.0,
        isPaper,
        bodyPosM: state.y,
      });
    }

    // 2. 钢缆（完全失重剪断后：上截固定残缆按真实世界坐标锚定在 0m 顶处，随下坠远离并飞出顶框）
    {
      const cableTop = worldToScreen(cabinCenterX, SHAFT_TOP_Y, viewport);
      const cableCar = worldToScreen(cabinCenterX, cabinTop, viewport);
      ctx.save();
      ctx.strokeStyle = params.mode === 'free-fall' ? '#ef4444' : muted;
      ctx.lineWidth = 3;
      if (params.mode === 'free-fall') {
        const lowerStubTopY = cabinTop + 0.22;
        const upperBrokenEndY = camY.mapMeterToWorld(0) + CABIN_H + 0.36;
        const stubTop = worldToScreen(cabinCenterX, lowerStubTopY, viewport);

        // 随轿厢一同自由下坠的下截残缆
        ctx.beginPath();
        ctx.moveTo(cableCar.x, cableCar.y);
        ctx.lineTo(stubTop.x, stubTop.y);
        ctx.stroke();

        // 若尚未飞出井道顶框，绘制固定在井道上方的上截断缆（随下坠迅速向上远离消失）
        if (upperBrokenEndY < SHAFT_TOP_Y - 0.04) {
          const upperEnd = worldToScreen(cabinCenterX, upperBrokenEndY, viewport);
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(cableTop.x, cableTop.y);
          ctx.lineTo(upperEnd.x, upperEnd.y);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.fillStyle = '#ef4444';
        ctx.font = labFont(11, viewport, 700, false);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          upperBrokenEndY >= SHAFT_TOP_Y - 0.04 ? '自由落体中 (a = −g · 已远离断口)' : '缆绳已断 (a = −g)',
          stubTop.x + 8,
          stubTop.y
        );
      } else {
        ctx.beginPath();
        ctx.moveTo(cableTop.x, cableTop.y);
        ctx.lineTo(cableCar.x, cableCar.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. 工业拉丝电梯轿厢框体（带顶部悬挂滑轮与高对比状态横幅）
    {
      const pTL = worldToScreen(cabinLeft, cabinTop, viewport);
      const pBR = worldToScreen(cabinLeft + cabinW, cabinBottom, viewport);
      const cabWpx = pBR.x - pTL.x;
      const cabHpx = pBR.y - pTL.y;
      ctx.save();
      const cabGrad = ctx.createLinearGradient(pTL.x, pTL.y, pBR.x, pBR.y);
      if (isPaper) {
        cabGrad.addColorStop(0, 'rgba(248,250,252,0.96)');
        cabGrad.addColorStop(1, 'rgba(226,232,240,0.92)');
      } else {
        cabGrad.addColorStop(0, 'rgba(30,41,59,0.88)');
        cabGrad.addColorStop(1, 'rgba(15,23,42,0.82)');
      }
      ctx.fillStyle = cabGrad;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(pTL.x, pTL.y, cabWpx, cabHpx, 10);
      ctx.fill();
      ctx.stroke();

      // 轿厢顶部状态栏底条
      ctx.fillStyle = isPaper ? 'rgba(226,232,240,0.88)' : 'rgba(15,23,42,0.92)';
      ctx.beginPath();
      ctx.roundRect(pTL.x + 1, pTL.y + 1, cabWpx - 2, 26, [9, 9, 0, 0]);
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.font = labFont(10, viewport, 700, false);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(regime.text, (pTL.x + pBR.x) / 2, pTL.y + 14, cabWpx - 10);

      // 底部厚钢轿厢地板
      ctx.fillStyle = isPaper ? '#64748b' : '#334155';
      ctx.fillRect(pTL.x + 2, pBR.y - 8, cabWpx - 4, 7);
      ctx.restore();
    }

    // 4. 精密金属台秤底座 + 3D 高光螺旋弹簧 + 镀铬秤盘 + 立体金属重物块
    const scaleTopY = cabinBottom + 0.34;
    const compress = clamp((state.normalForceN / (params.massKg * params.gravityG)) * 0.08, 0, 0.14);
    const plateY = scaleTopY - compress;
    const bodyX = cabinCenterX - 0.25;
    const bodyW = 0.62;
    const bodyH = 0.88;
    const floatGap = state.weightRegime === -2 ? 0.08 : 0; // 完全失重轻微悬浮示意 N=0
    const bodyBottom = plateY + floatGap;
    const bodyCenterY = bodyBottom + bodyH / 2;

    {
      const sBaseTL = worldToScreen(bodyX - 0.46, cabinBottom + 0.15, viewport);
      const sBaseBR = worldToScreen(bodyX + 0.46, cabinBottom + 0.02, viewport);
      const sPlateTL = worldToScreen(bodyX - 0.44, plateY + 0.05, viewport);
      const sPlateBR = worldToScreen(bodyX + 0.44, plateY - 0.02, viewport);

      ctx.save();
      // 铸铁台秤底座
      const baseG = ctx.createLinearGradient(0, sBaseTL.y, 0, sBaseBR.y);
      baseG.addColorStop(0, isPaper ? '#64748b' : '#475569');
      baseG.addColorStop(1, '#0f172a');
      ctx.fillStyle = baseG;
      ctx.beginPath();
      ctx.roundRect(sBaseTL.x, sBaseTL.y, sBaseBR.x - sBaseTL.x, sBaseBR.y - sBaseTL.y, 3);
      ctx.fill();

      // 3D 高光金属螺旋支撑弹簧
      const spTop = worldToScreen(bodyX, plateY - 0.02, viewport);
      const spBot = worldToScreen(bodyX, cabinBottom + 0.14, viewport);
      drawHelicalSpring(ctx, spTop.x, spTop.y, spBot.y, 5, Math.max(9, ppm * 0.095), isPaper, accent);

      // 镀铬秤盘
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(sPlateTL.x, sPlateTL.y, sPlateBR.x - sPlateTL.x, sPlateBR.y - sPlateTL.y, 3);
      ctx.fill();

      // 立体拉丝金属重物块（含嵌入式 OLED 质量读数）
      const bTL = worldToScreen(bodyX - bodyW / 2, bodyBottom + bodyH, viewport);
      const bBR = worldToScreen(bodyX + bodyW / 2, bodyBottom, viewport);
      const bw = bBR.x - bTL.x;
      const bh = bBR.y - bTL.y;
      const bodyGrad = ctx.createLinearGradient(0, bTL.y, 0, bBR.y);
      if (isPaper) {
        bodyGrad.addColorStop(0, '#e0f2fe');
        bodyGrad.addColorStop(0.5, '#38bdf8');
        bodyGrad.addColorStop(1, '#075985');
      } else {
        bodyGrad.addColorStop(0, '#38bdf8');
        bodyGrad.addColorStop(0.45, '#1e3a5f');
        bodyGrad.addColorStop(1, '#0b1829');
      }
      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = isPaper ? '#0369a1' : '#7dd3fc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(bTL.x, bTL.y, bw, bh, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.38)';
      ctx.fillRect(bTL.x + 5, bTL.y + 3, bw - 10, 3);

      // 嵌入式质量读数屏
      ctx.fillStyle = '#07101e';
      ctx.beginPath();
      ctx.roundRect(bTL.x + 6, bTL.y + bh * 0.36, bw - 12, Math.max(20, bh * 0.28), 4);
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.font = labFont(11.5, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`m=${params.massKg.toFixed(0)}kg`, bTL.x + bw * 0.5, bTL.y + bh * 0.5);
      ctx.restore();
    }

    // 5. 玻璃反光侧孔水瓶失重停喷实验（人教版教材经典随堂演示）
    if (params.showBottle && activeLayers.has('bottle')) {
      const bx = cabinLeft + cabinW - 0.34;
      const by = cabinBottom + 0.35;
      const bw = 0.26;
      const bh = 0.58;
      const pTL = worldToScreen(bx - bw / 2, by + bh, viewport);
      const pBR = worldToScreen(bx + bw / 2, by, viewport);
      const pWaterTL = worldToScreen(bx - bw / 2 + 0.02, by + bh * 0.72, viewport);

      ctx.save();
      // 瓶口颈部与瓶盖
      const capW = Math.max(10, (pBR.x - pTL.x) * 0.44);
      ctx.fillStyle = isPaper ? '#0284c7' : '#38bdf8';
      ctx.fillRect((pTL.x + pBR.x - capW) * 0.5, pTL.y - 7, capW, 7);

      // 瓶内透明水体梯度
      const wGrad = ctx.createLinearGradient(0, pWaterTL.y, 0, pBR.y);
      wGrad.addColorStop(0, isPaper ? 'rgba(56,189,248,0.58)' : 'rgba(56,189,248,0.62)');
      wGrad.addColorStop(1, isPaper ? 'rgba(2,132,199,0.72)' : 'rgba(3,105,161,0.72)');
      ctx.fillStyle = wGrad;
      ctx.fillRect(pWaterTL.x, pWaterTL.y, pBR.x - pTL.x - 4, pBR.y - pWaterTL.y - 2);

      // 瓶身玻璃反光与轮廓
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.fillRect(pTL.x + 3, pTL.y + 4, 3, pBR.y - pTL.y - 8);
      ctx.strokeStyle = isPaper ? '#0369a1' : '#bae6fd';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y, 4);
      ctx.stroke();

      const holeW = { x: bx - bw / 2, y: by + 0.12 };
      const holeS = worldToScreen(holeW.x, holeW.y, viewport);
      if (state.gEff > 0.15) {
        ctx.strokeStyle = isPaper ? '#0284c7' : '#38bdf8';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(holeS.x, holeS.y);
        const reach = clamp(0.18 + state.waterJetSpeed * 0.14, 0.16, 0.44);
        for (let k = 1; k <= 12; k++) {
          const frac = k / 12;
          const wx = holeW.x - reach * frac;
          const wy = holeW.y - 0.32 * frac * frac;
          const pt = worldToScreen(wx, wy, viewport);
          ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
      } else {
        ctx.fillStyle = '#fbbf24';
        ctx.font = labFont(10.5, viewport, 700, false);
        ctx.textAlign = 'center';
        ctx.fillText('停喷！', holeS.x - 18, holeS.y - 8);
      }
      ctx.restore();
    }

    // 6. 清晰带胶囊标签的物体受力矢量（重力 mg 固定不变 vs 支持力 N 随 a 线性变化，避开状态栏与井道边框）
    if (activeLayers.has('forces')) {
      const mg = params.massKg * params.gravityG;
      const fScale = 0.00088;
      const cabTopScreen = worldToScreen(cabinLeft, cabinTop, viewport).y;
      const mgStart = worldToScreen(bodyX - bodyW * 0.5 - 0.06, bodyCenterY, viewport);
      const mgEnd = worldToScreen(bodyX - bodyW * 0.5 - 0.06, bodyCenterY - Math.min(0.62, mg * fScale), viewport);
      drawCrispVector(ctx, mgStart.x, mgStart.y, mgEnd.x, mgEnd.y, isPaper ? '#b45309' : '#fbbf24', `mg=${mg.toFixed(0)}N`, isPaper, viewport, 28);

      if (state.normalForceN > 1e-3) {
        const nStart = worldToScreen(bodyX + 0.04, bodyBottom + bodyH + 0.02, viewport);
        const rawEndY = worldToScreen(bodyX + 0.04, bodyBottom + bodyH + 0.02 + Math.min(0.68, state.normalForceN * fScale), viewport).y;
        const safeEndY = Math.max(cabTopScreen + 36, rawEndY);
        drawCrispVector(ctx, nStart.x, nStart.y, nStart.x, safeEndY, isPaper ? '#0369a1' : '#38bdf8', `N=${state.normalForceN.toFixed(0)}N`, isPaper, viewport, 34);
      }
    }

    // 7. 右侧指针台秤表盘 + 运动矢量（v 与 a 并排对照，破除“速度方向=超失重”误区）
    if (activeLayers.has('dial')) {
      const dialCenter = worldToScreen(2.15, 1.05, viewport);
      const dialR = Math.max(36, Math.min(58, ppm * 0.48));
      const maxScaleKg = Math.max(120, params.massKg * 2.0);
      const trueFrac = clamp(params.massKg / maxScaleKg, 0, 1);
      const appFrac = clamp(state.apparentMassKg / maxScaleKg, 0, 1);
      const startAng = Math.PI * 0.78;
      const sweepAng = Math.PI * 1.44;

      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(dialCenter.x, dialCenter.y, dialR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 真实质量刻度标记（虚线锚点）
      const trueAng = startAng + trueFrac * sweepAng;
      ctx.strokeStyle = isPaper ? '#b45309' : '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(
        dialCenter.x + Math.cos(trueAng) * (dialR - 11),
        dialCenter.y + Math.sin(trueAng) * (dialR - 11)
      );
      ctx.lineTo(
        dialCenter.x + Math.cos(trueAng) * (dialR - 2),
        dialCenter.y + Math.sin(trueAng) * (dialR - 2)
      );
      ctx.stroke();

      // 视重指针
      const appAng = startAng + appFrac * sweepAng;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(dialCenter.x, dialCenter.y);
      ctx.lineTo(
        dialCenter.x + Math.cos(appAng) * (dialR - 12),
        dialCenter.y + Math.sin(appAng) * (dialR - 12)
      );
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(dialCenter.x, dialCenter.y, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = 'bold 12px ui-monospace, monospace';
      ctx.fillStyle = accent;
      ctx.textAlign = 'center';
      ctx.fillText(`${state.apparentMassKg.toFixed(1)} kg`, dialCenter.x, dialCenter.y + dialR * 0.56);
      ctx.font = '10px system-ui, sans-serif';
      ctx.fillStyle = muted;
      ctx.fillText(`台秤示数（实重 ${params.massKg.toFixed(0)} kg）`, dialCenter.x, dialCenter.y - dialR - 10);
      ctx.restore();
    }

    // 8. 右下角速度 v 与加速度 a 并排方向标（直观对比方向同向/反向）
    {
      const railTop = worldToScreen(ACCEL_HANDLE_X, ACCEL_HANDLE_BASE_Y + 8 * ACCEL_SCALE_Y, viewport);
      const railBot = worldToScreen(ACCEL_HANDLE_X, ACCEL_HANDLE_BASE_Y - params.gravityG * ACCEL_SCALE_Y, viewport);
      const railZero = worldToScreen(ACCEL_HANDLE_X, ACCEL_HANDLE_BASE_Y, viewport);
      ctx.save();
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(railTop.x, railTop.y);
      ctx.lineTo(railBot.x, railBot.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // 零加速度刻度线
      ctx.strokeStyle = muted;
      ctx.beginPath();
      ctx.moveTo(railZero.x - 10, railZero.y);
      ctx.lineTo(railZero.x + 10, railZero.y);
      ctx.stroke();

      // 速度矢量指示（在左侧 0.7m 处）
      const vBase = worldToScreen(1.38, -0.45, viewport);
      const vLen = clamp(state.v * 0.08, -0.9, 0.9);
      const vTip = worldToScreen(1.38, -0.45 + vLen, viewport);
      if (Math.abs(state.v) > 0.05) {
        drawArrow(ctx, vBase.x, vBase.y, vTip.x, vTip.y, isPaper ? '#0f766e' : '#2dd4bf', 2.8);
      }
      ctx.fillStyle = isPaper ? '#0f766e' : '#2dd4bf';
      ctx.font = 'bold 11px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`v=${state.v >= 0 ? '+' : ''}${state.v.toFixed(1)}`, vBase.x, vBase.y + 18);
      ctx.restore();
    }
  },
};
export default apparentWeightPlugin;
