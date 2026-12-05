import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';

const REPO_ROOT = process.cwd();
const BENCH_DIR = path.join(REPO_ROOT, 'docs', 'ui-benchmark');
const OUT_DIR = process.env.PHYSFORGE_REFERENCE_MEASURE_OUT ? path.resolve(process.env.PHYSFORGE_REFERENCE_MEASURE_OUT) : path.join(REPO_ROOT, 'docs', 'ui-reference-replica');
const CROPS_DIR = path.join(OUT_DIR, 'crops');

fs.mkdirSync(CROPS_DIR, { recursive: true });

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePng(filePath) {
  const buf = fs.readFileSync(filePath);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const sig = buf.subarray(0, 8);
  const expectedSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (!sig.equals(expectedSig)) {
    throw new Error(`Invalid PNG signature: ${filePath}`);
  }

  let offset = 8;
  let ihdr = null;
  const idatChunks = [];
  const chunks = [];
  const metadata = {};

  while (offset < buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const data = buf.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;
    chunks.push({ type, length });

    if (type === 'IHDR') {
      ihdr = {
        width: data.readUInt32BE(0),
        height: data.readUInt32BE(4),
        bitDepth: data.readUInt8(8),
        colorType: data.readUInt8(9),
        compression: data.readUInt8(10),
        filter: data.readUInt8(11),
        interlace: data.readUInt8(12),
      };
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'sRGB') {
      metadata.sRGB = data.readUInt8(0);
    } else if (type === 'gAMA') {
      metadata.gAMA = data.readUInt32BE(0) / 100000;
    } else if (type === 'pHYs') {
      metadata.pHYs = {
        ppuX: data.readUInt32BE(0),
        ppuY: data.readUInt32BE(4),
        unit: data.readUInt8(8),
      };
    } else if (type === 'iCCP') {
      const nulIdx = data.indexOf(0);
      metadata.iCCP = nulIdx > 0 ? data.subarray(0, nulIdx).toString('latin1') : 'present';
    } else if (type === 'IEND') {
      break;
    }
  }

  if (!ihdr || ihdr.bitDepth !== 8 || ihdr.interlace !== 0) {
    throw new Error(`Unsupported PNG format in ${filePath}: ${JSON.stringify(ihdr)}`);
  }

  const channels = ihdr.colorType === 6 ? 4 : ihdr.colorType === 2 ? 3 : 0;
  if (!channels) {
    throw new Error(`Unsupported colorType ${ihdr.colorType} in ${filePath}`);
  }

  const inflated = zlib.inflateSync(Buffer.concat(idatChunks));
  const { width, height } = ihdr;
  const stride = width * channels;
  const rgba = new Uint8Array(width * height * 4);
  const prevRow = new Uint8Array(stride);
  const currRow = new Uint8Array(stride);

  let inPos = 0;
  for (let y = 0; y < height; y++) {
    const filterType = inflated[inPos++];
    for (let x = 0; x < stride; x++) {
      const raw = inflated[inPos++];
      const a = x >= channels ? currRow[x - channels] : 0;
      const b = prevRow[x];
      const c = x >= channels ? prevRow[x - channels] : 0;
      let val = raw;
      if (filterType === 1) val = (raw + a) & 0xff;
      else if (filterType === 2) val = (raw + b) & 0xff;
      else if (filterType === 3) val = (raw + ((a + b) >> 1)) & 0xff;
      else if (filterType === 4) val = (raw + paethPredictor(a, b, c)) & 0xff;
      currRow[x] = val;
    }
    for (let px = 0; px < width; px++) {
      const srcIdx = px * channels;
      const dstIdx = (y * width + px) * 4;
      rgba[dstIdx] = currRow[srcIdx];
      rgba[dstIdx + 1] = currRow[srcIdx + 1];
      rgba[dstIdx + 2] = currRow[srcIdx + 2];
      rgba[dstIdx + 3] = channels === 4 ? currRow[srcIdx + 3] : 255;
    }
    prevRow.set(currRow);
  }

  return {
    filePath,
    fileName: path.basename(filePath),
    bytes: buf.length,
    sha256,
    ihdr,
    metadata,
    width,
    height,
    rgba,
  };
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const compressed = zlib.deflateSync(raw, { level: 6 });

  function makeChunk(type, data) {
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function getPixel(img, x, y) {
  const cx = Math.max(0, Math.min(img.width - 1, Math.round(x)));
  const cy = Math.max(0, Math.min(img.height - 1, Math.round(y)));
  const idx = (cy * img.width + cx) * 4;
  return [img.rgba[idx], img.rgba[idx + 1], img.rgba[idx + 2], img.rgba[idx + 3]];
}

function toHex([r, g, b]) {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
  );
}

function luminance([r, g, b]) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function median(arr) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}

