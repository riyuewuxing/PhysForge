import React, { useCallback, useRef, useSyncExternalStore } from 'react';
import { GripHorizontal, RotateCcw } from 'lucide-react';
import {
  WIDGET_MAX_SCALE,
  WIDGET_MIN_SCALE,
  getWidgetTransform,
  isWidgetModified,
  resetWidgetTransform,
  setWidgetTransform,
  subscribeWidgetLayout,
  type WidgetId,
  type WidgetTransform,
} from './widgetLayout.js';

export type ResizeCorner = 'se' | 'sw' | 'ne' | 'nw';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function useWidgetTransform(
  id: WidgetId,
  transformOrigin: string = 'center'
): {
  transform: WidgetTransform;
  modified: boolean;
  style: React.CSSProperties;
  reset: () => void;
} {
  const subscribe = useCallback((cb: () => void) => subscribeWidgetLayout(cb), []);
  const getSnapshot = useCallback(() => getWidgetTransform(id), [id]);
  const transform = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const modified = isWidgetModified(transform);
  const reset = useCallback(() => resetWidgetTransform(id), [id]);

  // Preserve default layout with zero inline overrides so reference geometry checks remain untouched.
  // Use CSS transform (translate + scale) so vw/vh reference-unit widgets scale accurately while
  // keeping Tailwind v4's independent CSS `translate: -50%` centering intact.
  const style: React.CSSProperties = modified
    ? {
        transform: `translate(${transform.dx}px, ${transform.dy}px) scale(${transform.scale})`,
        transformOrigin,
      }
    : {};

  return { transform, modified, style, reset };
}

interface WidgetControlsProps {
  id: WidgetId;
  label: string;
  corner?: ResizeCorner;
  movePosition?: 'top-center' | 'top-left' | 'left-center';
  /** Set true when transformOrigin is centered so edge drags track the pointer 1:1. */
  centeredOrigin?: boolean;
  targetRef: React.RefObject<HTMLElement | null>;
}

/**
 * Lightweight drag-to-move and corner drag-to-resize handles attached inside a floating widget.
 * Mounted as the last child of its container so CSS `:first-child` selectors stay unaffected.
 */
