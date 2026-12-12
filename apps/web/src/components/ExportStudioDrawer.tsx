import React, { useMemo, useRef, useState } from 'react';
import { Camera, Check, Copy, Download, FileCode2, Film, Image as ImageIcon, Square, X } from 'lucide-react';
import type { AnySimulationPlugin } from '@physforge/simulations/registry';
import { createWorldMapper, resolveInitialCameraTransform, type ParamRecord, type SimulationPluginV2, type Viewport } from '@physforge/sim-sdk';
import { useClassroomStore } from '../store/useClassroomStore.js';
import '../secondary-reference.css';
import {
  copyDiagramPngToClipboard,
  createCanvasWebmRecorder,
  renderDiagramToPngBlob,
  renderDiagramToSvg,
  renderDiagramToTikz,
  renderStrobeCompositePng,
  resolvePluginDiagramIR,
  type CanvasRecorderController
} from '@physforge/export-studio';

// One projection for every sample: changing it every frame would turn a
// small physical displacement into a spurious camera motion. A detached
// paper sheet has no sidebar, toolbar, teacher pan or device pixel ratio.
function strobeViewport(plugin: AnySimulationPlugin, params: ParamRecord, state: unknown): Viewport {
  const width = 960, height = 560;
  const vp: Viewport = { width, height, dpr: 1, theme: 'projector', scale: 1, offsetX: 0, offsetY: 0 };
  const safe = { left: 20, top: 16, right: width - 20, bottom: height - 16 };
  // Use the layout owner for diagrams with a secondary plot / world
  // envelope. Fitting the screen picture instead would still lose the plots.
  if (plugin.meta.id === 'mech-kinematics-chase') {
    type Owner = typeof import('../../../../simulations/mech-kinematics-chase/plugin.js').mechKinematicsChasePlugin;
    type BoundsArgs = Parameters<Owner['chaseFitViewport']>;
    const owner = plugin as unknown as Owner;
    return owner.chaseFitViewport(
      state as BoundsArgs[0], params as BoundsArgs[1], vp, owner.chaseSafeRect(width, height)
    ) ?? vp;
  }
  if (plugin.meta.id === 'wave-vibration-coupling') {
    type Owner = typeof import('../../../../simulations/wave-vibration-coupling/plugin.js').waveVibrationCouplingPlugin;
    const owner = plugin as unknown as Owner;
    return owner.fitWaveViewport(params as Parameters<Owner['fitWaveViewport']>[0], vp, safe) ?? vp;
  }
  if (plugin.meta.id === 'comp-rigid-rolling-slip') {
    type Owner = typeof import('../../../../simulations/comp-rigid-rolling-slip/plugin.js').compRigidRollingSlipPlugin;
    const owner = plugin as unknown as Owner;
    return owner.fitRollingViewport(params as Parameters<Owner['fitRollingViewport']>[0], vp, safe) ?? vp;
  }
  if (plugin.meta.id === 'comp-chaos-normal-coriolis') {
    type Owner = typeof import('../../../../simulations/comp-chaos-normal-coriolis/plugin.js').compChaosNormalCoriolisPlugin;
    type BoundsArgs = Parameters<Owner['fitAdvancedViewport']>;
    const owner = plugin as unknown as Owner;
    return owner.fitAdvancedViewport(state as BoundsArgs[0], params as BoundsArgs[1], vp, safe) ?? vp;
  }
  // A blanket defaultView would reserve a phantom sidebar in many already
  // fitted sheets. Limit it to owners whose extent otherwise leaves the page.
  const natural = () => resolveInitialCameraTransform(plugin as SimulationPluginV2, params, width, height);
  switch (plugin.meta.id) {
    case 'em-lc-rlc-oscillation':
    case 'em-capacitor-millikan':
    case 'wave-2d-ripple-fdtd':
    case 'mech-constrained-velocity':
    case 'mech-conical-turntable':
    case 'mech-collision-recoil':
      return { ...vp, ...natural() };
    case 'mech-block-conveyor':
      return Number(params.inclineDeg) ? { ...vp, ...natural() } : vp;
    case 'builder-mechanics-lab':
      return params.scenario === 'spring-oscillator' ? { ...vp, ...natural() } : vp;
    case 'modern-rutherford-bohr':
      return params.mode === 'bohr' ? { ...vp, ...natural(), offsetX: width * .05 } : vp;
    case 'mech-projectile-coupling':
      return params.launchAngleDeg === 0 ? { ...vp, ...natural() } : vp;
    case 'em-3d-magnetic-fields': {
      if (params.geometryType !== 'straight-wire') return vp;
      // Keep the inset frame and its caption below the projection heading.
      const camera = natural();
      return { ...vp, ...camera, scale: camera.scale * .86 };
    }
    default:
      return vp;
  }
}

