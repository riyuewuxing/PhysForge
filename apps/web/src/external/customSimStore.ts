import type { EducationStage, PhysicsDomain } from './types.js';

export interface CustomSimEntry {
  readonly id: string;
  readonly title: string;
  readonly kind: 'url' | 'local-html';
  readonly url: string;
  readonly stage: EducationStage;
  readonly domain: PhysicsDomain;
  readonly addedAt: string;
  readonly fileName?: string;
}

const CUSTOM_SIMS_KEY = 'physforge:v5:custom-sims';
const FAVORITES_KEY = 'physforge:v5:favorites';
const RECENT_KEY = 'physforge:v5:recent-sims';
const MAX_RECENT = 24;

// In-memory Blob URLs for dragged-in local .html single-file simulations (zero quota overflow)
const blobUrlsById = new Map<string, string>();

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode restriction
  }
}

export function validateCustomSimUrl(raw: string): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, error: '请输入有效的 HTTPS 仿真链接或 GeoGebra 材料链接。' };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: '链接格式无效，请以 https:// 开头。' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: '出于浏览器安全与沙箱策略，仅支持 https:// 协议链接。' };
  }
  if (/\.jar$|\.class$|\/java\//i.test(parsed.pathname)) {
    return { ok: false, error: '不支持已淘汰的 Java Applet 链接。' };
  }
  // Normalize GeoGebra material link automatically into embed iframe URL
  const ggbMatch = parsed.hostname.includes('geogebra.org')
    ? parsed.pathname.match(/\/m\/([a-zA-Z0-9]+)/)
    : null;
  if (ggbMatch) {
    const id = encodeURIComponent(ggbMatch[1]!);
    return {
      ok: true,
      url: `https://www.geogebra.org/material/iframe/id/${id}/width/1280/height/720/border/888888/smb/false/stb/true/stbh/false/ai/false/asb/false/sri/true/rc/false/ld/false/sdz/true/ctl/false`,
    };
  }
  return { ok: true, url: parsed.toString() };
}

export function listCustomSims(): CustomSimEntry[] {
  const raw = safeReadJson<CustomSimEntry[]>(CUSTOM_SIMS_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item.id === 'string' && typeof item.title === 'string')
    .map((item) => {
      if (item.kind === 'local-html') {
        const activeBlob = blobUrlsById.get(item.id);
        return activeBlob ? { ...item, url: activeBlob } : item;
      }
      return item;
    });
}

export function getCustomSimById(id: string): CustomSimEntry | undefined {
  return listCustomSims().find((item) => item.id === id);
}

export function addCustomUrlSim(input: {
  title: string;
  url: string;
  stage: EducationStage;
  domain: PhysicsDomain;
}): { ok: true; entry: CustomSimEntry } | { ok: false; error: string } {
  const title = input.title.trim();
  if (title.length < 1) return { ok: false, error: '请填写仿真名称。' };
  const check = validateCustomSimUrl(input.url);
  if (!check.ok) return check;
  const entry: CustomSimEntry = {
    id: `ext:custom:url-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    kind: 'url',
    url: check.url,
    stage: input.stage,
    domain: input.domain,
    addedAt: new Date().toISOString(),
  };
  const next = [entry, ...listCustomSims().filter((x) => x.kind === 'url')];
  safeWriteJson(CUSTOM_SIMS_KEY, next);
  return { ok: true, entry };
}

export function addLocalHtmlCustomSim(input: {
  title: string;
  htmlContent: string;
  fileName: string;
  stage: EducationStage;
  domain: PhysicsDomain;
}): CustomSimEntry {
  const id = `ext:custom:local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const blob = new Blob([input.htmlContent], { type: 'text/html;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  blobUrlsById.set(id, blobUrl);
  const entry: CustomSimEntry = {
    id,
    title: input.title.trim() || input.fileName.replace(/\.html?$/i, '') || '本地仿真文件',
    kind: 'local-html',
    url: blobUrl,
    stage: input.stage,
    domain: input.domain,
    addedAt: new Date().toISOString(),
    fileName: input.fileName,
  };
  // Local blob URLs live in memory during the current session (avoids localStorage 5MB limit)
  const stored = safeReadJson<CustomSimEntry[]>(CUSTOM_SIMS_KEY, []);
  const next = [entry, ...stored.filter((x) => x.id !== id)];
  safeWriteJson(CUSTOM_SIMS_KEY, next.filter((x) => x.kind === 'url'));
  // Track in memory map so listCustomSims returns live local sims immediately
  sessionLocalSims.unshift(entry);
  return entry;
}

const sessionLocalSims: CustomSimEntry[] = [];

export function listAllCustomSims(): CustomSimEntry[] {
  const persistedRaw = safeReadJson<unknown>(CUSTOM_SIMS_KEY, []);
  const persistedUrls = Array.isArray(persistedRaw)
    ? persistedRaw.filter((x): x is CustomSimEntry => {
        if (!x || typeof x !== 'object') return false;
        const item = x as Record<string, unknown>;
        return (
          item.kind === 'url' &&
          typeof item.id === 'string' &&
          typeof item.title === 'string' &&
          typeof item.url === 'string' &&
          typeof item.stage === 'string' &&
          typeof item.domain === 'string'
        );
      })
    : [];
  const seen = new Set<string>();
  const deduped: CustomSimEntry[] = [];
  for (const item of [...sessionLocalSims, ...persistedUrls]) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    deduped.push(item);
  }
  return deduped;
}

export function removeCustomSim(id: string): void {
  const blobUrl = blobUrlsById.get(id);
  if (blobUrl) {
    try {
      URL.revokeObjectURL(blobUrl);
    } catch {
      // ignore
    }
    blobUrlsById.delete(id);
  }
  const idx = sessionLocalSims.findIndex((x) => x.id === id);
  if (idx >= 0) sessionLocalSims.splice(idx, 1);
  const persisted = safeReadJson<CustomSimEntry[]>(CUSTOM_SIMS_KEY, []).filter((x) => x.id !== id);
  safeWriteJson(CUSTOM_SIMS_KEY, persisted);
}

// === Favorites (starred IDs) ===
export function getFavoriteSimIds(): Set<string> {
  const raw = safeReadJson<string[]>(FAVORITES_KEY, []);
  return new Set(Array.isArray(raw) ? raw.filter((s) => typeof s === 'string') : []);
}

export function toggleFavoriteSimId(id: string): Set<string> {
  const set = getFavoriteSimIds();
  if (set.has(id)) set.delete(id);
  else set.add(id);
  safeWriteJson(FAVORITES_KEY, [...set]);
  return set;
}

// === Recent opened IDs ===
export function getRecentSimIds(): string[] {
  const raw = safeReadJson<string[]>(RECENT_KEY, []);
  return Array.isArray(raw) ? raw.filter((s) => typeof s === 'string') : [];
}

export function recordRecentSimId(id: string): string[] {
  const prev = getRecentSimIds().filter((x) => x !== id);
  const next = [id, ...prev].slice(0, MAX_RECENT);
  safeWriteJson(RECENT_KEY, next);
  return next;
}