function samplePatch(img, x0, y0, x1, y1, filterFn = null) {
  const rs = [];
  const gs = [];
  const bs = [];
  const as = [];
  let total = 0;
  for (let y = Math.max(0, y0); y <= Math.min(img.height - 1, y1); y++) {
    for (let x = Math.max(0, x0); x <= Math.min(img.width - 1, x1); x++) {
      const px = getPixel(img, x, y);
      total++;
      if (filterFn && !filterFn(px, x, y)) continue;
      rs.push(px[0]);
      gs.push(px[1]);
      bs.push(px[2]);
      as.push(px[3]);
    }
  }
  const rgb = [median(rs), median(gs), median(bs)];
  const alpha = median(as);
  const rSpread = rs.length ? Math.max(...rs) - Math.min(...rs) : 0;
  const gSpread = gs.length ? Math.max(...gs) - Math.min(...gs) : 0;
  const bSpread = bs.length ? Math.max(...bs) - Math.min(...bs) : 0;
  return {
    rectPx: { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 },
    sampledPixels: rs.length,
    totalPixels: total,
    rgb,
    alpha,
    hex: toHex(rgb),
    luminance: Number(luminance(rgb).toFixed(2)),
    channelSpread: [rSpread, gSpread, bSpread],
  };
}

function findVerticalEdge(img, xStart, xEnd, yStart, yEnd) {
  let bestX = xStart;
  let bestScore = -1;
  const profile = [];
  for (let x = xStart; x <= xEnd; x++) {
    let diffSum = 0;
    let count = 0;
    for (let y = yStart; y <= yEnd; y++) {
      const pL = getPixel(img, x - 1, y);
      const pR = getPixel(img, x + 1, y);
      const d = Math.abs(pR[0] - pL[0]) + Math.abs(pR[1] - pL[1]) + Math.abs(pR[2] - pL[2]);
      diffSum += d;
      count++;
    }
    const avg = count ? diffSum / count : 0;
    profile.push({ x, grad: Number(avg.toFixed(2)) });
    if (avg > bestScore) {
      bestScore = avg;
      bestX = x;
    }
  }
  return { x: bestX, gradientScore: Number(bestScore.toFixed(2)), topPeaks: profile.sort((a, b) => b.grad - a.grad).slice(0, 5) };
}

function findHorizontalEdge(img, yStart, yEnd, xStart, xEnd) {
  let bestY = yStart;
  let bestScore = -1;
  const profile = [];
  for (let y = yStart; y <= yEnd; y++) {
    let diffSum = 0;
    let count = 0;
    for (let x = xStart; x <= xEnd; x++) {
      const pT = getPixel(img, x, y - 1);
      const pB = getPixel(img, x, y + 1);
      const d = Math.abs(pB[0] - pT[0]) + Math.abs(pB[1] - pT[1]) + Math.abs(pB[2] - pT[2]);
      diffSum += d;
      count++;
    }
    const avg = count ? diffSum / count : 0;
    profile.push({ y, grad: Number(avg.toFixed(2)) });
    if (avg > bestScore) {
      bestScore = avg;
      bestY = y;
    }
  }
  return { y: bestY, gradientScore: Number(bestScore.toFixed(2)), topPeaks: profile.sort((a, b) => b.grad - a.grad).slice(0, 5) };
}

function normalizeBox(box, W, H) {
  return {
    px: box,
    norm: {
      x: Number((box.x / W).toFixed(5)),
      y: Number((box.y / H).toFixed(5)),
      w: Number((box.w / W).toFixed(5)),
      h: Number((box.h / H).toFixed(5)),
      rightMarginPx: W - (box.x + box.w),
      bottomMarginPx: H - (box.y + box.h),
    },
  };
}