// A stroboscope marks the moving charge at the actual sampled times.
// Repainting the field, the complete path and numerical captions with every
// exposure made stale arrows/labels as dark as the current ones. Preserve ALL
// sampled centres and paint the actual final field and vectors once.
function chargeExposures(
  id: string, params: ParamRecord, sampled: readonly { state: unknown }[], layers: ReadonlySet<string>, vp: Viewport
) {
  const magnetic = id === 'em-3d-magnetic-fields';
  if (sampled.length < 2 || (!magnetic && (id !== 'em-electrostatic-field' || !layers.has('particle')))) return;
  const points = sampled.map(({state: value}) => {
    if (!value || typeof value !== 'object') return;
    if (magnetic && 'position' in value) {
      const p = value.position;
      if (p && typeof p === 'object' && 'z' in p && 'y' in p &&
          typeof p.z === 'number' && typeof p.y === 'number') return { x: p.z, y: p.y };
    }
    if (!magnetic && 'px' in value && 'py' in value &&
        typeof value.px === 'number' && typeof value.py === 'number') return { x: value.px, y: value.py };
  });
  if (!points.every(p => p && Number.isFinite(p.x) && Number.isFinite(p.y))) return;
  // Fit the original frame AND the sampled track once. Keep the old scale
  // for in-bounds motion. No per-sample zoom or coordinate clamp.
  const old = createWorldMapper(vp);
  const pixels = points.map(p => old.toScreen(p!.x, p!.y));
  const radius = typeof params.radiusR === 'number' ? Math.max(.6, params.radiusR) : 1;
  const room = magnetic ? old.len(.79 * radius) + 27 : 14;
  const loX = Math.min(0, ...pixels.map(p => p.x - room));
  const hiX = Math.max(vp.width, ...pixels.map(p => p.x + room));
  const loY = Math.min(0, ...pixels.map(p => p.y - room - 16));
  const hiY = Math.max(vp.height, ...pixels.map(p => p.y + room + 16));
  const k = Math.min(vp.width / (hiX - loX), vp.height / (hiY - loY));
  const origin = old.toScreen(0, 0);
  // The uniform field and plates are the scale reference. A long free
  // drift must not compress a three-point construction to the width of a
  // single caption. Grow the actual PNG paper before reducing world scale.
  // Use the same affine map for all instants; no clamping of positions.
  const extend = !magnetic && (params.mode === 'uniform-three-point' || params.mode === 'deflection-tube');
  // In a three-point construction a 13px caption is wider than the
  // distance between adjacent equipotentials at the old 134.4 px/m.
  // Reserve print density for those same measured contour intervals.
  const quality = params.mode === 'uniform-three-point' ? 2.85 : 1;
  const fit = extend ? Math.min(quality, 4064 / Math.max(hiX - loX, hiY - loY)) : k;
  const size = (span: number, min: number) => extend
    ? Math.max(min, Math.min(4096, Math.ceil(span * fit + 32 * Math.max(0, 1 - fit)))) : min;
  const width = size(hiX - loX, vp.width), height = size(hiY - loY, vp.height);
  const paper = k === 1 && fit === 1 ? vp : { ...vp, width, height,
    scale: vp.scale * fit * (Math.min(vp.width, vp.height) / Math.min(width, height)),
    offsetX: (origin.x - (loX + hiX) / 2) * fit + width * .05,
    offsetY: (origin.y - (loY + hiY) / 2) * fit };
  const mapper = createWorldMapper(paper);
  return { paper, dots: points.map(p => mapper.toScreen(p!.x, p!.y)),
    color: magnetic ? '#b45309' : '#047857', radius: Math.max(3, mapper.len(.04)) };
}

