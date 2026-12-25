import type { Viewport } from '@physforge/sim-sdk';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * 大屏自适应文字缩放系数：保证 1280×720 到 4K 投影屏上文字始终清晰锐利，绝不缩成蚂蚁字。
 */
export function labFontScale(viewport: Pick<Viewport, 'width' | 'height'>): number {
  const s = Math.min(viewport.width / 1200, viewport.height / 660);
  return clamp(s, 0.92, 1.85);
}

export function labFont(
  basePx: number,
  viewport: Pick<Viewport, 'width' | 'height'>,
  weight: 500 | 600 | 700 = 600,
  mono = false
): string {
  const px = Math.round(Math.max(11, basePx * labFontScale(viewport)));
  const family = mono
    ? 'ui-monospace, "JetBrains Mono", Consolas, monospace'
    : 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
  return `${weight} ${px}px ${family}`;
}

/**
 * 绘制高质感金属实验导轨（拉丝铝合金凹槽 + 端部缓冲止挡 + 调平支脚）
 */
export function drawLabTrack(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y: number,
  x2: number,
  thicknessPx: number,
  isPaper: boolean,
  withFeet = true
): void {
  const len = Math.max(10, x2 - x1);
  const h = Math.max(8, thicknessPx);
  const half = h * 0.5;
  ctx.save();

  // 底部阴影
  ctx.fillStyle = isPaper ? 'rgba(15,23,42,0.12)' : 'rgba(2,6,23,0.48)';
  ctx.fillRect(x1 + 2, y + half, len - 4, 4);

  // 铝合金本体金属梯度
  const bodyGrad = ctx.createLinearGradient(0, y - half, 0, y + half);
  if (isPaper) {
    bodyGrad.addColorStop(0, '#94a3b8');
    bodyGrad.addColorStop(0.22, '#e2e8f0');
    bodyGrad.addColorStop(0.48, '#cbd5e1');
    bodyGrad.addColorStop(0.78, '#64748b');
    bodyGrad.addColorStop(1, '#334155');
  } else {
    bodyGrad.addColorStop(0, '#475569');
    bodyGrad.addColorStop(0.2, '#cbd5e1');
    bodyGrad.addColorStop(0.38, '#f1f5f9');
    bodyGrad.addColorStop(0.62, '#64748b');
    bodyGrad.addColorStop(1, '#1e293b');
  }
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.roundRect(x1, y - half, len, h, 3);
  ctx.fill();

  // 导轨中缝凹槽高光
  ctx.fillStyle = isPaper ? 'rgba(15,23,42,0.22)' : 'rgba(15,23,42,0.45)';
  ctx.fillRect(x1 + 6, y - 1, len - 12, Math.max(1.5, h * 0.18));
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(x1 + 4, y - half + 1.2, len - 8, 1.4);

  // 左右端头止挡块
  ctx.fillStyle = isPaper ? '#334155' : '#0f172a';
  ctx.strokeStyle = isPaper ? '#1e293b' : '#94a3b8';
  ctx.lineWidth = 1.2;
  for (const ex of [x1, x2 - 7]) {
    ctx.fillRect(ex, y - half - 4, 7, h + 5);
    ctx.strokeRect(ex, y - half - 4, 7, h + 5);
  }

  // 两端调平支脚
  if (withFeet) {
    const footY = y + half;
    const footH = Math.max(10, h * 1.15);
    ctx.fillStyle = isPaper ? '#475569' : '#334155';
    for (const fx of [x1 + len * 0.08, x2 - len * 0.08]) {
      ctx.fillRect(fx - 3, footY, 6, footH);
      ctx.fillStyle = isPaper ? '#1e293b' : '#64748b';
      ctx.beginPath();
      ctx.roundRect(fx - 11, footY + footH - 3, 22, 5, 2);
      ctx.fill();
      ctx.fillStyle = isPaper ? '#475569' : '#334155';
    }
  }
  ctx.restore();
}

export interface LabCartOptions {
  /** 物理位移（m），用于驱动车轮辐条真实滚动 */
  readonly wheelPhaseRad: number;
  /** OLED 屏幕显示读数（如 "v = 4.0 m/s"） */
  readonly readoutText: string;
  /** 车身主色调 */
  readonly accentColor?: string;
  /** 是否处于刹停/报警态 */
  readonly brakeAlert?: boolean;
  /** 是否显示顶部光电门遮光片与配重砝码 */
  readonly showWeights?: boolean;
  /** 是否显示车尾黄铜纸带夹（返回夹口坐标方便连接纸带） */
  readonly showTapeClamp?: boolean;
  readonly isPaper: boolean;
  readonly viewport: Pick<Viewport, 'width' | 'height'>;
}

/**
 * 绘制精密铝合金实验小车（Pasco / 人教版高中物理实验室级质感）：
 * - 拉丝渐变车身 + 上斜面高光倒角 + 顶部配重槽与挡光片
 * - 双轴承轮毂 + 橡胶外胎 + 按真实位移滚转的 6 根辐条 + 中心黄铜轴钉
 * - 车身侧面高对比嵌入式 OLED 数字读数屏 + 尾部纸带夹具
 */