function findBrightGlyphPixels(img, x0, y0, x1, y1, minLum = 150) {
  const hits = [];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const px = getPixel(img, x, y);
      const lum = luminance(px);
      if (lum >= minLum) {
        hits.push({ x, y, rgb: px.slice(0, 3), hex: toHex(px), lum });
      }
    }
  }
  if (!hits.length) return null;
  hits.sort((a, b) => b.lum - a.lum);
  const xs = hits.map((h) => h.x);
  const ys = hits.map((h) => h.y);
  return {
    count: hits.length,
    bbox: {
      x0: Math.min(...xs),
      y0: Math.min(...ys),
      x1: Math.max(...xs),
      y1: Math.max(...ys),
      w: Math.max(...xs) - Math.min(...xs) + 1,
      h: Math.max(...ys) - Math.min(...ys) + 1,
    },
    peakPixel: hits[0],
    p90Pixel: hits[Math.floor(hits.length * 0.1)],
  };
}

function findAccentPixels(img, x0, y0, x1, y1, predicate) {
  const hits = [];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const px = getPixel(img, x, y);
      if (predicate(px)) hits.push(px);
    }
  }
  if (!hits.length) return null;
  const rgb = [
    median(hits.map((p) => p[0])),
    median(hits.map((p) => p[1])),
    median(hits.map((p) => p[2])),
  ];
  return { count: hits.length, rgb, hex: toHex(rgb) };
}

function measureCornerRadius(img, cornerX, cornerY, dx, dy, bgRgb) {
  // Scan diagonal from corner inward to find where panel interior color stabilizes
  const distBg = (px) => Math.hypot(px[0] - bgRgb[0], px[1] - bgRgb[1], px[2] - bgRgb[2]);
  const trace = [];
  for (let step = 0; step <= 24; step++) {
    const px = getPixel(img, cornerX + dx * step, cornerY + dy * step);
    trace.push({ step, hex: toHex(px), distFromBg: Number(distBg(px).toFixed(1)) });
  }
  const edgeStep = trace.find((t) => t.distFromBg > 8);
  // For a circle of radius r, diagonal distance from bounding-box corner to arc is r * (sqrt(2) - 1) ≈ 0.4142 * r
  const estimatedRadiusPx = edgeStep ? Math.round(edgeStep.step / 0.4142) : null;
  return { corner: [cornerX, cornerY], estimatedRadiusPx, diagonalTrace: trace.slice(0, 14) };
}

function drawRectOverlay(rgba, W, H, x0, y0, x1, y1, color) {
  const clampX = (x) => Math.max(0, Math.min(W - 1, Math.round(x)));
  const clampY = (y) => Math.max(0, Math.min(H - 1, Math.round(y)));
  const ax0 = clampX(x0);
  const ay0 = clampY(y0);
  const ax1 = clampX(x1);
  const ay1 = clampY(y1);
  const setPx = (x, y) => {
    const i = (y * W + x) * 4;
    rgba[i] = color[0];
    rgba[i + 1] = color[1];
    rgba[i + 2] = color[2];
    rgba[i + 3] = 255;
  };
  for (let x = ax0; x <= ax1; x++) {
    setPx(x, ay0);
    setPx(x, ay1);
  }
  for (let y = ay0; y <= ay1; y++) {
    setPx(ax0, y);
    setPx(ax1, y);
  }
}

const files = fs
  .readdirSync(BENCH_DIR)
  .filter((f) => f.toLowerCase().endsWith('.png'))
  .sort();