interface ExportStudioDrawerProps {
  readonly plugin: AnySimulationPlugin;
  readonly params: ParamRecord;
  readonly activeLayers: readonly string[];
  readonly simCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  readonly getSnapshotStates: () => readonly { t: number; state: unknown }[];
  readonly onClose: () => void;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// At 0.1×, a stock free drop can reach a plate before the teacher can
// reopen this modal. Keep recording and transport separate: pressing Record
// alone must still be capable of capturing a held initial condition.
function OilRecordingTransport() {
  const playing = useClassroomStore((s) => s.isPlaying);
  const contact = useClassroomStore((s) => s.telemetry.observables.terminal === 1);
  const transitioning = useClassroomStore((s) => s.isLessonTransitioning);
  const toggle = () => {
    const s = useClassroomStore.getState();
    if (s.isLessonTransitioning || s.loadedPlugin.meta.id !== 'em-capacitor-millikan'
      || s.params.oilDropEnabled !== true || s.telemetry.observables.terminal === 1) return;
    s.togglePlaying();
  };
  return (
    <button
      type="button"
      className="pf-sec-btn px-3 py-1.5 text-sm"
      style={contact ? { opacity: 1 } : undefined}
      data-testid="btn-recording-oil-transport"
      aria-live="polite"
      disabled={transitioning || contact}
      onClick={toggle}
    >
      {contact ? '油滴已触板' : playing ? '暂停油滴' : '播放油滴'}
    </button>
  );
}

export const ExportStudioDrawer: React.FC<ExportStudioDrawerProps> = ({
  plugin,
  params,
  activeLayers,
  simCanvasRef,
  getSnapshotStates,
  onClose
}) => {
  const snapshots = useMemo(() => getSnapshotStates(), [getSnapshotStates]);
  const latestState = useMemo(() => {
    if (snapshots.length > 0) return snapshots[snapshots.length - 1]!.state;
    return plugin.engine.createInitialState(params);
  }, [plugin, params, snapshots]);

  const diagramIr = useMemo(
    () => resolvePluginDiagramIR(plugin, latestState, params),
    [plugin, latestState, params]
  );

  const svgOutput = useMemo(() => renderDiagramToSvg(diagramIr, { monochrome: true }), [diagramIr]);
  const tikzOutput = useMemo(() => renderDiagramToTikz(diagramIr), [diagramIr]);

  const [activeTab, setActiveTab] = useState<'svg' | 'tikz' | 'media'>('svg');
  const [statusText, setStatusText] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [arming, setArming] = useState(false);
  const recorderRef = useRef<CanvasRecorderController | null>(null);
  const armTimeout = useRef<number | undefined>(undefined);
  React.useEffect(() => () => {
    window.clearTimeout(armTimeout.current);
    const rec = recorderRef.current;
    recorderRef.current = null;
    rec?.discard();
  }, []);

  const handleDownloadSvg = () => {
    downloadBlob(
      new Blob([svgOutput], { type: 'image/svg+xml;charset=utf-8' }),
      `${plugin.meta.id}-diagram.svg`
    );
    setStatusText(`已导出黑白试卷矢量 SVG（${(svgOutput.length / 1024).toFixed(1)} KB）`);
  };

  const handleDownloadPng = async (scale: 2 | 4 | 6) => {
    const scopedPrint = plugin.meta.id === 'builder-composite-em-field' || plugin.meta.id === 'stse-em-devices-suite';
    const blob = await renderDiagramToPngBlob(diagramIr, scale, scopedPrint ? scale * 100 : undefined);
    downloadBlob(blob, `${plugin.meta.id}-${scale * 100}dpi.png`);
    setStatusText(`已导出 ${scale * 100} DPI 高清白色试卷 PNG（${(blob.size / 1024).toFixed(1)} KB）`);
  };

  const handleCopyPng = async () => {
    const copied = await copyDiagramPngToClipboard(diagramIr, 4);
    setStatusText(copied ? '已将 4x 高清黑白试卷图复制至系统剪贴板！' : '当前浏览器禁止剪贴板写入，请改用下载按钮。');
  };

  const handleDownloadTikz = () => {
    downloadBlob(new Blob([tikzOutput], { type: 'text/plain;charset=utf-8' }), `${plugin.meta.id}.tex`);
    setStatusText('已导出 LaTeX TikZ 源代码文件。');
  };

  const handleCopyTikz = async () => {
    await navigator.clipboard?.writeText(tikzOutput);
    setStatusText('已复制 TikZ 代码至剪贴板！');
  };

  const handleExportPresetJson = () => {
    const presetDoc = {
      schemaVersion: '2.0',
      modelId: plugin.meta.id,
      title: plugin.meta.title,
      params,
      visibleLayers: activeLayers
    };
    downloadBlob(
      new Blob([JSON.stringify(presetDoc, null, 2)], { type: 'application/json;charset=utf-8' }),
      `${plugin.meta.id}-preset.json`
    );
    setStatusText('已导出教学场景 JSON（可用于 singlefile-exporter --preset-file）。');
  };

  const handleStrobeComposite = async () => {
    const frames = snapshots.length > 0 ? snapshots : [{ t: 0, state: latestState }];
    const sampled =
      frames.length <= 12
        ? frames
        : Array.from({ length: 12 }, (_, idx) => frames[Math.floor((idx * (frames.length - 1)) / 11)]!);
    const layerSet = new Set(activeLayers);
    const original = strobeViewport(plugin, params, latestState);
    const exposures = chargeExposures(plugin.meta.id, params, sampled, layerSet, original);
    const vp: Viewport = exposures?.paper ?? original;
    if (exposures && plugin.meta.id === 'em-electrostatic-field' && params.mode === 'uniform-three-point') {
      // Supply the normal owner with the *actual paper* obstacles. In
      // particular the triangle sides and levels are not axis-aligned.
      // Sample along them, not their enclosing box, so a gap stays a gap.
      const map = createWorldMapper(vp);
      const occupied = exposures.dots.map(({ x, y }) => ({
        x, y, width: 2 * (exposures.radius + 3), height: 2 * (exposures.radius + 3)
      }));
      type Point = { x: number; y: number };
      const segment = (p: Point, q: Point) => {
        const a = map.toScreen(p.x, p.y), b = map.toScreen(q.x, q.y);
        const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2));
        for (let i = 0; i <= n; i++) occupied.push({
          x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n, width: 4, height: 4
        });
      };
      for (const item of diagramIr.primitives) {
        if (item.kind === 'polyline' || item.kind === 'trajectory') {
          if (item.dashed && !layerSet.has('equipotentials')) continue;
          const points = item.points;
          for (let i = 1; i < points.length; i++) segment(points[i - 1]!, points[i]!);
          if (item.kind === 'polyline' && item.closed && points.length > 2) segment(points[points.length - 1]!, points[0]!);
        } else if (item.kind === 'line' && (!item.dashed || layerSet.has('equipotentials'))) {
          segment({x: item.x1, y: item.y1}, {x: item.x2, y: item.y2});
        }
      }
      vp.hostLabelObstacles = [...(vp.hostLabelObstacles ?? []), ...occupied];
    }
    // Only particle positions belong to earlier MD exposures. Reprinting
    // twelve different fitted CDFs, bin scales and tail values on top of
    // each other gives neither a snapshot nor a meaningful time average.
    // The final physical drawing still owns the wall, trail and statistics.
    const md = plugin.meta.id === 'thermo-cycles-kinetic-md' && params.mode === 'kinetic-md-box';
    const box = md ? diagramIr.primitives[0] : undefined;
    if (md && box?.kind !== 'rect') throw new Error('找不到 MD 气体盒的实际几何范围');
    const gasMap = md ? createWorldMapper(vp) : undefined;
    const blob = await renderStrobeCompositePng(
      vp.width,
      vp.height,
      sampled,
      (ctx, frame, _alpha, index) => {
        if (gasMap && box?.kind === 'rect' && index < sampled.length - 1) {
          if (!layerSet.has('mainView')) return;
          type Gas = import('../../../../simulations/thermo-cycles-kinetic-md/engine.js').ThermoCycleMdState;
          const { particles, boxSize } = frame.state as Gas;
          const ratio = box.width / boxSize;
          for (const q of particles) {
            const point = gasMap.toScreen(box.x + q.x * ratio, box.y + q.y * ratio);
            ctx.fillStyle = q.mass > 2 ? '#a16207' : '#075985';
            ctx.beginPath();
            ctx.arc(point.x, point.y, gasMap.len(q.radius * ratio), 0, Math.PI * 2);
            ctx.fill();
          }
          return;
        }
        if (exposures && index < sampled.length - 1) {
          const dot = exposures.dots[index]!;
          ctx.fillStyle = exposures.color;
          ctx.beginPath();
          ctx.arc(dot.x, dot.y, exposures.radius, 0, Math.PI * 2);
          ctx.fill();
          return;
        }
        plugin.renderCanvas(ctx, frame.state, params, vp, layerSet);
      },
      '#ffffff'
    );
    downloadBlob(blob, `${plugin.meta.id}-strobe.png`);
    setStatusText(`已合成 ${sampled.length} 帧频闪长图 PNG（${(blob.size / 1024).toFixed(1)} KB）${exposures ? '；圆点为各次位置，标注与矢量为末帧' : md ? (layerSet.has('mainView') ? '；圆盘为各次位置，统计与刻度取末帧' : '；气体盒未显示，仅呈现末帧可见图层') : ''}`);
  };

  const handleToggleRecord = async () => {
    if (arming) return;
    if (!recording) {
      if (recorderRef.current) return;
      const canvas = simCanvasRef.current;
      if (!canvas) {
        setStatusText('当前处于非 2D Canvas 视图，请切换回 2D 主画布后录制。');
        return;
      }
      try {
        const rec = createCanvasWebmRecorder(canvas, 60);
        recorderRef.current = rec;
        setArming(true);
        setStatusText('正在启动浏览器编码器…');
        const abort = () => {
          if (recorderRef.current !== rec) return;
          window.clearTimeout(armTimeout.current);
          recorderRef.current = null;
          rec.discard();
          setArming(false);
          setRecording(false);
          setStatusText('浏览器未能正常录制，没有保存视频。请重试。');
        };
        armTimeout.current = window.setTimeout(abort, 8000);
        rec.start(() => {
          if (recorderRef.current !== rec) return;
          window.clearTimeout(armTimeout.current);
          setArming(false);
          setRecording(true);
          setStatusText('正在录制画布动画（目标 60 fps，实际帧率取决于浏览器）');
        }, abort);
      } catch (err) {
        window.clearTimeout(armTimeout.current);
        recorderRef.current = null;
        setArming(false);
        setStatusText(err instanceof Error ? err.message : String(err));
      }
    } else {
      const rec = recorderRef.current;
      recorderRef.current = null;
      setRecording(false);
      if (rec) {
        try {
          const blob = await rec.stop();
          downloadBlob(blob, `${plugin.meta.id}-recording.webm`);
          setStatusText(`WebM 动画录制已完成（${(blob.size / 1024).toFixed(1)} KB）`);
        } catch (err) {
          setStatusText(err instanceof Error ? err.message : '无法保存这次视频，未导出文件。');
        }
      }
    }
  };

  const recordButton = (
    <button
      type="button"
      data-testid="btn-toggle-webm-record"
      disabled={arming}
      aria-busy={arming}
      onClick={() => void handleToggleRecord()}
      className={`px-3 py-1.5 text-sm ${
        recording ? 'pf-sec-btn-danger' : 'pf-sec-btn-primary'
      }`}
    >
      {recording ? <Square className="w-4 h-4" /> : <Film className="w-4 h-4" />}
      <span>{arming ? '正在启动录制…' : recording ? '停止并下载 WebM' : '开始录制 WebM'}</span>
    </button>
  );

  return (
    <div
      data-testid="export-studio-drawer"
      className="pf-sec-backdrop fixed inset-0 z-40 flex items-center justify-center p-4"
    >
      <div
        className="pf-sec-modal-shell flex flex-col overflow-hidden"
      >
        <div className="pf-sec-header">
          <div className="pf-sec-title">
            <ImageIcon className="w-5 h-5" style={{ color: 'var(--pf-ref-amber)' }} />
            <span>试卷配图与多模态导出工坊（Export Studio）</span>
          </div>
          <button
            type="button"
            data-testid="btn-close-export-studio"
            onClick={onClose}
            className="pf-sec-btn p-1.5"
            aria-label="关闭导出工坊"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="pf-sec-toolbar">
          <button
            type="button"
            data-testid="tab-export-svg"
            onClick={() => setActiveTab('svg')}
            className={`pf-sec-tab ${activeTab === 'svg' ? 'pf-sec-tab-active-amber' : ''}`}
          >
            黑白试卷 SVG / 600DPI PNG
          </button>
          <button
            type="button"
            data-testid="tab-export-tikz"
            onClick={() => setActiveTab('tikz')}
            className={`pf-sec-tab ${activeTab === 'tikz' ? 'pf-sec-tab-active-amber' : ''}`}
          >
            LaTeX TikZ 代码
          </button>
          <button
            type="button"
            data-testid="tab-export-media"
            onClick={() => setActiveTab('media')}
            className={`pf-sec-tab ${activeTab === 'media' ? 'pf-sec-tab-active-amber' : ''}`}
          >
            WebM 录屏 / 频闪长图 / 切片 JSON
          </button>
          {statusText && (
            <span className="ml-auto text-xs font-semibold inline-flex items-center gap-1" style={{ color: 'var(--pf-ref-emerald)' }}>
              <Check className="w-3.5 h-3.5" />
              {statusText}
            </span>
          )}
        </div>

        <div className="p-4 overflow-y-auto flex-1 space-y-4">
          {activeTab === 'svg' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="btn-download-svg"
                  onClick={handleDownloadSvg}
                  className="pf-sec-btn-primary px-3 py-1.5 text-sm"
                >
                  <Download className="w-4 h-4" />
                  <span>下载黑白矢量 SVG</span>
                </button>
                <button
                  type="button"
                  data-testid="btn-download-png-600"
                  onClick={() => void handleDownloadPng(6)}
                  className="pf-sec-btn px-3 py-1.5 text-sm"
                >
                  <ImageIcon className="w-4 h-4" />
                  <span>下载 600 DPI PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyPng()}
                  className="pf-sec-btn px-3 py-1.5 text-sm"
                >
                  <Copy className="w-4 h-4" />
                  <span>复制 PNG 到 Word 剪贴板</span>
                </button>
              </div>
              <div
                data-testid="svg-preview-box"
                className="rounded-[10px] border bg-white p-3 flex items-center justify-center overflow-auto"
                style={{ borderColor: 'var(--pf-ref-border-strong)' }}
              >
                {/* Fit the complete intrinsic viewBox within the modal, without changing downloaded SVG bytes. */}
                <div
                  className="min-w-0 [&>svg]:block [&>svg]:w-full [&>svg]:h-auto"
                  style={{ width: `min(100%, ${55 * diagramIr.width / diagramIr.height}vh)` }}
                  dangerouslySetInnerHTML={{ __html: svgOutput }}
                />
              </div>
            </div>
          )}

          {activeTab === 'tikz' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="btn-copy-tikz"
                  onClick={() => void handleCopyTikz()}
                  className="pf-sec-btn-primary px-3 py-1.5 text-sm"
                >
                  <Copy className="w-4 h-4" />
                  <span>复制 TikZ 源码</span>
                </button>
                <button
                  type="button"
                  data-testid="btn-download-tikz"
                  onClick={handleDownloadTikz}
                  className="pf-sec-btn px-3 py-1.5 text-sm"
                >
                  <FileCode2 className="w-4 h-4" />
                  <span>下载 .tex 文件</span>
                </button>
              </div>
              <pre
                data-testid="tikz-code-preview"
                className="pf-sec-recessed pf-sec-mono p-3 text-xs overflow-auto max-h-96"
              >
                {tikzOutput}
              </pre>
            </div>
          )}

          {activeTab === 'media' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="pf-sec-card p-4 space-y-2.5">
                <div className="font-semibold text-sm flex items-center gap-1.5">
                  <Film className="w-4 h-4" style={{ color: 'var(--pf-ref-coral)' }} />
                  <span>60fps WebM 动画录屏</span>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--pf-ref-text-muted)' }}>
                  直接录制当前高 DPR 仿真画布输出透明无水印 WebM 视频，适合嵌入 PPT 公开课。
                </p>
                {recording && plugin.meta.id === 'em-capacitor-millikan' && params.oilDropEnabled === true ? (
                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                    {recordButton}
                    <OilRecordingTransport />
                  </div>
                ) : recordButton}
              </div>

              <div className="pf-sec-card p-4 space-y-2.5">
                <div className="font-semibold text-sm flex items-center gap-1.5">
                  <Camera className="w-4 h-4" style={{ color: 'var(--pf-ref-cyan)' }} />
                  <span>多帧频闪合成长图 & 切片预设 JSON</span>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--pf-ref-text-muted)' }}>
                  将已运行的多帧快照渐隐叠加生成白底频闪长图（当前已捕获 {snapshots.length} 帧），或导出切片预设文件。
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="btn-strobe-composite"
                    onClick={() => void handleStrobeComposite()}
                    className="pf-sec-btn-cyan px-3 py-1.5 text-sm"
                  >
                    <Camera className="w-4 h-4" />
                    <span>生成频闪长图 PNG</span>
                  </button>
                  <button
                    type="button"
                    data-testid="btn-export-preset-json"
                    onClick={handleExportPresetJson}
                    className="pf-sec-btn px-3 py-1.5 text-sm"
                  >
                    <Download className="w-4 h-4" />
                    <span>导出切片预设 JSON</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
