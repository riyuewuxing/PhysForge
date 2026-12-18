import { worldToScreen, type Viewport } from '@physforge/sim-sdk';
import { labFont } from './textbookVisualKit.js';

export interface DeadZoneCamera1DConfig {
  /** 物理 0 m 对应的画布世界坐标（水平为 worldX，竖直为 worldY） */
  readonly originWorld: number;
  /** 每米对应的世界坐标跨度（> 0） */
  readonly scaleWorldPerM: number;
  /** 正向死区安全线世界坐标（右边界 / 上边界，必须 >= originWorld） */
  readonly deadZoneMaxWorld: number;
  /** 负向死区安全线世界坐标（左边界 / 下边界，默认等于 originWorld） */
  readonly deadZoneMinWorld?: number;
}

export interface DeadZoneCamera1DState {
  /** 当前相机偏移量（单位 m）：死区内恒为 0；触及安全线后无缝跟拍 */
  readonly camM: number;
  /** 被跟拍物体在当前相机下的世界坐标（死区内自由移动，触边后稳居安全线） */
  readonly bodyWorld: number;
  /** 是否处于跟拍态（false = 静止镜头死区起跑；true = 镜头平稳跟拍） */
  readonly isFollowing: boolean;
  /** 跟拍方向：1 正向跟拍，-1 负向跟拍，0 镜头静止 */
  readonly followDir: -1 | 0 | 1;
  /** 每米世界跨度（归一化正值） */
  readonly scaleWorldPerM: number;
  /** 将任意物理坐标（m）映射到当前画布世界坐标 */
  readonly mapMeterToWorld: (m: number) => number;
  /** 将画布世界坐标逆映射回物理坐标（m） */
  readonly mapWorldToMeter: (w: number) => number;
}

/**
 * 1D 无状态死区跟拍相机（Dead-Zone Follow Camera）：
 * - 起步阶段：物体在 [deadZoneMinWorld, deadZoneMaxWorld] 死区安全窗内按真实坐标自由移动，镜头完全静止（camM = 0）；
 * - 跟拍阶段：物体抵达安全线后平稳停在安全线位置，镜头以 1:1 物理速度无缝接管（零跳变、完全可逆、支持回放）；
 * - 反向折返：物体折返先在死区窗内真实回移至另一侧安全线，再平滑切入反向跟拍。
 */
export function resolveDeadZoneCamera1D(posM: number, config: DeadZoneCamera1DConfig): DeadZoneCamera1DState {
  const safePosM = Number.isFinite(posM) ? posM : 0;
  const scale = Math.max(1e-6, Number.isFinite(config.scaleWorldPerM) ? config.scaleWorldPerM : 0.25);
  const origin = config.originWorld;
  const maxW = Math.max(origin, config.deadZoneMaxWorld);
  const minW = Math.min(origin, config.deadZoneMinWorld ?? origin);

  const rawWorld = origin + safePosM * scale;
  let camM = 0;
  let bodyWorld = rawWorld;
  let isFollowing = false;
  let followDir: -1 | 0 | 1 = 0;

  if (rawWorld > maxW) {
    bodyWorld = maxW;
    camM = safePosM - (maxW - origin) / scale;
    isFollowing = true;
    followDir = 1;
  } else if (rawWorld < minW) {
    bodyWorld = minW;
    camM = safePosM - (minW - origin) / scale;
    isFollowing = true;
    followDir = -1;
  }

  return {
    camM,
    bodyWorld,
    isFollowing,
    followDir,
    scaleWorldPerM: scale,
    mapMeterToWorld: (m: number) => origin + (m - camM) * scale,
    mapWorldToMeter: (w: number) => camM + (w - origin) / scale,
  };
}

/** 根据可视米数跨度自动选用 1-2-5 优雅刻度步长，确保刻度稀疏舒展不重叠 */
export function chooseNiceMeterStep(visibleSpanM: number, targetTickCount = 6): number {
  const span = Math.max(0.5, Math.abs(visibleSpanM));
  const raw = span / Math.max(2, targetTickCount);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  if (norm <= 1.2) return mag;
  if (norm <= 2.4) return 2 * mag;
  if (norm <= 6.5) return 5 * mag;
  return 10 * mag;
}