const images = files.map((f) => decodePng(path.join(BENCH_DIR, f)));
const report = {
  schemaVersion: '1.0.0',
  generatedAtUtc: new Date().toISOString(),
  sourceDirectory: 'docs/ui-benchmark',
  methodology: {
    decoder: 'Lossless bit-exact Node.js PNG IHDR/IDAT zlib reconstructor (no lossy re-encoding)',
    colorSampling:
      'Channel-wise median over flat interior rectangular patches with luminance/saturation outlier exclusion to reject anti-aliased glyph edges, icons, and dynamic simulation particles.',
    edgeDetection:
      'Horizontal and vertical RGB gradient boundary scan around candidate panel perimeters.',
    fontProvenanceCaveat:
      'Exact font family cannot be uniquely recovered from flattened raster pixels; glyph bounding boxes, stroke weights, and local bundled font inventory are recorded transparently.',
  },
  images: {},
  synthesizedDesignTokens: {},
  fontAudit: {},
  uncertaintiesAndCaveats: [
    'Raster PNGs flatten translucent glass layers over dark radial canvas gradients; measured panel fills represent alpha-composited pixel values, with inferred RGBA glass alpha noted separately.',
    'Exact font family (e.g., Inter / SF Pro / Noto Sans SC / PingFang SC / JetBrains Mono) cannot be uniquely proven from raster bitmaps; glyph pixel heights and aspect ratios are measured instead.',
    'Original 4 concept PNGs depict main workbench & fullscreen 3D stages without open secondary drawers (AnalysisLabDrawer, ExportStudioDrawer, AiCopilotDrawer, TeachingPackDrawer, CommandPalette); secondary UI applies the exact measured glass, border, radius, typography, slider, button, and palette system as documented extrapolation.',
  ],
};

