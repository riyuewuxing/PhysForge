import React, { useRef, useState } from 'react';
import { Excalidraw } from '@excalidraw/excalidraw';
import '@excalidraw/excalidraw/index.css';
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types';
import type { ClassroomTheme } from '../store/useClassroomStore.js';
import '../secondary-reference.css';

interface ExcalidrawOverlayProps {
  modelId: string;
  theme: ClassroomTheme;
  simCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  onClose: () => void;
}

export const ExcalidrawOverlay: React.FC<ExcalidrawOverlayProps> = ({
  modelId,
  theme,
  simCanvasRef,
  onClose
}) => {
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [exportStatus, setExportStatus] = useState<string>('');
  const editorRef = useRef<HTMLDivElement>(null);

  const handleExportMergedPng = async () => {
    const simCanvas = simCanvasRef.current;
    if (!api) return;
    if (!simCanvas) {
      setExportStatus('外部仿真暂不支持画布合成 PNG，请使用系统截图');
      return;
    }

    const merged = document.createElement('canvas');
    merged.width = simCanvas.width;
    merged.height = simCanvas.height;
    const mctx = merged.getContext('2d');
    if (!mctx) return;

    mctx.drawImage(simCanvas, 0, 0);

    // The board is a viewport overlay, not a tightly cropped drawing.
    // Excalidraw exportToCanvas uses the elements' own bounding box. Drawing
    // that output at (0,0) moves annotations away from the physical object.
    // Use its painted static layer (without selection handles/cursor/UI),
    // and map actual CSS rectangles to the simulation's backing pixels.
    if (api.getSceneElements().length > 0) {
      const layer = editorRef.current?.querySelector<HTMLCanvasElement>(
        'canvas.excalidraw__canvas.static'
      );
      const simRect = simCanvas.getBoundingClientRect();
      const layerRect = layer?.getBoundingClientRect();
      if (!layer || !layer.width || !layer.height || !layerRect ||
          simRect.width <= 0 || simRect.height <= 0 ||
          layerRect.width <= 0 || layerRect.height <= 0) {
        setExportStatus('批注图层尚未就绪，请重试');
        return;
      }
      const sx = merged.width / simRect.width;
      const sy = merged.height / simRect.height;
      mctx.save();
      // Dark-mode Excalidraw transforms its painted canvas via a CSS filter.
      // Apply the same appearance in the exported raster, not the editor UI.
      mctx.filter = getComputedStyle(layer).filter;
      mctx.drawImage(layer,
        (layerRect.left - simRect.left) * sx,
        (layerRect.top - simRect.top) * sy,
        layerRect.width * sx, layerRect.height * sy);
      mctx.restore();
    }

    const dataUrl = merged.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = `physforge-${modelId}-annotated.png`;
    link.href = dataUrl;
    link.click();
    setExportStatus(`已合成导出 (${merged.width}x${merged.height})`);
  };

  return (
    <div
      data-testid="excalidraw-overlay"
      className="pf-excalidraw-transparent absolute inset-0 z-30 flex flex-col"
    >
      {/* 批注层顶部控制条 */}
      <div className="pf-sec-annotation-bar flex flex-wrap items-center justify-between gap-2 px-3 py-2">
        <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--pf-ref-amber)' }}>
          <span>透明课堂板书批注层（离线资源）</span>
          {exportStatus && (
            <span data-testid="png-export-status" className="text-xs" style={{ color: 'var(--pf-ref-emerald)' }}>
              {exportStatus}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              // resetScene restores the library's opaque default background.
              // Clear only elements while keeping the board's transparent
              // viewport and current zoom/pan/tool state.
              api?.updateScene({ elements: [], appState: { viewBackgroundColor: 'transparent' } });
              setExportStatus('');
            }}
            disabled={!api}
            className="pf-touch-target pf-sec-btn px-3 py-1.5 text-sm"
          >
            清空板书
          </button>
          <button
            type="button"
            data-testid="export-annotated-png"
            disabled={!api}
            onClick={() => void handleExportMergedPng()}
            className="pf-touch-target pf-sec-btn-cyan px-3 py-1.5 text-sm"
          >
            合成导出 PNG
          </button>
          <button
            type="button"
            onClick={onClose}
            className="pf-touch-target pf-sec-btn-amber px-3 py-1.5 text-sm"
          >
            退出板书
          </button>
        </div>
      </div>

      {/* 透明 Excalidraw 覆盖区 */}
      <div ref={editorRef} className="flex-1 min-h-0 relative">
        <Excalidraw
          excalidrawAPI={(exApi) => setApi(exApi)}
          theme={theme === 'chalkboard' ? 'dark' : 'light'}
          langCode="zh-CN"
          initialData={{
            appState: {
              viewBackgroundColor: 'transparent',
              currentItemStrokeColor: '#fbbf24',
              currentItemStrokeWidth: 2
            }
          }}
        />
      </div>
    </div>
  );
};