export interface InfiniteParallaxTrackOptions {
  /** 轨道可视左边界（世界 X） */
  readonly leftWorldX: number;
  /** 轨道可视右边界（世界 X） */
  readonly rightWorldX: number;
  /** 轨道中心线世界 Y */
  readonly trackWorldY: number;
  /** 轨道表面厚度（px） */
  readonly thicknessPx: number;
  /** 远景视差参照层高度（世界单位，默认 0.72；设 0 可关闭） */
  readonly parallaxHeightWorld?: number;
  /** 远景视差倍率（默认 0.35） */
  readonly parallaxFactor?: number;
  /** 表面材质风格：'lab' 开放式拉丝实验导轨 | 'road' 开放式公路路面 */
  readonly surfaceStyle?: 'lab' | 'road';
  /** 是否为白底投影主题 */
  readonly isPaper: boolean;
  /** 是否绘制 0m 琥珀色起跑标志桩（默认 true） */
  readonly showOriginMarker?: boolean;
  /** 起跑标桩文字（默认 '0m'） */
  readonly originLabel?: string;
  /** 跟拍态角标文案（不传且提供 bodyPosM 时自动生成） */
  readonly followBadgeText?: string;
  /** 是否在跟拍态显示极简跟随角标（默认 true） */
  readonly showFollowBadge?: boolean;
  /** 物体当前真实位移（用于默认角标显示） */
  readonly bodyPosM?: number;
  /** 手动指定刻度步长（m），默认自适应 */
  readonly tickStepM?: number;
}

export interface InfiniteTrackGeometry {
  readonly railTopY: number;
  readonly railBottomY: number;
  readonly leftScreenX: number;
  readonly rightScreenX: number;
}

function formatMeterTick(m: number, step: number): string {
  if (Math.abs(m) < 1e-6) return '0m';
  if (step < 1) return `${m.toFixed(1)}m`;
  return `${Math.round(m)}m`;
}

/**
 * 绘制无支腿、无假挡板、两端渐变淡出的开放式视差无限水平轨道：
 * - 远景视差层（0.35× 速）：极淡背景参考竖线与参照柱，提供深度运动线索；
 * - 近景表面纹理层（1.0× 速）：随 camM 精确同步滚动的导轨刻槽/公路虚线与自适应米尺；
 * - 真实 0m 起跑标志桩（1.0× 速）：起跑阶段锚定地面静止参考，进入跟拍后自然向左退出视野；
 * - 跟拍态极简状态角标：仅在 isFollowing === true 时低调提示，绝不干扰死区起跑帧。
 */