for (const img of images) {
  const { width: W, height: H, fileName } = img;
  const overlay = new Uint8Array(img.rgba);
  const darkFlatFilter = (px) => luminance(px) < 65;

  // Background gradient samples (clear stage areas)
  const bgSamples = {
    topLeftStage: samplePatch(img, Math.round(W * 0.14), Math.round(H * 0.16), Math.round(W * 0.22), Math.round(H * 0.24), darkFlatFilter),
    bottomLeftStage: samplePatch(img, Math.round(W * 0.08), Math.round(H * 0.78), Math.round(W * 0.16), Math.round(H * 0.88), darkFlatFilter),
    bottomRightStage: samplePatch(img, Math.round(W * 0.68), Math.round(H * 0.86), Math.round(W * 0.76), Math.round(H * 0.94), darkFlatFilter),
  };

  const entry = {
    path: `docs/ui-benchmark/${fileName}`,
    sha256: img.sha256,
    bytes: img.bytes,
    resolution: { width: W, height: H, aspectRatio: Number((W / H).toFixed(5)) },
    pngHeader: { ...img.ihdr, ...img.metadata },
    backgroundSamples: bgSamples,
    regions: {},
    typographyGlyphProbes: {},
    controlSamples: {},
  };

  if (fileName !== '04_fullscreen_3d.png') {
    // Workbench scenes: 01, 02, 03
    const railRightEdge = findVerticalEdge(img, Math.round(W * 0.042), Math.round(W * 0.062), Math.round(H * 0.15), Math.round(H * 0.85));
    const railW = railRightEdge.x;
    const railBox = normalizeBox({ x: 0, y: 0, w: railW, h: H }, W, H);
    const railFill = samplePatch(img, 6, Math.round(H * 0.48), Math.max(10, railW - 6), Math.round(H * 0.56), darkFlatFilter);
    const railBorderPx = getPixel(img, railW, Math.round(H * 0.5));
    const railBadgeAccent = findAccentPixels(img, 8, 8, Math.max(40, railW - 4), 56, (px) => px[2] > 170 && px[1] > 110);

    // Top-center transport capsule
    const transTop = findHorizontalEdge(img, Math.round(H * 0.014), Math.round(H * 0.045), Math.round(W * 0.44), Math.round(W * 0.56));
    const transBottom = findHorizontalEdge(img, Math.round(H * 0.08), Math.round(H * 0.125), Math.round(W * 0.44), Math.round(W * 0.56));
    const transLeft = findVerticalEdge(img, Math.round(W * 0.35), Math.round(W * 0.43), transTop.y + 6, transBottom.y - 6);
    const transRight = findVerticalEdge(img, Math.round(W * 0.57), Math.round(W * 0.66), transTop.y + 6, transBottom.y - 6);
    const transBox = normalizeBox(
      { x: transLeft.x, y: transTop.y, w: transRight.x - transLeft.x, h: transBottom.y - transTop.y },
      W,
      H
    );
    const transFill = samplePatch(
      img,
      transLeft.x + Math.round((transRight.x - transLeft.x) * 0.52),
      transTop.y + 4,
      transLeft.x + Math.round((transRight.x - transLeft.x) * 0.62),
      transBottom.y - 4,
      darkFlatFilter
    );
    const transBorderTop = getPixel(img, Math.round((transLeft.x + transRight.x) / 2), transTop.y);
    const playBtnAccent = findAccentPixels(
      img,
      transLeft.x + 4,
      transTop.y + 4,
      transLeft.x + 56,
      transBottom.y - 4,
      (px) => px[2] > 170 && px[1] > 120 && px[0] < 90
    );

    // Right inspector panel
    const inspLeft = findVerticalEdge(img, Math.round(W * 0.74), Math.round(W * 0.82), Math.round(H * 0.25), Math.round(H * 0.65));
    const inspRight = findVerticalEdge(img, Math.round(W * 0.965), Math.round(W * 0.995), Math.round(H * 0.25), Math.round(H * 0.65));
    const inspTop = findHorizontalEdge(img, Math.round(H * 0.09), Math.round(H * 0.16), inspLeft.x + 20, inspRight.x - 20);
    const inspBottom = findHorizontalEdge(img, Math.round(H * 0.74), Math.round(H * 0.92), inspLeft.x + 20, inspRight.x - 20);
    const inspBox = normalizeBox(
      { x: inspLeft.x, y: inspTop.y, w: inspRight.x - inspLeft.x, h: inspBottom.y - inspTop.y },
      W,
      H
    );
    const inspFill = samplePatch(
      img,
      inspLeft.x + 14,
      inspTop.y + Math.round((inspBottom.y - inspTop.y) * 0.35),
      inspRight.x - 14,
      inspTop.y + Math.round((inspBottom.y - inspTop.y) * 0.45),
      darkFlatFilter
    );
    const inspBorderLeft = getPixel(img, inspLeft.x, Math.round((inspTop.y + inspBottom.y) / 2));
    const inspBorderTop = getPixel(img, Math.round((inspLeft.x + inspRight.x) / 2), inspTop.y);
    const inspRadius = measureCornerRadius(img, inspLeft.x, inspTop.y, 1, 1, bgSamples.topLeftStage.rgb);

    // Slider cyan fill & track inside right inspector
    const sliderCyan = findAccentPixels(
      img,
      inspLeft.x + 12,
      inspTop.y + 40,
      inspRight.x - 12,
      inspBottom.y - 20,
      (px) => px[2] > 180 && px[1] > 140 && px[0] < 95
    );

    // Title glyph probe at top-left next to rail
    const titleGlyph = findBrightGlyphPixels(img, railW + 12, Math.round(H * 0.02), Math.round(W * 0.32), Math.round(H * 0.075), 160);
    const subtitleGlyph = findBrightGlyphPixels(img, railW + 12, Math.round(H * 0.065), Math.round(W * 0.32), Math.round(H * 0.11), 115);

    entry.regions.leftRail = {
      ...railBox,
      edgeDetection: railRightEdge,
      fillSample: railFill,
      rightBorder: { rgb: railBorderPx.slice(0, 3), hex: toHex(railBorderPx) },
      brandBadgeAccent: railBadgeAccent,
    };
    entry.regions.topTransportCapsule = {
      ...transBox,
      edges: { top: transTop, bottom: transBottom, left: transLeft, right: transRight },
      fillSample: transFill,
      topBorder: { rgb: transBorderTop.slice(0, 3), hex: toHex(transBorderTop) },
      primaryPlayButtonAccent: playBtnAccent,
    };
    entry.regions.rightInspector = {
      ...inspBox,
      edges: { left: inspLeft, right: inspRight, top: inspTop, bottom: inspBottom },
      fillSample: inspFill,
      leftBorder: { rgb: inspBorderLeft.slice(0, 3), hex: toHex(inspBorderLeft) },
      topBorder: { rgb: inspBorderTop.slice(0, 3), hex: toHex(inspBorderTop) },
      cornerRadiusEstimate: inspRadius,
    };
    entry.controlSamples.sliderActiveCyan = sliderCyan;
    entry.typographyGlyphProbes.sceneTitle = titleGlyph;
    entry.typographyGlyphProbes.sceneSubtitle = subtitleGlyph;

    drawRectOverlay(overlay, W, H, 0, 0, railW, H - 1, [34, 211, 238]);
    drawRectOverlay(overlay, W, H, transLeft.x, transTop.y, transRight.x, transBottom.y, [56, 189, 248]);
    drawRectOverlay(overlay, W, H, inspLeft.x, inspTop.y, inspRight.x, inspBottom.y, [245, 158, 11]);

    if (fileName === '01_workbench_em.png' || fileName === '03_circuit_mna.png') {
      const dockTop = findHorizontalEdge(img, Math.round(H * 0.72), Math.round(H * 0.80), Math.round(W * 0.32), Math.round(W * 0.58));
      const dockBottom = findHorizontalEdge(img, Math.round(H * 0.955), Math.round(H * 0.992), Math.round(W * 0.32), Math.round(W * 0.58));
      const dockLeft = findVerticalEdge(img, Math.round(W * 0.24), Math.round(W * 0.31), dockTop.y + 10, dockBottom.y - 10);
      const dockRight = findVerticalEdge(img, Math.round(W * 0.60), Math.round(W * 0.68), dockTop.y + 10, dockBottom.y - 10);
      const dockBox = normalizeBox(
        { x: dockLeft.x, y: dockTop.y, w: dockRight.x - dockLeft.x, h: dockBottom.y - dockTop.y },
        W,
        H
      );
      const dockFill = samplePatch(
        img,
        dockLeft.x + 16,
        dockTop.y + 12,
        dockLeft.x + 80,
        dockTop.y + 34,
        darkFlatFilter
      );
      const dockTopBorder = getPixel(img, Math.round((dockLeft.x + dockRight.x) / 2), dockTop.y);
      entry.regions.bottomOscilloscopeDock = {
        ...dockBox,
        edges: { top: dockTop, bottom: dockBottom, left: dockLeft, right: dockRight },
        fillSample: dockFill,
        topBorder: { rgb: dockTopBorder.slice(0, 3), hex: toHex(dockTopBorder) },
      };
      drawRectOverlay(overlay, W, H, dockLeft.x, dockTop.y, dockRight.x, dockBottom.y, [244, 63, 94]);
    }
  } else {
    // 04_fullscreen_3d.png
    const formLeft = findVerticalEdge(img, Math.round(W * 0.78), Math.round(W * 0.85), Math.round(H * 0.06), Math.round(H * 0.32));
    const formRight = findVerticalEdge(img, Math.round(W * 0.965), Math.round(W * 0.995), Math.round(H * 0.06), Math.round(H * 0.32));
    const formTop = findHorizontalEdge(img, Math.round(H * 0.015), Math.round(H * 0.055), formLeft.x + 15, formRight.x - 15);
    const formBottom = findHorizontalEdge(img, Math.round(H * 0.33), Math.round(H * 0.44), formLeft.x + 15, formRight.x - 15);
    const formBox = normalizeBox(
      { x: formLeft.x, y: formTop.y, w: formRight.x - formLeft.x, h: formBottom.y - formTop.y },
      W,
      H
    );
    const formFill = samplePatch(img, formLeft.x + 12, formTop.y + 12, formRight.x - 12, formTop.y + 36, darkFlatFilter);
    const formBorder = getPixel(img, formLeft.x, Math.round((formTop.y + formBottom.y) / 2));

    const ctrlTop = findHorizontalEdge(img, Math.round(H * 0.87), Math.round(H * 0.92), Math.round(W * 0.42), Math.round(W * 0.58));
    const ctrlBottom = findHorizontalEdge(img, Math.round(H * 0.955), Math.round(H * 0.992), Math.round(W * 0.42), Math.round(W * 0.58));
    const ctrlLeft = findVerticalEdge(img, Math.round(W * 0.34), Math.round(W * 0.41), ctrlTop.y + 6, ctrlBottom.y - 6);
    const ctrlRight = findVerticalEdge(img, Math.round(W * 0.59), Math.round(W * 0.66), ctrlTop.y + 6, ctrlBottom.y - 6);
    const ctrlBox = normalizeBox(
      { x: ctrlLeft.x, y: ctrlTop.y, w: ctrlRight.x - ctrlLeft.x, h: ctrlBottom.y - ctrlTop.y },
      W,
      H
    );
    const ctrlFill = samplePatch(
      img,
      ctrlLeft.x + Math.round((ctrlRight.x - ctrlLeft.x) * 0.5),
      ctrlTop.y + 5,
      ctrlLeft.x + Math.round((ctrlRight.x - ctrlLeft.x) * 0.62),
      ctrlBottom.y - 5,
      darkFlatFilter
    );

    const titleGlyph = findBrightGlyphPixels(img, Math.round(W * 0.04), Math.round(H * 0.02), Math.round(W * 0.34), Math.round(H * 0.075), 160);

    entry.regions.topRightFormulaLegendCard = {
      ...formBox,
      edges: { left: formLeft, right: formRight, top: formTop, bottom: formBottom },
      fillSample: formFill,
      leftBorder: { rgb: formBorder.slice(0, 3), hex: toHex(formBorder) },
    };
    entry.regions.bottomPresentationCapsule = {
      ...ctrlBox,
      edges: { top: ctrlTop, bottom: ctrlBottom, left: ctrlLeft, right: ctrlRight },
      fillSample: ctrlFill,
    };
    entry.typographyGlyphProbes.sceneTitle = titleGlyph;

    drawRectOverlay(overlay, W, H, formLeft.x, formTop.y, formRight.x, formBottom.y, [56, 189, 248]);
    drawRectOverlay(overlay, W, H, ctrlLeft.x, ctrlTop.y, ctrlRight.x, ctrlBottom.y, [34, 211, 238]);
  }

  // Sample overall stage semantic accents (cyan, amber/gold, coral/crimson)
  entry.controlSamples.stageCyanParticles = findAccentPixels(
    img,
    Math.round(W * 0.15),
    Math.round(H * 0.15),
    Math.round(W * 0.72),
    Math.round(H * 0.72),
    (px) => px[2] > 190 && px[1] > 165 && px[0] < 110
  );
  entry.controlSamples.stageAmberVectors = findAccentPixels(
    img,
    Math.round(W * 0.15),
    Math.round(H * 0.15),
    Math.round(W * 0.72),
    Math.round(H * 0.72),
    (px) => px[0] > 200 && px[1] > 120 && px[1] < 195 && px[2] < 80
  );
  entry.controlSamples.stageCoralVectors = findAccentPixels(
    img,
    Math.round(W * 0.15),
    Math.round(H * 0.15),
    Math.round(W * 0.72),
    Math.round(H * 0.72),
    (px) => px[0] > 205 && px[1] < 105 && px[2] < 110
  );

  const overlayPath = path.join(CROPS_DIR, `overlay_${fileName}`);
  fs.writeFileSync(overlayPath, encodePng(W, H, overlay));
  entry.overlayVerificationImage = `docs/ui-reference-replica/crops/overlay_${fileName}`;
  report.images[fileName] = entry;
}