export const WidgetControls: React.FC<WidgetControlsProps> = ({
  id,
  label,
  corner = 'se',
  movePosition = 'top-center',
  centeredOrigin = false,
  targetRef,
}) => {
  const { transform, modified, reset } = useWidgetTransform(id);
  const dragStateRef = useRef<{
    kind: 'move' | 'resize';
    pointerId: number;
    startX: number;
    startY: number;
    originDx: number;
    originDy: number;
    originScale: number;
    baseWidth: number;
    baseHeight: number;
    minRawDx: number;
    maxRawDx: number;
    minRawDy: number;
    maxRawDy: number;
  } | null>(null);

  const onMoveDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const cur = getWidgetTransform(id);
    const rect = targetRef.current?.getBoundingClientRect();
    const pad = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let minRawDx = -Math.max(240, vw - 60);
    let maxRawDx = Math.max(240, vw - 60);
    let minRawDy = -Math.max(180, vh - 60);
    let maxRawDy = Math.max(180, vh - 60);
    if (rect && rect.width > 0 && rect.height > 0) {
      let minTop = pad;
      if (id !== 'topbar-transport' && id !== 'model-guide-modal') {
        const topbar = document.querySelector<HTMLElement>('[data-testid="topbar"]');
        const tbRect = topbar?.getBoundingClientRect();
        if (tbRect && tbRect.height > 0 && tbRect.bottom > 0 && tbRect.bottom < vh * 0.4) {
          minTop = Math.max(minTop, tbRect.bottom + 4);
        }
      }
      if (rect.width <= vw - pad * 2) {
        minRawDx = pad - rect.left;
        maxRawDx = vw - pad - rect.right;
      } else {
        minRawDx = pad - rect.right + 80;
        maxRawDx = vw - pad - rect.left - 80;
      }
      if (rect.height <= vh - minTop - pad) {
        minRawDy = minTop - rect.top;
        maxRawDy = vh - pad - rect.bottom;
      } else {
        minRawDy = minTop - rect.top;
        maxRawDy = vh - 80 - rect.top;
      }
    }
    dragStateRef.current = {
      kind: 'move',
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originDx: cur.dx,
      originDy: cur.dy,
      originScale: cur.scale,
      baseWidth: 0,
      baseHeight: 0,
      minRawDx,
      maxRawDx,
      minRawDy,
      maxRawDy,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onResizeDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const cur = getWidgetTransform(id);
    const rect = targetRef.current?.getBoundingClientRect();
    const baseWidth = rect && rect.width > 0 ? Math.max(80, rect.width / cur.scale) : 240;
    const baseHeight = rect && rect.height > 0 ? Math.max(40, rect.height / cur.scale) : 160;
    dragStateRef.current = {
      kind: 'resize',
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originDx: cur.dx,
      originDy: cur.dy,
      originScale: cur.scale,
      baseWidth,
      baseHeight,
      minRawDx: 0,
      maxRawDx: 0,
      minRawDy: 0,
      maxRawDy: 0,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    const rawDx = event.clientX - drag.startX;
    const rawDy = event.clientY - drag.startY;
    if (drag.kind === 'move') {
      const clampedDx = clamp(rawDx, drag.minRawDx, drag.maxRawDx);
      const clampedDy = clamp(rawDy, drag.minRawDy, drag.maxRawDy);
      setWidgetTransform(id, {
        dx: drag.originDx + clampedDx,
        dy: drag.originDy + clampedDy,
        scale: drag.originScale,
      });
      return;
    }

    const dirX = corner === 'se' || corner === 'ne' ? 1 : -1;
    const dirY = corner === 'se' || corner === 'sw' ? 1 : -1;
    const factor = centeredOrigin ? 2 : 1;
    const deltaW = dirX * rawDx * factor;
    const deltaH = dirY * rawDy * factor;
    const scaleX = (drag.baseWidth * drag.originScale + deltaW) / drag.baseWidth;
    const scaleY = (drag.baseHeight * drag.originScale + deltaH) / drag.baseHeight;
    // Choose the dominant drag axis so dragging diagonally or horizontally/vertically feels immediate.
    const nextScale = Math.abs(rawDx) / drag.baseWidth >= Math.abs(rawDy) / drag.baseHeight ? scaleX : scaleY;
    setWidgetTransform(id, {
      dx: drag.originDx,
      dy: drag.originDy,
      scale: clamp(Math.round(nextScale * 100) / 100, WIDGET_MIN_SCALE, WIDGET_MAX_SCALE),
    });
  };

  const onPointerUp = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragStateRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const moveCls =
    movePosition === 'left-center'
      ? 'pf-wg-move pf-wg-move-left'
      : movePosition === 'top-left'
        ? 'pf-wg-move pf-wg-move-tl'
        : 'pf-wg-move pf-wg-move-top';

  const resizeCls = `pf-wg-resize pf-wg-resize-${corner}`;

  return (
    <span className="pf-wg-layer" data-pf-wg-layer={id}>
      <button
        type="button"
        data-testid={`widget-move-${id}`}
        aria-label={`拖动移动${label}（双击复位）`}
        title={`按住拖动移动${label} · 双击复位位置与大小`}
        onPointerDown={onMoveDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={(event) => {
          event.stopPropagation();
          reset();
        }}
        className={moveCls}
      >
        <GripHorizontal className="pf-wg-icon" aria-hidden="true" />
      </button>

      {modified && (
        <button
          type="button"
          data-testid={`widget-reset-${id}`}
          aria-label={`复位${label}位置与缩放`}
          title={`${Math.round(transform.scale * 100)}% · 点击复位${label}`}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            reset();
          }}
          className={`pf-wg-reset ${movePosition === 'left-center' ? 'pf-wg-reset-left' : 'pf-wg-reset-top'}`}
        >
          <RotateCcw className="pf-wg-reset-icon" aria-hidden="true" />
          <span>{Math.round(transform.scale * 100)}%</span>
        </button>
      )}

      <button
        type="button"
        data-testid={`widget-resize-${id}`}
        aria-label={`拖动放大或缩小${label}（双击复位）`}
        title={`按住拖动放大/缩小${label}（${Math.round(transform.scale * 100)}%）· 双击复位`}
        onPointerDown={onResizeDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={(event) => {
          event.stopPropagation();
          reset();
        }}
        className={resizeCls}
      />
    </span>
  );
};
