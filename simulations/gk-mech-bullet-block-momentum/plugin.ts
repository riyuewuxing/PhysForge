import {
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type DirectScalarGroup,
  type ForceVectorItem,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import {
  drawInfiniteParallaxTrack,
  resolveDeadZoneCamera1D,
  type DeadZoneCamera1DState,
} from '../motionCameraKit.js';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  drawCrispVector,
  drawInstrumentPanel,
  labFont,
  labFontScale,
} from '../textbookVisualKit.js';
import {
  bulletBlockEngine,
  type BulletBlockParams,
  type BulletBlockState,
} from './engine.js';
import { bulletBlockPresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

const BB_TRACK_L = -2.42;
const BB_TRACK_R = 2.42;
const BB_TRACK_Y = -0.25;
const BB_ORIGIN_WORLD_X = -1.95;

function getBulletBlockCamera(state: BulletBlockState, params: BulletBlockParams): DeadZoneCamera1DState {
  const scale = clamp(2.1 / Math.max(2.0, params.blockLengthM), 0.36, 0.72);
  const deadZoneMaxWorld = Math.max(-1.6, 1.55 - params.blockLengthM * scale);
  return resolveDeadZoneCamera1D(state.xBlock, {
    originWorld: BB_ORIGIN_WORLD_X,
    scaleWorldPerM: scale,
    deadZoneMaxWorld,
  });
}

export const bulletBlockPlugin: SimulationPluginV2<BulletBlockParams, BulletBlockState> = {
  meta: {
    id: 'gk-mech-bullet-block-momentum',
    title: '子弹打木块与滑块-木板动量守恒及生热临界',
    textbookRef: '人教版 选择性必修一 第一章 高考核心专题',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '压轴专题',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'bulletMassKg',
      kind: 'number',
      label: '滑块/子弹质量 m',
      unit: 'kg',
      min: 0.2,
      max: 4.0,
      step: 0.1,
      defaultValue: 1.0,
    },
    {
      key: 'blockMassKg',
      kind: 'number',
      label: '木板/木块质量 M',
      unit: 'kg',
      min: 1.0,
      max: 12.0,
      step: 0.5,
      defaultValue: 3.0,
    },
    {
      key: 'v0Mps',
      kind: 'number',
      label: '入射初速度 v₀',
      unit: 'm/s',
      min: 2,
      max: 20,
      step: 1,
      defaultValue: 10,
    },
    {
      key: 'frictionN',
      kind: 'number',
      label: '恒定滑动阻力 f',
      unit: 'N',
      min: 5,
      max: 50,
      step: 1,
      defaultValue: 15,
    },
    {
      key: 'blockLengthM',
      kind: 'number',
      label: '木板长度 L',
      unit: 'm',
      min: 0.6,
      max: 5.0,
      step: 0.1,
      defaultValue: 3.2,
    },
  ],

  presets: bulletBlockPresets,

  layers: [
    { id: 'track', label: '光滑地面与双体位移标尺', defaultVisible: true },
    { id: 'energy-bars', label: '动能与摩擦生热 Q = f·d_相 账本', defaultVisible: true },
    { id: 'vt-mini', label: '共速/穿出 v-t 面积（相对位移）', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'vBullet', label: '滑块速度 v₁', unit: 'm/s', color: '#fb7185' },
    { key: 'vBlock', label: '木板速度 v₂', unit: 'm/s', color: '#38bdf8' },
    { key: 'relDispM', label: '相对位移 d_相', unit: 'm', color: '#fbbf24' },
    { key: 'heatQJ', label: '摩擦生热 Q', unit: 'J', color: '#f97316' },
    { key: 'totalMomentum', label: '系统总动量 p', unit: 'kg·m/s', color: '#4ade80' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.62, maxX: 2.62, minY: -1.74, maxY: 1.65 }),

  engine: bulletBlockEngine,

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    return [
      {
        id: 'bullet-block-props',
        label: `m=${params.bulletMassKg.toFixed(1)}kg / M=${params.blockMassKg.toFixed(1)}kg / f=${params.frictionN}N`,
        keys: ['bulletMassKg', 'blockMassKg', 'frictionN'],
        position: { x: 1.55, y: 1.18 },
        requiredLayer: 'track',
      },
    ];
  },

  getControlHandles(state, params): ControlHandle[] {
    const cam = getBulletBlockCamera(state, params);
    const blockStartX = cam.mapMeterToWorld(state.xBlock);
    const lenHandleX = clamp(cam.mapMeterToWorld(state.xBlock + params.blockLengthM), blockStartX + 0.28, BB_TRACK_R - 0.12);
    const vHandleX = clamp(blockStartX + clamp(params.v0Mps / 20, 0.12, 1) * 1.45, blockStartX + 0.2, BB_TRACK_R - 0.2);
    return [
      {
        id: 'drag-v0',
        label: `左右拖初速度矢量调 v₀ = ${params.v0Mps.toFixed(0)} m/s`,
        position: { x: vHandleX, y: 0.92 },
        origin: { x: blockStartX, y: 0.92 },
        hitSegment: { from: { x: blockStartX, y: 0.92 }, to: { x: vHandleX, y: 0.92 } },
        showLabelWhenIdle: false,
        handleKind: 'vector',
        color: '#fb7185',
        onDrag(worldPos) {
          const f = clamp((worldPos.x - blockStartX) / 1.45, 0.1, 1);
          return { v0Mps: clamp(Math.round(f * 20), 2, 20) };
        },
      },
      {
        id: 'drag-length',
        label: `左右拖长木板右端调板长 L = ${params.blockLengthM.toFixed(1)} m`,
        position: { x: lenHandleX, y: -0.05 },
        origin: { x: blockStartX, y: -0.05 },
        hitSegment: { from: { x: blockStartX, y: -0.05 }, to: { x: lenHandleX, y: -0.05 } },
        showLabelWhenIdle: false,
        handleKind: 'point',
        color: '#38bdf8',
        onDrag(worldPos) {
          const mAtPtr = cam.mapWorldToMeter(worldPos.x);
          const nextL = clamp(Math.round((mAtPtr - state.xBlock) * 10) / 10, 0.6, 5.0);
          return { blockLengthM: nextL };
        },
      },
    ];
  },

  getForceVectors(state, params): ForceVectorItem[] {
    if (state.phase !== 0) return [];
    return [
      {
        id: 'friction-on-bullet',
        label: `f = -${params.frictionN} N`,
        origin: { x: 0, y: 0.4 },
        force: { x: -params.frictionN, y: 0 },
        color: '#fb7185',
      },
      {
        id: 'friction-on-block',
        label: `f' = +${params.frictionN} N`,
        origin: { x: 0, y: -0.05 },
        force: { x: params.frictionN, y: 0 },
        color: '#38bdf8',
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    return [
      {
        id: 'momentum-cons',
        label: '系统水平动量守恒与共速公式',
        latex: 'm v_0 = (m + M) v_{\\text{共}}',
        substitutedLatex: `p = ${state.totalMomentum.toFixed(1)}\\,\\text{kg}\\cdot\\text{m/s},\\quad v_{\\text{共}} = ${state.vCommonMps.toFixed(2)}\\,\\text{m/s}`,
      },
      {
        id: 'heat-min-len',
        label: '摩擦生热与最小不滑落板长',
        latex: 'Q = f\\cdot d_{\\text{相}} = \\frac{1}{2}\\frac{mM}{m+M}v_0^2 \\Rightarrow L_{\\min} = \\frac{Q_{\\max}}{f}',
        substitutedLatex: `d_{\\text{相}} = ${state.relDispM.toFixed(2)}\\,\\text{m},\\quad Q = ${state.heatQJ.toFixed(1)}\\,\\text{J},\\quad L_{\\min} = ${state.minLengthM.toFixed(2)}\\,\\text{m}\\ (L=${params.blockLengthM.toFixed(1)}\\,\\text{m})`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    return {
      width: 820,
      height: 520,
      viewBox: { minX: -2.6, maxX: 2.6, minY: -1.8, maxY: 1.8 },
      title: '子弹打木块与滑块-木板模型',
      primitives: [
        { kind: 'line', x1: -2.4, y1: -0.25, x2: 2.4, y2: -0.25 },
        { kind: 'rect', x: -1.2, y: -0.25, width: clamp(params.blockLengthM * 0.45, 0.3, 2.2), height: 0.36 },
        { kind: 'block', cx: -1.2 + state.relDispM * 0.45, cy: 0.28, width: 0.32, height: 0.32, label: 'm' },
        {
          kind: 'text',
          x: 0,
          y: 1.5,
          text: `v1=${state.vBullet.toFixed(2)} | v2=${state.vBlock.toFixed(2)} | d相=${state.relDispM.toFixed(2)}m | Q=${state.heatQJ.toFixed(1)}J`,
          align: 'middle',
        },
      ],
    };
  },

  renderCanvas(ctx, state, params, viewport, activeLayers) {
    const isPaper = viewport.theme === 'projector';
    const fScale = labFontScale(viewport);
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const accentOrange = isPaper ? '#c2410c' : '#f97316';

    // 统一死区跟拍相机 + 恒定物理比例尺（先在静止死区内同框滑行，触边后平滑跟拍保持木板与划痕清晰比例）
    const cam = getBulletBlockCamera(state, params);
    const toWX = (mVal: number) => cam.mapMeterToWorld(mVal);
    const blockL = toWX(state.xBlock);
    const blockR = toWX(state.xBlock + params.blockLengthM);
    const bulletX = toWX(state.xBullet);

    // 1. 开放式视差无限光滑气垫面 + 实木纹理长木板 + 临界板长标尺 + 发光摩擦划痕 + 金属冲撞滑块
    if (activeLayers.has('track')) {
      const gL = worldToScreen(BB_TRACK_L, BB_TRACK_Y, viewport);
      const gR = worldToScreen(BB_TRACK_R, BB_TRACK_Y, viewport);
      ctx.save();
      const { railTopY } = drawInfiniteParallaxTrack(ctx, viewport, cam, {
        leftWorldX: BB_TRACK_L,
        rightWorldX: BB_TRACK_R,
        trackWorldY: BB_TRACK_Y,
        thicknessPx: 10,
        parallaxHeightWorld: 0.9,
        surfaceStyle: 'lab',
        isPaper,
        originLabel: '0m',
        bodyPosM: state.xBlock,
        showFollowBadge: false,
      });

      // 水平窗口裁剪，防止穿出后的滑块或边缘箭头溢出轨道两侧
      const clipTop = worldToScreen(BB_TRACK_L, 1.15, viewport).y;
      ctx.save();
      ctx.beginPath();
      ctx.rect(gL.x, clipTop, Math.max(40, gR.x - gL.x), railTopY - clipTop + 16);
      ctx.clip();

      // 实木长木板 M（渐变木色 + 水平木纹 + 顶部倒角）
      const bTL = worldToScreen(blockL, 0.16, viewport);
      const bBR = worldToScreen(blockR, BB_TRACK_Y, viewport);
      const bw = Math.max(24, bBR.x - bTL.x);
      const bh = Math.max(22, railTopY - bTL.y);
      const plankGrad = ctx.createLinearGradient(0, bTL.y, 0, railTopY);
      if (isPaper) {
        plankGrad.addColorStop(0, '#fde68a');
        plankGrad.addColorStop(0.5, '#d97706');
        plankGrad.addColorStop(1, '#92400e');
      } else {
        plankGrad.addColorStop(0, '#d97706');
        plankGrad.addColorStop(0.45, '#92400e');
        plankGrad.addColorStop(1, '#451a03');
      }
      ctx.fillStyle = plankGrad;
      ctx.strokeStyle = isPaper ? '#78350f' : '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(bTL.x, bTL.y, bw, bh, 4);
      ctx.fill();
      ctx.stroke();

      // 细木纹与临界最小板长 L_min 标尺线
      ctx.strokeStyle = isPaper ? 'rgba(120,53,15,0.22)' : 'rgba(254,243,199,0.16)';
      ctx.lineWidth = 1.1;
      for (let k = 1; k <= 2; k++) {
        const wy = bTL.y + (bh * k) / 3;
        ctx.beginPath();
        ctx.moveTo(bTL.x + 4, wy);
        ctx.lineTo(bTL.x + bw - 4, wy);
        ctx.stroke();
      }

      if (state.minLengthM <= params.blockLengthM + 0.01) {
        const minXpx = worldToScreen(toWX(state.xBlock + state.minLengthM), 0.16, viewport).x;
        ctx.strokeStyle = accentGreen;
        ctx.setLineDash([4, 3]);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(minXpx, bTL.y - 8);
        ctx.lineTo(minXpx, railTopY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = accentGreen;
        ctx.font = labFont(10, viewport, 700, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`L_min=${state.minLengthM.toFixed(2)}m`, minXpx, bTL.y - 10);
      }

      // 灼热发光摩擦划痕（相对位移 d_rel）
      const scratchEnd = worldToScreen(toWX(state.xBlock + state.relDispM), 0.16, viewport);
      if (scratchEnd.x > bTL.x + 2) {
        ctx.strokeStyle = 'rgba(249,115,22,0.42)';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(bTL.x + 2, bTL.y);
        ctx.lineTo(scratchEnd.x, bTL.y);
        ctx.stroke();
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(bTL.x + 2, bTL.y);
        ctx.lineTo(scratchEnd.x, bTL.y);
        ctx.stroke();
      }

      // 金属高光冲撞滑块/子弹 m（穿出远飞出右边界后自然移出视野）
      const mTL = worldToScreen(bulletX - 0.19, 0.56, viewport);
      const mBR = worldToScreen(bulletX + 0.19, 0.16, viewport);
      const mw = Math.max(36, mBR.x - mTL.x);
      const mh = Math.max(26, bTL.y - mTL.y);
      if (mTL.x < gR.x + 40 && mBR.x > gL.x - 40) {
        const mGrad = ctx.createLinearGradient(0, mTL.y, 0, bTL.y);
        if (isPaper) {
          mGrad.addColorStop(0, '#ffe4e6');
          mGrad.addColorStop(0.5, '#fb7185');
          mGrad.addColorStop(1, '#9f1239');
        } else {
          mGrad.addColorStop(0, '#fb7185');
          mGrad.addColorStop(0.45, '#9f1239');
          mGrad.addColorStop(1, '#4c0519');
        }
        ctx.fillStyle = mGrad;
        ctx.strokeStyle = '#fda4af';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(mTL.x, mTL.y, mw, mh, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.42)';
        ctx.fillRect(mTL.x + 4, mTL.y + 2, mw - 8, 2.5);

        ctx.fillStyle = '#ffffff';
        ctx.font = labFont(11, viewport, 700, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`m=${params.bulletMassKg}kg`, mTL.x + mw * 0.5, mTL.y + mh * 0.52);
      }

      ctx.fillStyle = '#fefce8';
      ctx.font = labFont(10.5, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const plankLabel =
        bw >= 150
          ? `木板 M=${params.blockMassKg}kg · L=${params.blockLengthM.toFixed(1)}m`
          : `M=${params.blockMassKg}kg·L=${params.blockLengthM.toFixed(1)}m`;
      ctx.fillText(plankLabel, bTL.x + bw * 0.5, bTL.y + bh * 0.54, Math.max(20, bw - 10));

      // 相对滑动阶段绘制清晰成对摩擦内力矢量（避免压木板内部文字）
      if (state.phase === 0) {
        drawCrispVector(ctx, mTL.x, mTL.y + mh * 0.5, mTL.x - 42, mTL.y + mh * 0.5, accentRose, `f=${params.frictionN}N`, isPaper, viewport, -20);
        drawCrispVector(ctx, bTL.x + bw, bTL.y + bh * 0.5, bTL.x + bw + 42, bTL.y + bh * 0.5, accentBlue, `f'=${params.frictionN}N`, isPaper, viewport, -20);
      }
      ctx.restore();

      // 顶部状态胶囊提示条（跟拍态附带实时木板位移提示）
      const statusPt = worldToScreen(0, 1.44, viewport);
      const camSuffix = cam.isFollowing ? ` · x₂=${state.xBlock.toFixed(1)}m` : '';
      const statusText =
        state.phase === 1
          ? `● 已共速嵌入：v₁=v₂=${state.vCommonMps.toFixed(2)} m/s（Q=${state.heatQJ.toFixed(1)} J）${camSuffix}`
          : state.phase === 2
            ? `● 已穿出滑落：v₁=${state.vBullet.toFixed(2)} > v₂=${state.vBlock.toFixed(2)} m/s${camSuffix}`
            : `● 相对滑动生热：v₁=${state.vBullet.toFixed(2)} ↓ | v₂=${state.vBlock.toFixed(2)} ↑ | d_相=${state.relDispM.toFixed(2)} m${camSuffix}`;
      const statusCol = state.phase === 2 ? accentRose : state.phase === 1 ? accentGreen : accentAmber;
      ctx.font = labFont(11.5, viewport, 700, false);
      const maxBannerW = Math.max(180, viewport.width - 28);
      const tw = Math.min(maxBannerW, ctx.measureText(statusText).width + 24);
      const th = Math.round(24 * fScale);
      const bxCenter = Math.max(tw * 0.5 + 10, Math.min(viewport.width - tw * 0.5 - 10, statusPt.x));
      ctx.fillStyle = isPaper ? 'rgba(248,250,252,0.94)' : 'rgba(15,23,42,0.86)';
      ctx.strokeStyle = statusCol;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(bxCenter - tw * 0.5, statusPt.y - th * 0.5, tw, th, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = statusCol;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(statusText, bxCenter, statusPt.y + 0.5, tw - 16);
      ctx.restore();
    }

    // 2. 左下：仪器级能量转化柱状对账（E_k0 / E_k总 / 生热 Q）
    if (activeLayers.has('energy-bars')) {
      const eTL = worldToScreen(-2.5, -0.52, viewport);
      const eBR = worldToScreen(-0.08, -1.66, viewport);
      const { innerL, innerT, innerR, innerB } = drawInstrumentPanel(
        ctx,
        eTL.x,
        eTL.y,
        eBR.x - eTL.x,
        eBR.y - eTL.y,
        '能量对账 (E_k总+Q=E_k0)',
        isPaper,
        viewport
      );

      ctx.save();
      const maxE = Math.max(1, state.initEkJ * 1.12);
      const bars = [
        { label: '初动能', val: state.initEkJ, col: muted },
        { label: '现动能', val: state.totalEkJ, col: accentBlue },
        { label: '生热 Q', val: state.heatQJ, col: accentOrange },
      ];
      const baseY = innerB - 2;
      const topValueReserve = Math.round(18 * fScale);
      const maxH = Math.max(24, baseY - innerT - topValueReserve);
      const areaL = Math.max(eTL.x + 10, innerL - Math.round(10 * fScale));
      const step = (innerR - areaL) / 3;
      const bwBar = Math.max(20, Math.min(44, step * 0.52));

      bars.forEach((b, idx) => {
        const cx = areaL + step * (idx + 0.5);
        const h = clamp((b.val / maxE) * maxH, 3, maxH);
        ctx.fillStyle = isPaper ? 'rgba(148,163,184,0.18)' : 'rgba(51,65,85,0.42)';
        ctx.beginPath();
        ctx.roundRect(cx - bwBar * 0.5, baseY - maxH, bwBar, maxH, 4);
        ctx.fill();

        ctx.fillStyle = b.col;
        ctx.beginPath();
        ctx.roundRect(cx - bwBar * 0.5, baseY - h, bwBar, h, 4);
        ctx.fill();

        ctx.fillStyle = ink;
        ctx.font = labFont(10.5, viewport, 700, false);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(b.label, cx, baseY + 5, Math.max(20, step - 6));
        ctx.fillStyle = b.col;
        ctx.font = labFont(10.5, viewport, 700, true);
        ctx.textBaseline = 'bottom';
        ctx.fillText(`${b.val.toFixed(1)}J`, cx, Math.max(innerT + 12, baseY - h - 2), Math.max(20, step - 4));
      });
      ctx.restore();
    }

    // 3. 右下：仪器级 v-t 图像（阴影三角形面积 = 相对位移 d_相）
    if (activeLayers.has('vt-mini')) {
      const vTL = worldToScreen(0.12, -0.52, viewport);
      const vBR = worldToScreen(2.52, -1.66, viewport);
      const { innerL, innerT, innerR, innerB } = drawInstrumentPanel(
        ctx,
        vTL.x,
        vTL.y,
        vBR.x - vTL.x,
        vBR.y - vTL.y,
        `v-t 图 (面积 d_相=${state.relDispM.toFixed(2)}m)`,
        isPaper,
        viewport
      );

      ctx.save();
      const ox = innerL;
      const oy = innerB - 2;
      const pw = Math.max(40, innerR - ox);
      const ph = Math.max(36, oy - innerT);

      const tCom = (params.v0Mps - state.vCommonMps) / (params.frictionN / params.bulletMassKg);
      const tAxis = Math.max(0.5, tCom * 1.35);
      const vAxis = Math.max(2, params.v0Mps * 1.15);

      // 网格与速度刻度
      ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.28)' : 'rgba(148,163,184,0.16)';
      ctx.lineWidth = 1;
      ctx.font = labFont(10, viewport, 600, true);
      ctx.fillStyle = muted;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (const frac of [0, 0.5, 1]) {
        const gy = oy - frac * ph;
        ctx.beginPath();
        ctx.moveTo(ox, gy);
        ctx.lineTo(ox + pw, gy);
        ctx.stroke();
        ctx.fillText(`${(vAxis * frac).toFixed(0)}`, ox - 5, gy);
      }

      ctx.strokeStyle = isPaper ? '#334155' : '#94a3b8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ox, innerT - 3);
      ctx.lineTo(ox, oy);
      ctx.lineTo(ox + pw + 3, oy);
      ctx.stroke();

      const xCom = ox + (tCom / tAxis) * pw;
      const yV0 = oy - (params.v0Mps / vAxis) * ph;
      const yCom = oy - (state.vCommonMps / vAxis) * ph;

      // 相对位移阴影三角形
      ctx.fillStyle = isPaper ? 'rgba(249,115,22,0.22)' : 'rgba(249,115,22,0.28)';
      ctx.beginPath();
      ctx.moveTo(ox, yV0);
      ctx.lineTo(xCom, yCom);
      ctx.lineTo(ox, oy);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = accentRose;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(ox, yV0);
      ctx.lineTo(xCom, yCom);
      ctx.lineTo(ox + pw, yCom);
      ctx.stroke();

      ctx.strokeStyle = accentBlue;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(xCom, yCom);
      ctx.lineTo(ox + pw, yCom);
      ctx.stroke();

      // 共速点高亮与当前时刻扫描竖线
      ctx.fillStyle = accentGreen;
      ctx.beginPath();
      ctx.arc(xCom, yCom, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = accentGreen;
      ctx.font = labFont(10, viewport, 700, true);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`v共=${state.vCommonMps.toFixed(1)}`, xCom + 5, yCom - 3);

      const curX = ox + clamp(state.t / tAxis, 0, 1) * pw;
      ctx.strokeStyle = accentAmber;
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(curX, innerT);
      ctx.lineTo(curX, oy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  },
};
export default bulletBlockPlugin;
