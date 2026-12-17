import type { ParamRecord, PluginDefaultViewSpec } from '@physforge/sim-sdk';

export interface WorldBox {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

export interface ViewportSize {
  readonly width: number;
  readonly height: number;
}

/**
 * 跨 1024×571 ~ 3840×2160 全分辨率严格一致的避障安全矩形（画布局部比例）：
 * - 右侧参数面板左边界实测恒为 0.778·cw，安全右界取 0.758·cw
 * - 右下示波器上边界实测为 0.717~0.728·ch，安全底界取 0.695·ch
 * 确保默认开屏主体、底轨标注与画布直操手柄 100% 处于无遮挡可见区内。
 */
export function fitSafeWorldView(
  box: WorldBox,
  size: ViewportSize
): { scale: number; offsetRatioX: number; offsetRatioY: number } {
  const cw = Math.max(1, size.width);
  const ch = Math.max(1, size.height);
  const isCompact = cw < 640;

  const safeL = (isCompact ? 0.04 : 0.025) * cw;
  const safeR = (isCompact ? 0.96 : 0.758) * cw;
  const safeT = (isCompact ? 0.06 : 0.035) * ch;
  const safeB = (isCompact ? 0.80 : 0.695) * ch;

  const wSpan = Math.max(0.5, box.maxX - box.minX);
  const hSpan = Math.max(0.5, box.maxY - box.minY);
  const wCx = (box.minX + box.maxX) * 0.5;
  const wCy = (box.minY + box.maxY) * 0.5;

  const basePpm = Math.max(1e-6, Math.min(cw, ch) * 0.24);
  const ppm = Math.min((safeR - safeL) / wSpan, (safeB - safeT) / hSpan);
  const scale = Math.max(0.25, Math.min(4.0, ppm / basePpm));
  const actualPpm = basePpm * scale;

  const offsetX = (safeL + safeR) * 0.5 - 0.45 * cw - wCx * actualPpm;
  const offsetY = (safeT + safeB) * 0.5 - 0.5 * ch + wCy * actualPpm;

  return {
    scale,
    offsetRatioX: offsetX / cw,
    offsetRatioY: offsetY / ch,
  };
}

/**
 * 为同步新课 / 高考专题模型生成统一的避障自适应 defaultView 配置。
 */
export function createSafeDefaultView<TParams extends ParamRecord>(
  box: WorldBox | ((params: TParams) => WorldBox),
  minScale = 0.25
): PluginDefaultViewSpec<TParams> {
  const resolveBox = (params: TParams): WorldBox => (typeof box === 'function' ? box(params) : box);
  return {
    minScale,
    scale: (params, size) => fitSafeWorldView(resolveBox(params), size).scale,
    offsetRatioX: (params, size) => fitSafeWorldView(resolveBox(params), size).offsetRatioX,
    offsetRatioY: (params, size) => fitSafeWorldView(resolveBox(params), size).offsetRatioY,
  };
}