export function drawInfiniteParallaxTrack(
  ctx: CanvasRenderingContext2D,
  viewport: Viewport,
  cam: DeadZoneCamera1DState,
  opts: InfiniteParallaxTrackOptions
): InfiniteTrackGeometry {
  const {
    leftWorldX,
    rightWorldX,
    trackWorldY,
    thicknessPx,
    parallaxHeightWorld = 0.72,
    parallaxFactor = 0.35,
    surfaceStyle = 'lab',
    isPaper,
    showOriginMarker = true,
    originLabel = '0m',
    showFollowBadge = true,
    bodyPosM,
  } = opts;

  const pL = worldToScreen(leftWorldX, trackWorldY, viewport);
  const pR = worldToScreen(rightWorldX, trackWorldY, viewport);
  const spanPx = Math.max(24, pR.x - pL.x);
  const h = Math.max(8, thicknessPx);
  const half = h * 0.5;
  const railTopY = pL.y - half;
  const railBottomY = pL.y + half;

  const minM = cam.mapWorldToMeter(leftWorldX);
  const maxM = cam.mapWorldToMeter(rightWorldX);
  const visibleSpanM = Math.max(0.5, maxM - minM);
  const stepM = opts.tickStepM ?? chooseNiceMeterStep(visibleSpanM, 6);

  const muted = isPaper ? '#475569' : '#94a3b8';
  const accentAmber = isPaper ? '#b45309' : '#fbbf24';
  const accentBlue = isPaper ? '#0369a1' : '#38bdf8';

  ctx.save();

  // 1. 远景视差层（0.35× 速：淡淡的开放空间参照竖线与远景标桩，根治传送带平面感）
  if (parallaxHeightWorld > 0.05) {
    const pTop = worldToScreen(leftWorldX, trackWorldY + parallaxHeightWorld, viewport);
    const farStepM = stepM * 2;
    const farCamM = cam.camM * parallaxFactor;
    const farMinM = farCamM + (leftWorldX - cam.mapMeterToWorld(cam.camM)) / cam.scaleWorldPerM;
    const farMaxM = farMinM + visibleSpanM;
    const farStart = Math.floor(farMinM / farStepM) * farStepM;

    ctx.save();
    for (let fm = farStart; fm <= farMaxM + farStepM * 0.5; fm += farStepM) {
      const worldX = cam.mapMeterToWorld(cam.camM) + (fm - farCamM) * cam.scaleWorldPerM;
      if (worldX <= leftWorldX + 0.08 || worldX >= rightWorldX - 0.08) continue;
      const sx = worldToScreen(worldX, trackWorldY, viewport).x;
      const edgeFade = Math.min(1, Math.min(sx - pL.x, pR.x - sx) / Math.max(24, spanPx * 0.14));
      if (edgeFade <= 0.05) continue;

      ctx.strokeStyle = isPaper
        ? `rgba(100,116,139,${(0.16 * edgeFade).toFixed(3)})`
        : `rgba(148,163,184,${(0.14 * edgeFade).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(sx, pTop.y);
      ctx.lineTo(sx, railTopY - 2);
      ctx.stroke();

      // 远景底座小参照柱帽
      ctx.setLineDash([]);
      ctx.fillStyle = isPaper
        ? `rgba(100,116,139,${(0.22 * edgeFade).toFixed(3)})`
        : `rgba(148,163,184,${(0.2 * edgeFade).toFixed(3)})`;
      ctx.fillRect(sx - 2, railTopY - 9, 4, 7);
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 2. 开放式无限轨道/路面主体（严禁绘制两端固定桌腿与硬堵块，采用水平两端渐变淡出！）
  const bodyGrad = ctx.createLinearGradient(pL.x, 0, pR.x, 0);
  if (surfaceStyle === 'road') {
    if (isPaper) {
      bodyGrad.addColorStop(0, 'rgba(71,85,105,0)');
      bodyGrad.addColorStop(0.08, 'rgba(71,85,105,0.88)');
      bodyGrad.addColorStop(0.92, 'rgba(71,85,105,0.88)');
      bodyGrad.addColorStop(1, 'rgba(71,85,105,0)');
    } else {
      bodyGrad.addColorStop(0, 'rgba(30,41,59,0)');
      bodyGrad.addColorStop(0.08, 'rgba(51,65,85,0.92)');
      bodyGrad.addColorStop(0.92, 'rgba(51,65,85,0.92)');
      bodyGrad.addColorStop(1, 'rgba(30,41,59,0)');
    }
  } else if (isPaper) {
    bodyGrad.addColorStop(0, 'rgba(148,163,184,0)');
    bodyGrad.addColorStop(0.08, 'rgba(148,163,184,0.92)');
    bodyGrad.addColorStop(0.5, 'rgba(203,213,225,0.96)');
    bodyGrad.addColorStop(0.92, 'rgba(148,163,184,0.92)');
    bodyGrad.addColorStop(1, 'rgba(148,163,184,0)');
  } else {
    bodyGrad.addColorStop(0, 'rgba(51,65,85,0)');
    bodyGrad.addColorStop(0.08, 'rgba(100,116,139,0.88)');
    bodyGrad.addColorStop(0.5, 'rgba(148,163,184,0.86)');
    bodyGrad.addColorStop(0.92, 'rgba(100,116,139,0.88)');
    bodyGrad.addColorStop(1, 'rgba(51,65,85,0)');
  }

  ctx.fillStyle = bodyGrad;
  ctx.fillRect(pL.x, railTopY, spanPx, h);

  // 顶部与底部精细边缘金属高光线（同样两端渐隐）
  const edgeGrad = ctx.createLinearGradient(pL.x, 0, pR.x, 0);
  const topCol = isPaper ? 'rgba(51,65,85,0.75)' : 'rgba(226,232,240,0.68)';
  const edgeZero = isPaper ? 'rgba(51,65,85,0)' : 'rgba(226,232,240,0)';
  edgeGrad.addColorStop(0, edgeZero);
  edgeGrad.addColorStop(0.1, topCol);
  edgeGrad.addColorStop(0.9, topCol);
  edgeGrad.addColorStop(1, edgeZero);
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(pL.x, railTopY, spanPx, 1.8);

  const shadowGrad = ctx.createLinearGradient(pL.x, 0, pR.x, 0);
  const botCol = isPaper ? 'rgba(15,23,42,0.22)' : 'rgba(2,6,23,0.52)';
  shadowGrad.addColorStop(0, 'rgba(2,6,23,0)');
  shadowGrad.addColorStop(0.1, botCol);
  shadowGrad.addColorStop(0.9, botCol);
  shadowGrad.addColorStop(1, 'rgba(2,6,23,0)');
  ctx.fillStyle = shadowGrad;
  ctx.fillRect(pL.x, railBottomY, spanPx, 3.5);

  // 3. 近景表面精细纹理（1.0× 真实物理速度移动）
  const subStepM = stepM * 0.25;
  const subStart = Math.floor(minM / subStepM) * subStepM;
  for (let sm = subStart; sm <= maxM + subStepM * 0.5; sm += subStepM) {
    const wx = cam.mapMeterToWorld(sm);
    const sx = worldToScreen(wx, trackWorldY, viewport).x;
    if (sx <= pL.x + 8 || sx >= pR.x - 8) continue;
    const edgeFade = Math.min(1, Math.min(sx - pL.x, pR.x - sx) / Math.max(18, spanPx * 0.1));
    if (edgeFade <= 0.08) continue;

    if (surfaceStyle === 'road') {
      // 公路中线白色/琥珀色移动标线
      ctx.fillStyle = isPaper
        ? `rgba(254,243,199,${(0.85 * edgeFade).toFixed(3)})`
        : `rgba(251,191,36,${(0.72 * edgeFade).toFixed(3)})`;
      ctx.fillRect(sx - 6, pL.y - 1.2, 12, 2.4);
    } else {
      // 实验导轨细密表面刻槽纹
      ctx.strokeStyle = isPaper
        ? `rgba(30,41,59,${(0.24 * edgeFade).toFixed(3)})`
        : `rgba(15,23,42,${(0.45 * edgeFade).toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(sx, railTopY + 2);
      ctx.lineTo(sx, railBottomY - 2);
      ctx.stroke();
    }
  }

  // 4. 近景米尺主刻度与数字（1.0× 速，边缘渐隐防裁切）
  const firstTick = Math.ceil(minM / stepM) * stepM;
  ctx.font = labFont(10.5, viewport, 600, true);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let m = firstTick; m <= maxM + 1e-6; m += stepM) {
    const cleanM = Math.abs(m) < 1e-6 ? 0 : m;
    const wx = cam.mapMeterToWorld(cleanM);
    const sx = worldToScreen(wx, trackWorldY, viewport).x;
    if (sx < pL.x + 18 || sx > pR.x - 18) continue;
    const isZero = cleanM === 0;
    const edgeFade = Math.min(1, Math.min(sx - pL.x, pR.x - sx) / Math.max(24, spanPx * 0.1));

    ctx.save();
    ctx.globalAlpha = edgeFade;
    ctx.strokeStyle = isZero ? accentAmber : isPaper ? '#64748b' : 'rgba(148,163,184,0.58)';
    ctx.lineWidth = isZero ? 2.2 : 1.4;
    ctx.beginPath();
    ctx.moveTo(sx, railBottomY);
    ctx.lineTo(sx, railBottomY + (isZero ? 9 : 6));
    ctx.stroke();

    ctx.fillStyle = isZero ? accentAmber : muted;
    ctx.fillText(formatMeterTick(cleanM, stepM), sx, railBottomY + 9);
    ctx.restore();
  }

  // 5. 真实 0m 起跑标志桩（1.0× 速：起跑期稳立地面，进入跟拍态后平滑向左滑出画面）
  if (showOriginMarker) {
    const zeroW = cam.mapMeterToWorld(0);
    const zeroS = worldToScreen(zeroW, trackWorldY, viewport);
    if (zeroS.x >= pL.x + 12 && zeroS.x <= pR.x - 12) {
      const edgeFade = Math.min(1, Math.min(zeroS.x - pL.x, pR.x - zeroS.x) / 28);
      ctx.save();
      ctx.globalAlpha = edgeFade;
      // 垂直细起跑基准虚线
      ctx.strokeStyle = isPaper ? 'rgba(180,83,9,0.58)' : 'rgba(251,191,36,0.58)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(zeroS.x, railTopY - 34);
      ctx.lineTo(zeroS.x, railTopY);
      ctx.stroke();
      ctx.setLineDash([]);

      // 琥珀色底座三角起跑桩
      ctx.fillStyle = accentAmber;
      ctx.beginPath();
      ctx.moveTo(zeroS.x, railTopY);
      ctx.lineTo(zeroS.x - 5, railTopY - 8);
      ctx.lineTo(zeroS.x + 5, railTopY - 8);
      ctx.closePath();
      ctx.fill();

      // 顶部迷你起点旗牌（仅在非默认纯 "0m" 时补充）
      if (originLabel && originLabel !== '0m') {
        ctx.font = labFont(9.5, viewport, 700, true);
        ctx.fillStyle = accentAmber;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(originLabel, zeroS.x, railTopY - 35);
      }
      ctx.restore();
    }
  }

  // 6. 跟拍态极简状态轻提示（仅在 isFollowing === true 时显现，底边距不足时自动翻至轨道右上方防裁切）
  if (showFollowBadge && cam.isFollowing) {
    const text =
      opts.followBadgeText ??
      (bodyPosM !== undefined ? `▸ 镜头随动 · x = ${bodyPosM.toFixed(1)} m` : '▸ 镜头随动');
    ctx.font = labFont(10, viewport, 700, true);
    const tw = ctx.measureText(text).width + 14;
    const bx = Math.max(8, Math.min(viewport.width - tw - 8, pR.x - tw - 4));
    const belowY = railBottomY + 25;
    const by =
      belowY + 20 <= viewport.height - 6
        ? belowY
        : Math.max(8, Math.min(viewport.height - 24, railTopY - 26));
    ctx.fillStyle = isPaper ? 'rgba(224,242,254,0.92)' : 'rgba(15,23,42,0.82)';
    ctx.strokeStyle = isPaper ? 'rgba(3,105,161,0.45)' : 'rgba(56,189,248,0.45)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(bx, by, tw, 18, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accentBlue;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + tw * 0.5, by + 9.2);
  }

  ctx.restore();
  return { railTopY, railBottomY, leftScreenX: pL.x, rightScreenX: pR.x };
}

export interface InfiniteParallaxShaftOptions {
  /** 井道中心世界 X */
  readonly centerWorldX: number;
  /** 井道总宽度（世界单位） */
  readonly widthWorld: number;
  /** 井道底部世界 Y */
  readonly bottomWorldY: number;
  /** 井道顶部世界 Y */
  readonly topWorldY: number;
  /** 每层楼高度（m，默认 3.0 m） */
  readonly floorHeightM?: number;
  /** 远景视差倍率（默认 0.35） */
  readonly parallaxFactor?: number;
  /** 是否为白底投影主题 */
  readonly isPaper: boolean;
  /** 当前高度（m），用于默认跟拍角标 */
  readonly bodyPosM?: number;
  /** 是否显示跟拍态角标（默认 true） */
  readonly showFollowBadge?: boolean;
}

export interface InfiniteShaftGeometry {
  readonly leftScreenX: number;
  readonly rightScreenX: number;
  readonly topScreenY: number;
  readonly bottomScreenY: number;
}

/**
 * 绘制上下两端渐变淡出的开放式视差竖直电梯井道（用于竖直 1D 死区跟拍）：
 * - 井道背板混凝土接缝按 0.35× 视差缓移；
 * - 两侧钢导轨锚栓与楼层标尺（1F/2F/...）按 1.0× 真实高度移动；
 * - 起始 1F（y = 0 m）标线在起跑期稳居井道底部，轿厢离窗后平滑移出视野。
 */
export function drawInfiniteParallaxShaft(
  ctx: CanvasRenderingContext2D,
  viewport: Viewport,
  camY: DeadZoneCamera1DState,
  opts: InfiniteParallaxShaftOptions
): InfiniteShaftGeometry {
  const {
    centerWorldX,
    widthWorld,
    bottomWorldY,
    topWorldY,
    floorHeightM = 3.0,
    parallaxFactor = 0.35,
    isPaper,
    bodyPosM,
    showFollowBadge = true,
  } = opts;

  const halfW = widthWorld * 0.5;
  const pTL = worldToScreen(centerWorldX - halfW, topWorldY, viewport);
  const pBR = worldToScreen(centerWorldX + halfW, bottomWorldY, viewport);
  const shaftW = Math.max(40, pBR.x - pTL.x);
  const shaftH = Math.max(60, pBR.y - pTL.y);

  const minM = camY.mapWorldToMeter(bottomWorldY);
  const maxM = camY.mapWorldToMeter(topWorldY);
  const visibleSpanM = Math.max(1, maxM - minM);

  const muted = isPaper ? '#475569' : '#94a3b8';
  const accentAmber = isPaper ? '#b45309' : '#fbbf24';
  const accentBlue = isPaper ? '#0369a1' : '#38bdf8';

  ctx.save();

  // 1. 井道竖直渐变底槽（上下两端柔和淡出，体现无限深井）
  const bgGrad = ctx.createLinearGradient(0, pTL.y, 0, pBR.y);
  if (isPaper) {
    bgGrad.addColorStop(0, 'rgba(226,232,240,0.05)');
    bgGrad.addColorStop(0.1, 'rgba(226,232,240,0.72)');
    bgGrad.addColorStop(0.9, 'rgba(226,232,240,0.72)');
    bgGrad.addColorStop(1, 'rgba(226,232,240,0.05)');
  } else {
    bgGrad.addColorStop(0, 'rgba(15,23,42,0.08)');
    bgGrad.addColorStop(0.1, 'rgba(15,23,42,0.78)');
    bgGrad.addColorStop(0.9, 'rgba(15,23,42,0.78)');
    bgGrad.addColorStop(1, 'rgba(15,23,42,0.08)');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(pTL.x, pTL.y, shaftW, shaftH);

  // 2. 远景视差背墙横缝（0.35× 速）
  const farStepM = floorHeightM * 1.5;
  const farCamM = camY.camM * parallaxFactor;
  const farMinM = farCamM + (bottomWorldY - camY.mapMeterToWorld(camY.camM)) / camY.scaleWorldPerM;
  const farMaxM = farMinM + visibleSpanM;
  const farStart = Math.floor(farMinM / farStepM) * farStepM;
  for (let fm = farStart; fm <= farMaxM + farStepM * 0.5; fm += farStepM) {
    const wy = camY.mapMeterToWorld(camY.camM) + (fm - farCamM) * camY.scaleWorldPerM;
    const sy = worldToScreen(centerWorldX, wy, viewport).y;
    if (sy <= pTL.y + 10 || sy >= pBR.y - 10) continue;
    const fade = Math.min(1, Math.min(sy - pTL.y, pBR.y - sy) / 28);
    ctx.strokeStyle = isPaper
      ? `rgba(100,116,139,${(0.18 * fade).toFixed(3)})`
      : `rgba(148,163,184,${(0.14 * fade).toFixed(3)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pTL.x + 8, sy);
    ctx.lineTo(pBR.x - 8, sy);
    ctx.stroke();
  }

  // 3. 左右钢制竖直导轨条（上下两端渐隐）
  const railGrad = ctx.createLinearGradient(0, pTL.y, 0, pBR.y);
  const railMid = isPaper ? 'rgba(71,85,105,0.88)' : 'rgba(148,163,184,0.72)';
  railGrad.addColorStop(0, 'rgba(148,163,184,0)');
  railGrad.addColorStop(0.08, railMid);
  railGrad.addColorStop(0.92, railMid);
  railGrad.addColorStop(1, 'rgba(148,163,184,0)');
  ctx.fillStyle = railGrad;
  ctx.fillRect(pTL.x, pTL.y, 5, shaftH);
  ctx.fillRect(pBR.x - 5, pTL.y, 5, shaftH);

  // 4. 近景 1.0× 导轨锚栓与楼层高度标尺
  const boltStepM = Math.max(0.75, floorHeightM * 0.5);
  const boltStart = Math.floor(minM / boltStepM) * boltStepM;
  for (let bm = boltStart; bm <= maxM + boltStepM * 0.5; bm += boltStepM) {
    const wy = camY.mapMeterToWorld(bm);
    const sy = worldToScreen(centerWorldX, wy, viewport).y;
    if (sy <= pTL.y + 12 || sy >= pBR.y - 12) continue;
    const fade = Math.min(1, Math.min(sy - pTL.y, pBR.y - sy) / 24);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.fillStyle = isPaper ? '#334155' : '#cbd5e1';
    ctx.fillRect(pTL.x + 1, sy - 2, 7, 4);
    ctx.fillRect(pBR.x - 8, sy - 2, 7, 4);
    ctx.restore();
  }

  const floorStepM = Math.max(1, floorHeightM);
  const firstFloorIdx = Math.ceil(minM / floorStepM);
  const lastFloorIdx = Math.floor(maxM / floorStepM);
  ctx.font = labFont(10.5, viewport, 700, true);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let idx = firstFloorIdx; idx <= lastFloorIdx; idx++) {
    const fm = idx * floorStepM;
    const wy = camY.mapMeterToWorld(fm);
    const sy = worldToScreen(centerWorldX, wy, viewport).y;
    if (sy <= pTL.y + 14 || sy >= pBR.y - 14) continue;
    const isOrigin = idx === 0;
    const fade = Math.min(1, Math.min(sy - pTL.y, pBR.y - sy) / 24);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.strokeStyle = isOrigin ? accentAmber : isPaper ? 'rgba(71,85,105,0.45)' : 'rgba(148,163,184,0.38)';
    ctx.lineWidth = isOrigin ? 1.8 : 1.1;
    ctx.setLineDash(isOrigin ? [5, 3] : [3, 4]);
    ctx.beginPath();
    ctx.moveTo(pTL.x + 6, sy);
    ctx.lineTo(pBR.x - 6, sy);
    ctx.stroke();
    ctx.setLineDash([]);

    const floorNum = idx >= 0 ? `${idx + 1}F` : `B${Math.abs(idx)}`;
    ctx.fillStyle = isOrigin ? accentAmber : muted;
    ctx.fillText(`${floorNum} (${Math.round(fm)}m)`, pTL.x - 8, sy);
    ctx.restore();
  }

  // 5. 跟拍态极简状态角标（稳居井道底缘内侧，杜绝贴底裁切与遮挡钢缆）
  if (showFollowBadge && camY.isFollowing) {
    const text = bodyPosM !== undefined ? `▸ 轿厢跟拍 · y = ${bodyPosM.toFixed(1)} m` : '▸ 轿厢跟拍';
    ctx.font = labFont(10, viewport, 700, true);
    const tw = ctx.measureText(text).width + 14;
    const bx = Math.max(8, Math.min(viewport.width - tw - 8, pTL.x + (shaftW - tw) * 0.5));
    const by = Math.max(8, Math.min(viewport.height - 24, pBR.y - 22));
    ctx.fillStyle = isPaper ? 'rgba(224,242,254,0.92)' : 'rgba(15,23,42,0.84)';
    ctx.strokeStyle = isPaper ? 'rgba(3,105,161,0.45)' : 'rgba(56,189,248,0.45)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(bx, by, tw, 18, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accentBlue;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + tw * 0.5, by + 9.2);
  }

  ctx.restore();
  return {
    leftScreenX: pTL.x,
    rightScreenX: pBR.x,
    topScreenY: pTL.y,
    bottomScreenY: pBR.y,
  };
}
