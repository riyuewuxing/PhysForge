import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCanvasWebmRecorder } from './mediaRecorder.js';

class FakeMediaRecorder {
  static instances: FakeMediaRecorder[] = [];
  static isTypeSupported = vi.fn((mimeType: string) =>
    mimeType === 'video/webm' || mimeType === 'video/webm;codecs=vp9' || mimeType === 'video/webm;codecs=vp8'
  );

  state: RecordingState = 'inactive';
  ondataavailable: ((event: BlobEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  onstop: ((event: Event) => void) | null = null;
  start = vi.fn((timeslice?: number) => {
    expect(timeslice).toBe(100);
    this.state = 'recording';
  });
  requestData = vi.fn(() => {
    this.ondataavailable?.({ data: new Blob(['webm-frame']) } as BlobEvent);
  });
  stop = vi.fn(() => {
    this.state = 'inactive';
    this.onstop?.(new Event('stop'));
  });

  constructor(_stream: MediaStream, readonly options?: MediaRecorderOptions) {
    FakeMediaRecorder.instances.push(this);
  }
}

describe('canvas WebM recorder', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    FakeMediaRecorder.instances = [];
    FakeMediaRecorder.isTypeSupported.mockClear();
  });

  it('prefers browser-selected video/webm, starts with a timeslice, and flushes data before stop', async () => {
    const trackStop = vi.fn();
    const requestFrame = vi.fn();
    const videoTrack = { stop: trackStop, requestFrame };
    const stream = {
      getTracks: () => [videoTrack],
      getVideoTracks: () => [videoTrack]
    } as unknown as MediaStream;
    const canvas = { captureStream: vi.fn(() => stream) } as unknown as HTMLCanvasElement;
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder);

    const controller = createCanvasWebmRecorder(canvas);
    expect(controller.mimeType).toBe('video/webm');
    controller.start();
    const recorder = FakeMediaRecorder.instances[0]!;
    const blob = await controller.stop();

    expect(recorder.start).toHaveBeenCalledWith(100);
    expect(requestFrame).toHaveBeenCalledTimes(2);
    expect(recorder.requestData).toHaveBeenCalledOnce();
    expect(recorder.stop).toHaveBeenCalledOnce();
    expect(blob.type).toBe('video/webm');
    expect(blob.size).toBeGreaterThan(0);
    expect(trackStop).toHaveBeenCalledOnce();
  });

  it('captures real native-size source pixels even while unmoving, without touching the source', async () => {
    const stop=vi.fn(),requestFrame=vi.fn(),cb:FrameRequestCallback[]=[];
    const tr={stop,requestFrame},stream={getTracks:()=>[tr],getVideoTracks:()=>[tr]};
    const drawImage=vi.fn(), painter={drawImage,globalCompositeOperation:'source-over',imageSmoothingEnabled:true};
    const captureSource=vi.fn(), win={requestAnimationFrame:vi.fn((fn:FrameRequestCallback)=>{ cb.push(fn);return cb.length; }),cancelAnimationFrame:vi.fn()};
    const surface={width:0,height:0,getContext:vi.fn(()=>painter),captureStream:vi.fn(()=>stream)};
    const source={width:731,height:417,ownerDocument:{defaultView:win,createElement:vi.fn(()=>surface)},captureStream:captureSource} as unknown as HTMLCanvasElement;
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
    const a=createCanvasWebmRecorder(source,30);a.start();cb[0]!(1000);const res=await a.stop();
    expect([surface.width,surface.height]).toEqual([731,417]);expect(surface.captureStream).toHaveBeenCalledWith(30);
    expect(captureSource).not.toHaveBeenCalled();expect(drawImage.mock.calls.every(args=>args.length===3&&args[0]===source&&args[1]===0&&args[2]===0)).toBe(true);
    expect(drawImage).toHaveBeenCalledTimes(3);expect(painter.globalCompositeOperation).toBe('copy');
    expect(painter.imageSmoothingEnabled).toBe(false);expect(win.cancelAnimationFrame).toHaveBeenCalledOnce();expect(stop).toHaveBeenCalledOnce();expect(res.size).toBeGreaterThan(0);
    cb[1]!(2000);expect(drawImage).toHaveBeenCalledTimes(3);
  });

  it('preserves the browser-selected codec and bounds the rate at native pixel count and frame rate', () => {
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
    const track = { stop: vi.fn(), requestFrame: vi.fn() };
    const stream = { getVideoTracks: () => [track], getTracks: () => [track] } as unknown as MediaStream;
    for (const [width, height, fps, expected] of [[1366, 812, 60, 10648243], [390, 640, 30, 6000000], [3840, 2160, 60, 24000000]] as const) {
      const canvas = { width, height, captureStream: () => stream } as unknown as HTMLCanvasElement;
      createCanvasWebmRecorder(canvas, fps);
      expect(FakeMediaRecorder.instances.at(-1)?.options).toEqual({ mimeType: 'video/webm', videoBitsPerSecond: expected });
    }
  });

  it('refuses an empty encoding and releases the actual track', async () => {
    const stop=vi.fn(),tr={stop,requestFrame:vi.fn()},stream={getTracks:()=>[tr],getVideoTracks:()=>[tr]};
    const canvas={captureStream:()=>stream} as unknown as HTMLCanvasElement;
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
    const a=createCanvasWebmRecorder(canvas);a.start();FakeMediaRecorder.instances[0]!.requestData.mockImplementation(()=>{});
    await expect(a.stop()).rejects.toThrow('未获得有效的视频帧');expect(stop).toHaveBeenCalledOnce();
  });
});
