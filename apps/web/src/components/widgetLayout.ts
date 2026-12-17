export type WidgetId =
  | 'topbar-transport'
  | 'right-control-panel'
  | 'floating-scope-dock'
  | 'stage-tool-dock'
  | 'fullscreen-formula'
  | 'fullscreen-controls'
  | 'model-guide-modal';

export interface WidgetTransform {
  readonly dx: number;
  readonly dy: number;
  readonly scale: number;
}

export const DEFAULT_WIDGET_TRANSFORM: WidgetTransform = {
  dx: 0,
  dy: 0,
  scale: 1,
};

export const WIDGET_MIN_SCALE = 0.55;
export const WIDGET_MAX_SCALE = 1.85;

const STORAGE_KEY = 'pf-widget-layout-v1';

export type WidgetLayoutMap = Partial<Record<WidgetId, WidgetTransform>>;

type Listener = () => void;
const listeners = new Set<Listener>();
let cache: WidgetLayoutMap | null = null;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function sanitizeTransform(raw: unknown): WidgetTransform | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;
  const dx = typeof candidate.dx === 'number' && Number.isFinite(candidate.dx) ? clamp(candidate.dx, -4000, 4000) : 0;
  const dy = typeof candidate.dy === 'number' && Number.isFinite(candidate.dy) ? clamp(candidate.dy, -4000, 4000) : 0;
  const scale = typeof candidate.scale === 'number' && Number.isFinite(candidate.scale)
    ? clamp(Math.round(candidate.scale * 100) / 100, WIDGET_MIN_SCALE, WIDGET_MAX_SCALE)
    : 1;
  if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(scale - 1) < 0.01) return null;
  return { dx: Math.round(dx), dy: Math.round(dy), scale };
}

function loadLayout(): WidgetLayoutMap {
  if (cache) return cache;
  cache = {};
  try {
    if (typeof window === 'undefined' || !window.localStorage) return cache;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return cache;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return cache;
    for (const [key, val] of Object.entries(parsed)) {
      const clean = sanitizeTransform(val);
      if (clean) cache[key as WidgetId] = clean;
    }
  } catch {
    cache = {};
  }
  return cache;
}

function saveLayout(next: WidgetLayoutMap): void {
  cache = next;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (Object.keys(next).length === 0) {
        window.localStorage.removeItem(STORAGE_KEY);
      } else {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      }
    }
  } catch {
    // Ignore storage quota or private browsing errors.
  }
  for (const listener of listeners) listener();
}

export function getWidgetTransform(id: WidgetId): WidgetTransform {
  return loadLayout()[id] ?? DEFAULT_WIDGET_TRANSFORM;
}

export function isWidgetModified(t: WidgetTransform): boolean {
  return Math.abs(t.dx) >= 0.5 || Math.abs(t.dy) >= 0.5 || Math.abs(t.scale - 1) >= 0.01;
}

export function setWidgetTransform(id: WidgetId, next: WidgetTransform): void {
  const current = { ...loadLayout() };
  const clean = sanitizeTransform(next);
  if (clean) {
    current[id] = clean;
  } else {
    delete current[id];
  }
  saveLayout(current);
}

export function resetWidgetTransform(id: WidgetId): void {
  const current = loadLayout();
  if (!(id in current)) return;
  const next = { ...current };
  delete next[id];
  saveLayout(next);
}

export function subscribeWidgetLayout(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
