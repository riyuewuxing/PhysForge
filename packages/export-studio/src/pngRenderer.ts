import type { DiagramIR } from '@physforge/sim-sdk';
import { renderDiagramToSvg } from './svgRenderer.js';

// Set print density without re-encoding or changing IDAT pixel data.
async function withPrintDensity(blob: Blob, dpi: number): Promise<Blob> {
  if (!Number.isFinite(dpi) || dpi <= 0 || dpi / 0.0254 > 0xffffffff) throw new Error('Invalid PNG print density');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(bytes.buffer);
  if (bytes.length < 33 || view.getUint32(0) !== 0x89504e47 || view.getUint32(4) !== 0x0d0a1a0a) throw new Error('Invalid PNG signature');
  const chunk = new Uint8Array(21);
  const cv = new DataView(chunk.buffer);
  cv.setUint32(0, 9); chunk.set([112,72,89,115], 4);
  const ppm = Math.round(dpi / 0.0254);
  cv.setUint32(8, ppm); cv.setUint32(12, ppm); chunk[16] = 1;
  let crc = 0xffffffff;
  for (let i = 4; i < 17; i++) {
    crc ^= chunk[i]!;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  cv.setUint32(17, (crc ^ 0xffffffff) >>> 0);
  const parts: BlobPart[] = [bytes.slice(0, 8)];
  let header = false, ended = false;
  for (let i = 8; i + 12 <= bytes.length;) {
    const len = view.getUint32(i), next = i + 12 + len, type = view.getUint32(i + 4);
    if (next > bytes.length) throw new Error('Truncated PNG chunk');
    if (type !== 0x70485973) parts.push(bytes.slice(i, next));
    if (type === 0x49484452) { if (header || len !== 13) throw new Error('Invalid PNG header'); header = true; parts.push(chunk); }
    if (type === 0x49454e44) { ended = true; if (next !== bytes.length) throw new Error('Trailing PNG bytes'); }
    i = next;
  }
  if (!header || !ended) throw new Error('Incomplete PNG');
  return new Blob(parts, { type: 'image/png' });
}

/**
 * 将黑白矢量 SVG 光栅化为指定倍率的离线高清 PNG Blob（2x / 4x / 6x ≈ 600 DPI）
 */
export async function renderDiagramToPngBlob(
  ir: DiagramIR,
  scaleFactor: 2 | 4 | 6 = 4,
  printDpi?: number
): Promise<Blob> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    throw new Error('renderDiagramToPngBlob requires a browser DOM environment.');
  }

  const svgString = renderDiagramToSvg(ir, { monochrome: true });
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to load SVG into Image for PNG rasterization.'));
      el.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(ir.width * scaleFactor);
    canvas.height = Math.round(ir.height * scaleFactor);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to acquire 2D canvas context.');
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const raster = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('canvas.toBlob returned null.'));
      }, 'image/png');
    });
    return printDpi === undefined ? raster : await withPrintDensity(raster, printDpi);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function copyDiagramPngToClipboard(
  ir: DiagramIR,
  scaleFactor: 2 | 4 | 6 = 4
): Promise<boolean> {
  const pngBlob = await renderDiagramToPngBlob(ir, scaleFactor);
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof ClipboardItem !== 'undefined') {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
    return true;
  }
  return false;
}