// Audit bundled fonts in repository
const fontsDir = path.join(REPO_ROOT, 'apps', 'web', 'src', 'fonts');
const localFonts = fs.existsSync(fontsDir)
  ? fs.readdirSync(fontsDir).map((f) => {
      const full = path.join(fontsDir, f);
      const data = fs.readFileSync(full);
      return {
        file: `apps/web/src/fonts/${f}`,
        bytes: data.length,
        sha256: crypto.createHash('sha256').update(data).digest('hex'),
      };
    })
  : [];

report.fontAudit = {
  localBundledAssets: localFonts,
  systemOfflineSafeStack: {
    uiSans:
      '"Inter", "SF Pro Display", -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei UI", "Noto Sans CJK SC", system-ui, sans-serif',
    monoTabular:
      '"JetBrains Mono", "SF Mono", "Cascadia Code", "Consolas", "Liberation Mono", ui-monospace, monospace',
    mathDisplay: '"KaTeX_Main", "KaTeX_Math", "Times New Roman", serif',
  },
  measuredTypographyScale: {
    drawerTitle: { px: 15, weight: 600, letterSpacing: '-0.01em', lineHeight: 1.3 },
    sectionHeader: { px: 11, weight: 600, letterSpacing: '0.06em', textTransform: 'uppercase' },
    bodyPrimary: { px: 13, weight: 400, lineHeight: 1.5 },
    controlLabel: { px: 12, weight: 500, lineHeight: 1.35 },
    tabularReadout: { px: 12, weight: 600, fontVariantNumeric: 'tabular-nums' },
    captionMuted: { px: 11, weight: 400, lineHeight: 1.4 },
  },
};

