export interface CanvasRecorderController {
  readonly mimeType: string;
  readonly start: (onLive?: () => void, onError?: () => void) => void;
  readonly discard: () => void;
  readonly stop: () => Promise<Blob>;
}

/**
 * 基于浏览器原生 canvas.captureStream(60) + MediaRecorder 导出离线 WebM 教学动画录像
 */
export function createCanvasWebmRecorder(
  canvas: HTMLCanvasElement,
  fps = 60
): CanvasRecorderController {
  if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
    throw new Error('当前浏览器不支持 canvas.captureStream / MediaRecorder WebM 录屏接口。');
  }

  const candidates = [
    'video/webm',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8'
  ];
  const supported = candidates.find((m) => MediaRecorder.isTypeSupported(m));
  const mimeType = supported ?? 'video/webm';

  // A canvas already halted at a physical event may never be repainted.
  // Copy only real displayed source pixels to an independent native-size
  // recording surface while active; never repaint or step the simulation.
  const win = canvas.ownerDocument?.defaultView;
  const surface = win ? canvas.ownerDocument.createElement('canvas') : null;
  if (surface) { surface.width = canvas.width; surface.height = canvas.height; }
  const painter = surface?.getContext('2d') ?? null;
  const capture = painter && surface ? surface : canvas;
  let scheduled = 0;
  let active = false;
  const paint = (): void => {
    if (!painter || !surface) return;
    painter.globalCompositeOperation = 'copy';
    painter.imageSmoothingEnabled = false;
    // Never rescale or composite pixels twice. Keep recording coordinates if
    // the source resizes during capture; recording size stays the initial one.
    painter.drawImage(canvas, 0, 0);
  };
  const present = (): void => {
    if (!active || !win || !painter) return;
    paint();
    scheduled = win.requestAnimationFrame(present);
  };
  const stopPaint = (): void => {
    active = false;
    if (win && scheduled) win.cancelAnimationFrame(scheduled);
    scheduled = 0;
  };
  const stream = capture.captureStream(fps);
  const videoTrack = stream.getVideoTracks()[0];
  const requestFrame = (): void => {
    if (videoTrack && 'requestFrame' in videoTrack && typeof videoTrack.requestFrame === 'function') {
      videoTrack.requestFrame();
    }
  };
  // Desktop Chromium's 2.5 Mbps default measurably flickers on held high-detail
  // chalkboard frames. Keep the browser's chosen codec and native resolution.
  // Bound the rate to avoid unlimited growth on UHD captures.
  const nativeRate = canvas.width * canvas.height * fps * 0.16;
  const options: MediaRecorderOptions = supported ? { mimeType: supported } : {};
  if (Number.isFinite(nativeRate) && nativeRate > 0) {
    options.videoBitsPerSecond = Math.min(24_000_000, Math.max(6_000_000, Math.round(nativeRate)));
  }
  let released = false;
  const cleanup = (): void => {
    if (released) return;
    released = true;
    stopPaint();
    for (const track of stream.getTracks()) track.stop();
  };
  let recorder: MediaRecorder;
  try { recorder = new MediaRecorder(stream, options); }
  catch (error) { cleanup(); throw error; }
  const chunks: BlobPart[] = [];
  const discard = (): void => {
    if (released) return;
    recorder.onstart = recorder.onerror = recorder.onstop = recorder.ondataavailable = null;
    chunks.length = 0;
    try { if (recorder.state !== 'inactive') recorder.stop(); }
    finally { cleanup(); }
  };

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  return {
    mimeType,
    discard,
    start: (onLive, onError) => {
      chunks.length = 0;
      // start() schedules native encoding. It is not a completion signal:
      // the user-facing live state must follow the browser's start event.
      recorder.onstart = () => { if (!released) onLive?.(); };
      recorder.onerror = () => { discard(); onError?.(); };
      try {
        recorder.start(100);
        active = true;
        present();
        requestFrame();
      } catch (error) { discard(); throw error; }
    },
    stop: () =>
      new Promise<Blob>((resolve, reject) => {
        recorder.onstart = null;;
        const finish = (): void => {
          cleanup();
          const result = new Blob(chunks, { type: mimeType });
          if (!result.size) reject(new Error('未获得有效的视频帧，未导出文件。'));
          else resolve(result);
        };
        recorder.onerror = () => { cleanup(); reject(new Error('MediaRecorder 录制失败，未导出文件。')); };
        recorder.onstop = finish;
        try {
          if (recorder.state !== 'inactive') {
            if (recorder.state === 'recording') {
              paint();
              requestFrame();
              recorder.requestData();
            }
            recorder.stop();
          } else {
            finish();
          }
        } catch (error) { cleanup(); reject(error); }
      })
  };
}

/**
 * 将多帧物理快照渲染为“多帧频闪叠加合成长图” PNG Blob
 */
export async function renderStrobeCompositePng<TFrame>(
  width: number,
  height: number,
  frames: readonly TFrame[],
  drawFrame: (ctx: CanvasRenderingContext2D, frame: TFrame, alpha: number, idx: number) => void,
  backgroundColor = '#ffffff'
): Promise<Blob> {
  if (typeof document === 'undefined') {
    throw new Error('renderStrobeCompositePng requires a browser DOM environment.');
  }
  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to create offscreen 2D context for strobe composite.');
  }

  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, width, height);

  const count = frames.length;
  for (let i = 0; i < count; i++) {
    const alpha = count === 1 ? 1.0 : 0.25 + (0.75 * i) / (count - 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    drawFrame(ctx, frames[i]!, alpha, i);
    ctx.restore();
  }

  return await new Promise<Blob>((resolve, reject) => {
    offscreen.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode strobe composite PNG.'));
    }, 'image/png');
  });
}