export function drawLabCart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  railTopY: number,
  wPx: number,
  hPx: number,
  opts: LabCartOptions
): { clampX: number; clampY: number; topCenterY: number } {
  const { isPaper, viewport, brakeAlert = false, showWeights = true, showTapeClamp = true } = opts;
  const w = Math.max(66, wPx);
  const h = Math.max(36, hPx);
  const wheelR = clamp(h * 0.28, 8, 16);
  const wheelY = railTopY - wheelR;
  const bodyBotY = wheelY - wheelR * 0.15;
  const bodyTopY = bodyBotY - h;
  const leftX = cx - w * 0.5;
  const rightX = cx + w * 0.5;

  const accent = brakeAlert ? '#ef4444' : (opts.accentColor ?? (isPaper ? '#0284c7' : '#38bdf8'));

  ctx.save();

  // 1. 导轨投影阴影
  ctx.fillStyle = isPaper ? 'rgba(15,23,42,0.18)' : 'rgba(2,6,23,0.58)';
  ctx.beginPath();
  ctx.ellipse(cx, railTopY + 1, w * 0.44, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. 顶部配重槽内的金属砝码 + 光电门挡光片
  if (showWeights) {
    const slotW = w * 0.52;
    const slotX = cx - slotW * 0.5;
    const weightH = Math.max(6, h * 0.19);
    const wGrad = ctx.createLinearGradient(slotX, bodyTopY - weightH, slotX + slotW, bodyTopY);
    wGrad.addColorStop(0, '#92400e');
    wGrad.addColorStop(0.35, '#fbbf24');
    wGrad.addColorStop(0.65, '#f59e0b');
    wGrad.addColorStop(1, '#78350f');
    ctx.fillStyle = wGrad;
    ctx.strokeStyle = isPaper ? '#78350f' : '#fde68a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(slotX, bodyTopY - weightH + 1, slotW, weightH, [3, 3, 0, 0]);
    ctx.fill();
    ctx.stroke();

    // 顶部细长光电门遮光片（带竖向高光）
    const flagH = Math.max(10, h * 0.34);
    ctx.fillStyle = isPaper ? '#334155' : '#94a3b8';
    ctx.fillRect(cx + w * 0.18, bodyTopY - flagH, 4, flagH);
    ctx.fillStyle = accent;
    ctx.fillRect(cx + w * 0.18 - 1, bodyTopY - flagH, 6, 3);
  }

  // 3. 尾部黄铜纸带夹具
  const clampX = leftX - 8;
  const clampY = bodyBotY - h * 0.42;
  if (showTapeClamp) {
    ctx.fillStyle = '#d97706';
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(clampX, clampY - 4, 10, 8, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(clampX + 4, clampY, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. 前端弹性缓冲碰头（保险杠）
  ctx.fillStyle = isPaper ? '#475569' : '#64748b';
  ctx.fillRect(rightX, bodyBotY - h * 0.56, 6, h * 0.24);
  ctx.fillStyle = brakeAlert ? '#ef4444' : '#f59e0b';
  ctx.beginPath();
  ctx.roundRect(rightX + 5, bodyBotY - h * 0.68, 5, h * 0.48, 2);
  ctx.fill();

  // 5. 铝合金主车身（三段质感梯度 + 底部黑钢底盘条）
  const bodyGrad = ctx.createLinearGradient(0, bodyTopY, 0, bodyBotY);
  if (isPaper) {
    bodyGrad.addColorStop(0, '#e0f2fe');
    bodyGrad.addColorStop(0.18, '#bae6fd');
    bodyGrad.addColorStop(0.55, '#38bdf8');
    bodyGrad.addColorStop(0.84, '#0284c7');
    bodyGrad.addColorStop(1, '#075985');
  } else {
    bodyGrad.addColorStop(0, '#38bdf8');
    bodyGrad.addColorStop(0.14, '#0ea5e9');
    bodyGrad.addColorStop(0.52, '#1e3a5f');
    bodyGrad.addColorStop(0.84, '#0f2744');
    bodyGrad.addColorStop(1, '#0b1829');
  }
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(leftX, bodyTopY, w, h, [8, 10, 4, 4]);
  ctx.fill();
  ctx.stroke();

  // 顶部倒角高光条
  ctx.fillStyle = 'rgba(255,255,255,0.42)';
  ctx.beginPath();
  ctx.roundRect(leftX + 5, bodyTopY + 2.5, w - 12, Math.max(2.5, h * 0.11), 2);
  ctx.fill();

  // 下方黑色底盘托架
  ctx.fillStyle = isPaper ? '#1e293b' : '#090f1a';
  ctx.fillRect(leftX + 3, bodyBotY - 6, w - 6, 6);

  // 刹车状态 LED 指示灯
  ctx.fillStyle = brakeAlert ? '#ef4444' : '#22c55e';
  ctx.beginPath();
  ctx.arc(rightX - 9, bodyTopY + 9, 3, 0, Math.PI * 2);
  ctx.fill();

  // 6. 车身侧面嵌入式高对比 OLED 数字显示屏
  const oledW = w * 0.72;
  const oledH = Math.max(16, h * 0.48);
  const oledX = cx - oledW * 0.5;
  const oledY = bodyTopY + (h - 6 - oledH) * 0.5 + 1;
  ctx.fillStyle = '#07101e';
  ctx.strokeStyle = isPaper ? '#0369a1' : 'rgba(125,211,252,0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(oledX, oledY, oledW, oledH, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = brakeAlert ? '#fca5a5' : '#e0f2fe';
  ctx.font = labFont(11.5, viewport, 700, true);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(opts.readoutText, cx, oledY + oledH * 0.52);

  // 7. 双轴承滚轮（含实时旋转辐条！）
  const wheelOffsets = [-w * 0.31, w * 0.31];
  for (const dx of wheelOffsets) {
    const wx = cx + dx;
    // 轮拱支架
    ctx.fillStyle = isPaper ? '#334155' : '#1e293b';
    ctx.beginPath();
    ctx.arc(wx, wheelY, wheelR + 3, Math.PI, Math.PI * 2);
    ctx.fill();

    // 橡胶外胎
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = isPaper ? '#475569' : '#64748b';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(wx, wheelY, wheelR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 铝合金轮毂内圈
    const rimGrad = ctx.createRadialGradient(wx - 2, wheelY - 2, 1, wx, wheelY, wheelR * 0.76);
    rimGrad.addColorStop(0, '#f8fafc');
    rimGrad.addColorStop(0.6, '#94a3b8');
    rimGrad.addColorStop(1, '#334155');
    ctx.fillStyle = rimGrad;
    ctx.beginPath();
    ctx.arc(wx, wheelY, wheelR * 0.72, 0, Math.PI * 2);
    ctx.fill();

    // 6 根随位移真实旋转的车轮辐条
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.5;
    for (let s = 0; s < 3; s++) {
      const ang = opts.wheelPhaseRad + (s * Math.PI) / 3;
      const rx = Math.cos(ang) * wheelR * 0.65;
      const ry = Math.sin(ang) * wheelR * 0.65;
      ctx.beginPath();
      ctx.moveTo(wx - rx, wheelY - ry);
      ctx.lineTo(wx + rx, wheelY + ry);
      ctx.stroke();
    }

    // 中心黄铜轴承螺母
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(wx, wheelY, Math.max(2.4, wheelR * 0.24), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  return { clampX, clampY, topCenterY: bodyTopY - (showWeights ? Math.max(10, h * 0.34) : 0) };
}

/**
 * 绘制电火花/电磁打点计时器机身（含金属外壳、碳粉复写纸圆盘、接线柱与脉动振针）
 */
export function drawTickerTimer(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  wPx: number,
  hPx: number,
  tSec: number,
  isActive: boolean,
  isPaper: boolean,
  viewport: Pick<Viewport, 'width' | 'height'>
): void {
  const w = Math.max(46, wPx);
  const h = Math.max(40, hPx);
  const lx = cx - w * 0.5;
  const ty = cy - h * 0.5;
  ctx.save();

  // 铸铁底座与机身外壳
  const g = ctx.createLinearGradient(lx, ty, lx, ty + h);
  g.addColorStop(0, isPaper ? '#64748b' : '#475569');
  g.addColorStop(0.4, isPaper ? '#334155' : '#334155');
  g.addColorStop(1, '#0f172a');
  ctx.fillStyle = g;
  ctx.strokeStyle = isPaper ? '#1e293b' : '#94a3b8';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(lx, ty, w, h, 5);
  ctx.fill();
  ctx.stroke();

  // 红黑 50Hz 交流接线柱
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(lx + 9, ty + 8, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#020617';
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(lx + 19, ty + 8, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 复写纸圆盘（靛紫色半透）
  const discR = Math.min(w, h) * 0.26;
  const discX = cx + w * 0.08;
  const discY = cy + 2;
  ctx.fillStyle = '#312e81';
  ctx.strokeStyle = '#818cf8';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(discX, discY, discR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 限位孔夹槽
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(lx - 2, cy - 5, 5, 10);
  ctx.fillRect(lx + w - 3, cy - 5, 5, 10);

  // 高频振针与工作电火花微闪
  const pulse = isActive ? Math.sin(tSec * 45) : 0;
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(lx + 8, ty + 15);
  ctx.lineTo(discX, discY + pulse * 2.5);
  ctx.stroke();

  if (isActive && pulse > 0.45) {
    ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.beginPath();
    ctx.arc(discX, discY, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 铭牌标签
  ctx.fillStyle = '#e2e8f0';
  ctx.font = labFont(9.5, viewport, 700, false);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('打点计时器', cx, ty + h + 4);
  ctx.restore();
}

/**
 * 绘制 3D 金属螺旋弹簧（明暗交替钢丝线圈 + 上下挂钩）
 */
export function drawHelicalSpring(
  ctx: CanvasRenderingContext2D,
  x: number,
  yTop: number,
  yBot: number,
  coils: number,
  radiusPx: number,
  isPaper: boolean,
  accentTint = '#38bdf8'
): void {
  const span = yBot - yTop;
  if (span < 12) return;
  const hookLen = Math.min(12, span * 0.14);
  const coilTop = yTop + hookLen;
  const coilBot = yBot - hookLen;
  const step = (coilBot - coilTop) / coils;
  const r = Math.max(5, radiusPx);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 上下挂钩直段与圆环
  ctx.strokeStyle = isPaper ? '#334155' : '#94a3b8';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x, yTop);
  ctx.lineTo(x, coilTop);
  ctx.moveTo(x, coilBot);
  ctx.lineTo(x, yBot);
  ctx.stroke();

  // 后半圈（暗色阴影丝）
  ctx.strokeStyle = isPaper ? '#475569' : '#334155';
  ctx.lineWidth = 2.6;
  for (let i = 0; i < coils; i++) {
    const y0 = coilTop + i * step;
    const yMid = y0 + step * 0.5;
    ctx.beginPath();
    ctx.moveTo(x - r, yMid);
    ctx.lineTo(x + r, y0 + step);
    ctx.stroke();
  }

  // 前半圈（金属高光主丝）
  for (let i = 0; i < coils; i++) {
    const y0 = coilTop + i * step;
    const yMid = y0 + step * 0.5;
    const grad = ctx.createLinearGradient(x - r, y0, x + r, yMid);
    grad.addColorStop(0, isPaper ? '#1e293b' : '#64748b');
    grad.addColorStop(0.45, isPaper ? '#e2e8f0' : '#f8fafc');
    grad.addColorStop(0.8, accentTint);
    grad.addColorStop(1, isPaper ? '#334155' : '#475569');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(x + r, y0);
    ctx.lineTo(x - r, yMid);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 绘制带木纹、倒角高光、右侧黄铜拉环与顶部砝码块的真实物理木块
 */
export function drawLabWoodBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  massKg: number,
  isPaper: boolean,
  viewport: Pick<Viewport, 'width' | 'height'>,
  stateLabel?: string
): { hookX: number; hookY: number } {
  ctx.save();
  // 投影阴影
  ctx.fillStyle = isPaper ? 'rgba(15,23,42,0.16)' : 'rgba(2,6,23,0.5)';
  ctx.fillRect(x + 3, y + h - 2, w - 2, 5);

  // 实木渐变本体
  const woodGrad = ctx.createLinearGradient(x, y, x, y + h);
  if (isPaper) {
    woodGrad.addColorStop(0, '#fde68a');
    woodGrad.addColorStop(0.45, '#d97706');
    woodGrad.addColorStop(1, '#92400e');
  } else {
    woodGrad.addColorStop(0, '#d97706');
    woodGrad.addColorStop(0.4, '#b45309');
    woodGrad.addColorStop(1, '#78350f');
  }
  ctx.fillStyle = woodGrad;
  ctx.strokeStyle = isPaper ? '#78350f' : '#fbbf24';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 5);
  ctx.fill();
  ctx.stroke();

  // 细腻水平木纹
  ctx.strokeStyle = isPaper ? 'rgba(120,53,15,0.22)' : 'rgba(254,243,199,0.16)';
  ctx.lineWidth = 1.2;
  for (let i = 1; i <= 3; i++) {
    const gy = y + (h * i) / 4;
    ctx.beginPath();
    ctx.moveTo(x + 5, gy);
    ctx.lineTo(x + w - 5, gy + (i % 2 === 0 ? 1.5 : -1.5));
    ctx.stroke();
  }

  // 顶部根据质量叠放金属砝码片
  const extraWeights = Math.max(0, Math.min(4, Math.floor((massKg - 1.5) / 2)));
  for (let k = 0; k < extraWeights; k++) {
    const ww = w * 0.58;
    const wh = 7;
    const wx = x + (w - ww) * 0.5;
    const wy = y - (k + 1) * (wh + 1);
    const mg = ctx.createLinearGradient(wx, wy, wx + ww, wy);
    mg.addColorStop(0, '#475569');
    mg.addColorStop(0.5, '#e2e8f0');
    mg.addColorStop(1, '#334155');
    ctx.fillStyle = mg;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(wx, wy, ww, wh, 2);
    ctx.fill();
    ctx.stroke();
  }

  // 右侧黄铜拉环
  const hookX = x + w + 7;
  const hookY = y + h * 0.5;
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(hookX - 3, hookY, 5, -Math.PI * 0.65, Math.PI * 0.65);
  ctx.stroke();

  // 清晰铭牌
  ctx.fillStyle = '#fefce8';
  ctx.font = labFont(12, viewport, 700, true);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`m = ${massKg.toFixed(1)} kg`, x + w * 0.5, y + h * (stateLabel ? 0.38 : 0.52));
  if (stateLabel) {
    ctx.fillStyle = '#fde68a';
    ctx.font = labFont(10.5, viewport, 600, false);
    ctx.fillText(stateLabel, x + w * 0.5, y + h * 0.72);
  }
  ctx.restore();
  return { hookX, hookY };
}

/**
 * 绘制透明刻度管式弹簧测力计（水平向右拉动木块）
 */
export function drawHorizontalDynamometer(
  ctx: CanvasRenderingContext2D,
  hookLeftX: number,
  cy: number,
  bodyLenPx: number,
  forceN: number,
  maxForceN: number,
  isPaper: boolean,
  viewport: Pick<Viewport, 'width' | 'height'>
): { ringRightX: number } {
  const len = Math.max(76, bodyLenPx);
  const h = 24;
  const ratio = clamp(forceN / Math.max(1, maxForceN), 0, 1);
  const pullExt = 8 + ratio * 22;
  const tubeX = hookLeftX + pullExt;

  ctx.save();
  // 拉杆（连接木块拉环到测力计内部指针）
  ctx.strokeStyle = isPaper ? '#334155' : '#cbd5e1';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(hookLeftX, cy);
  ctx.lineTo(tubeX + 12 + ratio * (len - 28), cy);
  ctx.stroke();

  // 透明有机玻璃圆筒机身
  const tGrad = ctx.createLinearGradient(0, cy - h * 0.5, 0, cy + h * 0.5);
  if (isPaper) {
    tGrad.addColorStop(0, 'rgba(255,255,255,0.92)');
    tGrad.addColorStop(0.5, 'rgba(226,232,240,0.88)');
    tGrad.addColorStop(1, 'rgba(148,163,184,0.85)');
  } else {
    tGrad.addColorStop(0, 'rgba(148,163,184,0.34)');
    tGrad.addColorStop(0.45, 'rgba(30,41,59,0.85)');
    tGrad.addColorStop(1, 'rgba(15,23,42,0.92)');
  }
  ctx.fillStyle = tGrad;
  ctx.strokeStyle = isPaper ? '#475569' : '#94a3b8';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(tubeX, cy - h * 0.5, len, h, 6);
  ctx.fill();
  ctx.stroke();

  // 刻度线与红色示数指针
  const scaleL = tubeX + 10;
  const scaleR = tubeX + len - 12;
  ctx.strokeStyle = isPaper ? '#334155' : '#cbd5e1';
  ctx.lineWidth = 1.1;
  for (let i = 0; i <= 8; i++) {
    const tx = scaleL + ((scaleR - scaleL) * i) / 8;
    const th = i % 2 === 0 ? 7 : 4;
    ctx.beginPath();
    ctx.moveTo(tx, cy - h * 0.5 + 1);
    ctx.lineTo(tx, cy - h * 0.5 + 1 + th);
    ctx.stroke();
  }

  const pointerX = scaleL + ratio * (scaleR - scaleL);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(pointerX - 2, cy - h * 0.42, 4, h * 0.84);

  // 右侧金属拉环
  const ringX = tubeX + len + 8;
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(ringX, cy, 7, 0, Math.PI * 2);
  ctx.stroke();

  // 上方清晰示数胶囊
  ctx.fillStyle = isPaper ? '#0f172a' : '#fef08a';
  ctx.font = labFont(11.5, viewport, 700, true);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`测力计 ${forceN.toFixed(1)} N`, tubeX + len * 0.5, cy - h * 0.5 - 5);
  ctx.restore();
  return { ringRightX: ringX + 7 };
}

/**
 * 绘制精密玻璃仪器坐标图外框与标题栏
 */
export function drawInstrumentPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  isPaper: boolean,
  viewport: Pick<Viewport, 'width' | 'height' | 'overlayOcclusions'>
): { innerL: number; innerT: number; innerR: number; innerB: number } {
  const headerH = Math.round(26 * labFontScale(viewport));
  ctx.save();

  ctx.fillStyle = isPaper ? 'rgba(248,250,252,0.95)' : 'rgba(15,23,42,0.84)';
  ctx.strokeStyle = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.38)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();

  // 顶部仪表面板标题栏
  ctx.fillStyle = isPaper ? 'rgba(226,232,240,0.85)' : 'rgba(30,41,59,0.88)';
  ctx.beginPath();
  ctx.roundRect(x + 1, y + 1, w - 2, headerH, [9, 9, 0, 0]);
  ctx.fill();

  ctx.fillStyle = isPaper ? '#0f172a' : '#f1f5f9';
  ctx.font = labFont(12, viewport, 700, false);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const occlusions = viewport.overlayOcclusions ?? [];
  const baseFontPx = Math.max(11, Math.round(12 * labFontScale(viewport)));
  let titleW = ctx.measureText(title).width;
  const panelRightLimit = x + w - 10;

  let drawX = x + 12;
  let drawY = y + headerH * 0.5 + 1;
  let extraTopPush = 0;

  const hitsAt = (tx: number, ty: number, tw: number, th: number) =>
    occlusions.filter(
      (o) => !(tx + tw <= o.left || tx >= o.right || ty + th * 0.5 <= o.top || ty - th * 0.5 >= o.bottom)
    );

  const initialHits = hitsAt(drawX, drawY, titleW, headerH * 0.72);
  if (initialHits.length > 0) {
    const maxBlockedRight = Math.max(...initialHits.map((o) => o.right));
    const shiftedX = Math.max(drawX, maxBlockedRight + 10);
    const availW = panelRightLimit - shiftedX;
    if (availW >= titleW && hitsAt(shiftedX, drawY, titleW, headerH * 0.72).length === 0) {
      drawX = shiftedX;
    } else if (availW >= 120) {
      const parts = title.split(/\s*[·|]\s*/).filter(Boolean);
      const line1 = parts.length >= 2 ? parts.slice(0, Math.ceil(parts.length / 2)).join(' · ') : title;
      const line2 = parts.length >= 2 ? parts.slice(Math.ceil(parts.length / 2)).join(' | ') : '';
      if (line2 && ctx.measureText(line1).width <= availW && ctx.measureText(line2).width <= availW) {
        const lineH = Math.round(13 * labFontScale(viewport));
        ctx.font = labFont(10.5, viewport, 700, false);
        ctx.fillText(line1, shiftedX, y + lineH * 0.55);
        ctx.fillText(line2, shiftedX, y + lineH * 1.55);
        ctx.restore();
        return {
          innerL: x + Math.round(36 * labFontScale(viewport)),
          innerT: y + Math.max(headerH, lineH * 2 + 6) + 12,
          innerR: x + w - 16,
          innerB: y + h - Math.round(24 * labFontScale(viewport)),
        };
      }
      const maxBlockedBottom = Math.max(...initialHits.map((o) => o.bottom));
      drawX = x + 12;
      drawY = maxBlockedBottom + Math.round(10 * labFontScale(viewport));
      extraTopPush = Math.max(0, drawY + Math.round(10 * labFontScale(viewport)) - (y + headerH));
    } else {
      const maxBlockedBottom = Math.max(...initialHits.map((o) => o.bottom));
      drawX = x + 12;
      drawY = maxBlockedBottom + Math.round(10 * labFontScale(viewport));
      extraTopPush = Math.max(0, drawY + Math.round(10 * labFontScale(viewport)) - (y + headerH));
    }
  }

  // Fit panel title inside its own right border using actual measured text width (no overflow).
  const availPanelW = Math.max(40, panelRightLimit - drawX);
  titleW = ctx.measureText(title).width;
  if (titleW > availPanelW) {
    const compactPx = Math.max(11, Math.floor((baseFontPx * availPanelW) / Math.max(1, titleW)));
    ctx.font = `700 ${compactPx}px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif`;
    titleW = ctx.measureText(title).width;
    if (titleW > availPanelW) {
      // Split at natural punctuation/space into two clean lines inside the header box
      const mid = Math.floor(title.length * 0.5);
      const breakChars = ['（', '·', ' ', '，', '：', '→'];
      let splitIdx = -1;
      for (let off = 0; off < title.length; off++) {
        for (const cand of [mid - off, mid + off]) {
          if (cand > 2 && cand < title.length - 2 && breakChars.includes(title[cand]!)) {
            splitIdx = cand;
            break;
          }
        }
        if (splitIdx !== -1) break;
      }
      if (splitIdx === -1) splitIdx = mid;
      const l1 = title.slice(0, splitIdx).trim();
      const l2 = title.slice(splitIdx).trim();
      const lineH = Math.round(13 * labFontScale(viewport));
      const newHeaderH = Math.max(headerH, lineH * 2 + 6);
      // Redraw top header strip neatly for 2-line title
      ctx.fillStyle = isPaper ? 'rgba(226,232,240,0.92)' : 'rgba(30,41,59,0.94)';
      ctx.beginPath();
      ctx.roundRect(x + 1, y + 1, w - 2, newHeaderH, [9, 9, 0, 0]);
      ctx.fill();
      ctx.fillStyle = isPaper ? '#0f172a' : '#f1f5f9';
      ctx.fillText(l1, drawX, y + lineH * 0.62, availPanelW);
      ctx.fillText(l2, drawX, y + lineH * 1.58, availPanelW);
      ctx.restore();
      return {
        innerL: x + Math.round(36 * labFontScale(viewport)),
        innerT: y + newHeaderH + extraTopPush + 12,
        innerR: x + w - 16,
        innerB: y + h - Math.round(24 * labFontScale(viewport)),
      };
    }
  }

  ctx.fillText(title, drawX, drawY, availPanelW);
  ctx.restore();

  return {
    innerL: x + Math.round(36 * labFontScale(viewport)),
    innerT: y + headerH + extraTopPush + 14,
    innerR: x + w - 16,
    innerB: y + h - Math.round(24 * labFontScale(viewport)),
  };
}

/**
 * 绘制带清晰胶囊标签的发光矢量箭头
 */
export function drawCrispVector(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  label: string | undefined,
  isPaper: boolean,
  viewport: Pick<Viewport, 'width' | 'height'>,
  labelOffsetY = -14
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 5) return;
  const ux = dx / len;
  const uy = dy / len;
  const head = clamp(len * 0.28, 7, 13);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - ux * head * 0.72, y2 - uy * head * 0.72);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - ux * head - uy * head * 0.45, y2 - uy * head + ux * head * 0.45);
  ctx.lineTo(x2 - ux * head + uy * head * 0.45, y2 - uy * head - ux * head * 0.45);
  ctx.closePath();
  ctx.fill();

  if (label) {
    const mx = (x1 + x2) * 0.5;
    const my = (y1 + y2) * 0.5 + labelOffsetY;
    ctx.font = labFont(11.5, viewport, 700, true);
    const tw = ctx.measureText(label).width;
    const padX = 6;
    const bh = Math.round(18 * labFontScale(viewport));
    ctx.fillStyle = isPaper ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.86)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(mx - tw * 0.5 - padX, my - bh * 0.5, tw + padX * 2, bh, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, mx, my + 0.5);
  }
  ctx.restore();
}

/**
 * 绘制水平 3D 金属高光螺旋弹簧（明暗交替钢丝线圈 + 左右端直段）
 */
export function drawHorizontalHelicalSpring(
  ctx: CanvasRenderingContext2D,
  xLeft: number,
  xRight: number,
  cy: number,
  coils: number,
  radiusPx: number,
  isPaper: boolean,
  accentTint = '#38bdf8'
): void {
  const span = xRight - xLeft;
  if (span < 16) return;
  const endLen = Math.min(14, span * 0.12);
  const coilL = xLeft + endLen;
  const coilR = xRight - endLen;
  const step = (coilR - coilL) / coils;
  const r = Math.max(6, radiusPx);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 左右端挂钩连接直段
  ctx.strokeStyle = isPaper ? '#334155' : '#94a3b8';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(xLeft, cy);
  ctx.lineTo(coilL, cy);
  ctx.moveTo(coilR, cy);
  ctx.lineTo(xRight, cy);
  ctx.stroke();

  // 后半圈（暗部阴影丝）
  ctx.strokeStyle = isPaper ? '#475569' : '#334155';
  ctx.lineWidth = 2.6;
  for (let i = 0; i < coils; i++) {
    const x0 = coilL + i * step;
    const xMid = x0 + step * 0.5;
    ctx.beginPath();
    ctx.moveTo(xMid, cy + r);
    ctx.lineTo(x0 + step, cy - r);
    ctx.stroke();
  }

  // 前半圈（金属高光主丝）
  for (let i = 0; i < coils; i++) {
    const x0 = coilL + i * step;
    const xMid = x0 + step * 0.5;
    const grad = ctx.createLinearGradient(x0, cy - r, xMid, cy + r);
    grad.addColorStop(0, isPaper ? '#1e293b' : '#64748b');
    grad.addColorStop(0.42, isPaper ? '#e2e8f0' : '#f8fafc');
    grad.addColorStop(0.76, accentTint);
    grad.addColorStop(1, isPaper ? '#334155' : '#475569');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(x0, cy - r);
    ctx.lineTo(xMid, cy + r);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 绘制精密镜面高光钢球（带次级环境反射和锐利高光点）
 */
export function drawChromeBall(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  tintHex: string,
  isPaper: boolean,
  label?: string,
  viewport?: Pick<Viewport, 'width' | 'height'>
): void {
  const r = Math.max(7, radius);
  ctx.save();
  const grad = ctx.createRadialGradient(cx - r * 0.34, cy - r * 0.36, r * 0.08, cx, cy, r);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.28, tintHex);
  grad.addColorStop(0.76, isPaper ? '#1e3a5f' : '#0f2744');
  grad.addColorStop(1, '#020617');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = isPaper ? 'rgba(15,23,42,0.45)' : 'rgba(226,232,240,0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // 顶部锐利镜面高光点
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.32, cy - r * 0.34, r * 0.22, r * 0.13, -0.5, 0, Math.PI * 2);
  ctx.fill();

  if (label && viewport) {
    ctx.fillStyle = '#ffffff';
    ctx.font = labFont(10, viewport, 700, true);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, cy + 1);
  }
  ctx.restore();
}

/**
 * 绘制真实羽轴与羽丝纹理的实验羽毛（牛顿管专用，告别单薄椭圆）
 */
export function drawDetailedFeather(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  lenPx: number,
  tiltRad: number,
  isPaper: boolean
): void {
  const half = Math.max(12, lenPx * 0.5);
  const w = half * 0.42;
  const cos = Math.cos(tiltRad);
  const sin = Math.sin(tiltRad);
  const pt = (lx: number, ly: number): [number, number] => [cx + lx * cos - ly * sin, cy + lx * sin + ly * cos];

  ctx.save();

  // 羽毛软质叶片半透渐变
  const [g1x, g1y] = pt(-half, 0);
  const [g2x, g2y] = pt(half, 0);
  const leafGrad = ctx.createLinearGradient(g1x, g1y, g2x, g2y);
  if (isPaper) {
    leafGrad.addColorStop(0, 'rgba(244,114,182,0.22)');
    leafGrad.addColorStop(0.55, 'rgba(236,72,153,0.48)');
    leafGrad.addColorStop(1, 'rgba(190,24,93,0.32)');
  } else {
    leafGrad.addColorStop(0, 'rgba(251,207,232,0.28)');
    leafGrad.addColorStop(0.55, 'rgba(244,114,182,0.58)');
    leafGrad.addColorStop(1, 'rgba(249,168,212,0.35)');
  }
  ctx.fillStyle = leafGrad;
  ctx.strokeStyle = isPaper ? '#be185d' : '#f9a8d4';
  ctx.lineWidth = 1.4;
  const [pStartX, pStartY] = pt(-half * 0.65, 0);
  const [pTopX, pTopY] = pt(0, -w * 1.2);
  const [pTipX, pTipY] = pt(half, 0);
  const [pBotX, pBotY] = pt(0, w * 1.1);
  ctx.beginPath();
  ctx.moveTo(pStartX, pStartY);
  ctx.quadraticCurveTo(pTopX, pTopY, pTipX, pTipY);
  ctx.quadraticCurveTo(pBotX, pBotY, pStartX, pStartY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 羽轴主干
  const [stem0X, stem0Y] = pt(-half, 2);
  const [stemMidX, stemMidY] = pt(0, -1);
  const [stem1X, stem1Y] = pt(half * 0.96, 0);
  ctx.strokeStyle = isPaper ? '#9d174d' : '#fdf2f8';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(stem0X, stem0Y);
  ctx.quadraticCurveTo(stemMidX, stemMidY, stem1X, stem1Y);
  ctx.stroke();

  // 细密斜向羽丝纹路
  ctx.strokeStyle = isPaper ? 'rgba(157,23,77,0.45)' : 'rgba(253,242,248,0.5)';
  ctx.lineWidth = 0.9;
  for (let i = -3; i <= 4; i++) {
    const bx = (half * i) / 5.5;
    const span = w * (1 - Math.abs(i) / 6.5) * 0.85;
    const [b0x, b0y] = pt(bx, 0);
    const [b1x, b1y] = pt(bx + 4, -span);
    const [b2x, b2y] = pt(bx + 4, span);
    ctx.beginPath();
    ctx.moveTo(b0x, b0y);
    ctx.lineTo(b1x, b1y);
    ctx.moveTo(b0x, b0y);
    ctx.lineTo(b2x, b2y);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 绘制高质感玻璃牛顿管（弧面镜面高光 + 上下橡胶密封塞 + 底部黄铜抽气阀 + 真空度标识）
 */
export function drawGlassVacuumTube(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  vacuumMode: boolean,
  isPaper: boolean
): void {
  ctx.save();
  // 管内气体介质色调
  const glassGrad = ctx.createLinearGradient(x, 0, x + w, 0);
  if (vacuumMode) {
    glassGrad.addColorStop(0, isPaper ? 'rgba(186,230,253,0.45)' : 'rgba(56,189,248,0.16)');
    glassGrad.addColorStop(0.18, isPaper ? 'rgba(255,255,255,0.68)' : 'rgba(224,242,254,0.14)');
    glassGrad.addColorStop(0.55, isPaper ? 'rgba(224,242,254,0.22)' : 'rgba(14,165,233,0.04)');
    glassGrad.addColorStop(0.88, isPaper ? 'rgba(255,255,255,0.45)' : 'rgba(186,230,253,0.12)');
    glassGrad.addColorStop(1, isPaper ? 'rgba(125,211,252,0.45)' : 'rgba(56,189,248,0.2)');
  } else {
    glassGrad.addColorStop(0, isPaper ? 'rgba(253,230,138,0.52)' : 'rgba(251,191,36,0.22)');
    glassGrad.addColorStop(0.2, isPaper ? 'rgba(255,251,235,0.72)' : 'rgba(254,243,199,0.16)');
    glassGrad.addColorStop(0.55, isPaper ? 'rgba(254,243,199,0.34)' : 'rgba(245,158,11,0.08)');
    glassGrad.addColorStop(1, isPaper ? 'rgba(251,191,36,0.42)' : 'rgba(245,158,11,0.22)');
  }
  ctx.fillStyle = glassGrad;
  ctx.strokeStyle = vacuumMode
    ? (isPaper ? '#0284c7' : 'rgba(125,211,252,0.68)')
    : (isPaper ? '#d97706' : 'rgba(251,191,36,0.62)');
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();

  // 左侧竖向镜面玻璃反光高光带
  ctx.fillStyle = isPaper ? 'rgba(255,255,255,0.62)' : 'rgba(255,255,255,0.18)';
  ctx.fillRect(x + 7, y + 14, Math.max(4, w * 0.065), h - 28);
  ctx.fillStyle = isPaper ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.1)';
  ctx.fillRect(x + w - 10, y + 18, 3, h - 36);

  // 上下工业橡胶密封塞（带斜切倒角）
  const capH = 12;
  const capGrad = ctx.createLinearGradient(x, 0, x + w, 0);
  capGrad.addColorStop(0, '#1e293b');
  capGrad.addColorStop(0.45, '#475569');
  capGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = capGrad;
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x - 3, y - 5, w + 6, capH, 4);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(x - 3, y + h - capH + 5, w + 6, capH, 4);
  ctx.fill();
  ctx.stroke();

  // 右下角黄铜抽气阀门
  const vx = x + w + 3;
  const vy = y + h - 10;
  ctx.fillStyle = '#d97706';
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 1.1;
  ctx.fillRect(vx, vy - 4, 14, 8);
  ctx.strokeRect(vx, vy - 4, 14, 8);
  ctx.fillStyle = vacuumMode ? '#22c55e' : '#ef4444';
  ctx.beginPath();
  ctx.roundRect(vx + 4, vy - 10, 6, 6, 2);
  ctx.fill();
  ctx.restore();
}
