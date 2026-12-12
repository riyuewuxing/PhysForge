import React, { useMemo, useRef, useState } from 'react';
import { Camera, Check, Copy, Download, FileCode2, Film, Image as ImageIcon, Square, X } from 'lucide-react';
import type { AnySimulationPlugin } from '@physforge/simulations/registry';
import type { ParamRecord, Viewport } from '@physforge/sim-sdk';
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
  const recorderRef = useRef<CanvasRecorderController | null>(null);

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
    // The detached composite always has a white paper background, even
    // when the live classroom uses chalk. Ask the renderer for paper ink.
    const vp: Viewport = {
      width: 960, height: 560, dpr: 1, scale: 1, offsetX: 0, offsetY: 0, theme: 'projector'
    };
    const blob = await renderStrobeCompositePng(
      vp.width,
      vp.height,
      sampled,
      (ctx, frame) => {
        plugin.renderCanvas(ctx, frame.state, params, vp, layerSet);
      },
      '#ffffff'
    );
    downloadBlob(blob, `${plugin.meta.id}-strobe.png`);
    setStatusText(`已合成 ${sampled.length} 帧频闪长图 PNG（${(blob.size / 1024).toFixed(1)} KB）`);
  };

  const handleToggleRecord = async () => {
    if (!recording) {
      const canvas = simCanvasRef.current;
      if (!canvas) {
        setStatusText('当前处于非 2D Canvas 视图，请切换回 2D 主画布后录制。');
        return;
      }
      try {
        const rec = createCanvasWebmRecorder(canvas, 60);
        recorderRef.current = rec;
        rec.start();
        setRecording(true);
        setStatusText(`正在 60fps 录制画布动画 (${rec.mimeType})...`);
      } catch (err) {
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
      onClick={() => void handleToggleRecord()}
      className={`px-3 py-1.5 text-sm ${
        recording ? 'pf-sec-btn-danger' : 'pf-sec-btn-primary'
      }`}
    >
      {recording ? <Square className="w-4 h-4" /> : <Film className="w-4 h-4" />}
      <span>{recording ? '停止并下载 WebM' : '开始录制 WebM'}</span>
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