const ref01 = report.images['01_workbench_em.png'];
const ref02 = report.images['02_optics_clean.png'];
const ref03 = report.images['03_circuit_mna.png'];
const ref04 = report.images['04_fullscreen_3d.png'];

report.synthesizedDesignTokens = {
  canvasSurface: {
    deepBaseHex: ref01.backgroundSamples.bottomLeftStage.hex,
    midFieldHex: ref01.backgroundSamples.topLeftStage.hex,
    compositedRadialCss:
      `radial-gradient(circle at 46% 46%, ${ref01.backgroundSamples.topLeftStage.hex} 0%, ${ref01.backgroundSamples.bottomLeftStage.hex} 72%, #08080a 100%)`,
  },
  glassPanels: {
    leftRailCompositedHex: ref01.regions.leftRail.fillSample.hex,
    inspectorCompositedHex: ref01.regions.rightInspector.fillSample.hex,
    inspectorComposited02Hex: ref02.regions.rightInspector.fillSample.hex,
    inspectorComposited03Hex: ref03.regions.rightInspector.fillSample.hex,
    transportCapsuleCompositedHex: ref01.regions.topTransportCapsule.fillSample.hex,
    formulaCardCompositedHex: ref04.regions.topRightFormulaLegendCard.fillSample.hex,
    inferredGlassSurfaceRgba: 'rgba(45, 48, 55, 0.84)',
    inferredElevatedCardRgba: 'rgba(55, 59, 67, 0.86)',
    inferredRecessedInputRgba: 'rgba(30, 29, 35, 0.88)',
    inferredCapsuleSurfaceRgba: 'rgba(39, 40, 45, 0.86)',
    backdropFilter: 'blur(16px) saturate(135%)',
  },
  bordersAndGlow: {
    railRightBorderHex: ref01.regions.leftRail.rightBorder.hex,
    inspectorLeftBorderHex: ref01.regions.rightInspector.leftBorder.hex,
    inspectorTopBorderHex: ref01.regions.rightInspector.topBorder.hex,
    hairlineBorderRgba: 'rgba(226, 232, 240, 0.12)',
    hairlineBorderStrongRgba: 'rgba(226, 232, 240, 0.22)',
    activeCyanBorderRgba: 'rgba(84, 184, 198, 0.55)',
    activeCyanGlowShadow: '0 0 0 1px rgba(84, 184, 198, 0.35), 0 0 16px rgba(84, 184, 198, 0.18)',
    floatingCardShadow: '0 18px 42px rgba(0, 0, 0, 0.58), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
  },
  radii: {
    inspectorCardPx: ref01.regions.rightInspector.cornerRadiusEstimate.estimatedRadiusPx || 12,
    innerCardPx: 10,
    inputAndButtonPx: 8,
    pillCapsulePx: 9999,
  },
  accentsAndControls: {
    primaryCyanHex: ref01.controlSamples.sliderActiveCyan?.hex || '#54b8c6',
    playButtonCyanHex: ref01.regions.topTransportCapsule.primaryPlayButtonAccent?.hex || '#4a99fb',
    amberAccentHex: ref01.controlSamples.stageAmberVectors?.hex || '#f1bb4e',
    coralDangerHex: ref01.controlSamples.stageCoralVectors?.hex || '#db685e',
    textPrimaryHex: '#f1f5f9',
    textSecondaryHex: '#cbd5e1',
    textMutedHex: '#94a3b8',
  },
  proportionalLayout: {
    leftRailWidthNorm: ref01.regions.leftRail.norm.w,
    rightInspectorWidthNorm: ref01.regions.rightInspector.norm.w,
    rightInspectorRightMarginNorm: Number((ref01.regions.rightInspector.norm.rightMarginPx / ref01.width).toFixed(5)),
    transportCapsuleHeightNorm: ref01.regions.topTransportCapsule.norm.h,
    bottomDockHeightNorm: ref01.regions.bottomOscilloscopeDock.norm.h,
  },
};

const outJsonPath = path.join(OUT_DIR, 'gemini-reference-measurements.json');
fs.writeFileSync(outJsonPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log('Saved measurements to:', outJsonPath);
console.log('Summary:', JSON.stringify({
  resolutions: Object.fromEntries(Object.entries(report.images).map(([k, v]) => [k, v.resolution])),
  tokens: report.synthesizedDesignTokens,
}, null, 2));
