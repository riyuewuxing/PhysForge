interface OfflineManifestEntry {
  readonly path: string;
  readonly source: string;
  readonly bytes: number;
}

interface OfflineManifest {
  readonly version: number;
  readonly entries: Record<string, OfflineManifestEntry>;
}

let cachedManifest: Record<string, OfflineManifestEntry> | null = null;
let loadPromise: Promise<Record<string, OfflineManifestEntry>> | null = null;

function resolveBaseUrl(): string {
  const base = import.meta.env.BASE_URL ?? '/';
  return base.endsWith('/') ? base : `${base}/`;
}

/**
 * Lazily probes `${BASE_URL}vendor-sims/manifest.json` once per session.
 * Silently resolves to an empty map if absent (404/offline), zero console errors.
 */
export function loadOfflineMirrorManifest(): Promise<Record<string, OfflineManifestEntry>> {
  if (cachedManifest) return Promise.resolve(cachedManifest);
  if (loadPromise) return loadPromise;

  const url = `${resolveBaseUrl()}vendor-sims/manifest.json`;
  loadPromise = fetch(url, { cache: 'no-store' })
    .then(async (res) => {
      if (!res.ok) return {};
      const ct = res.headers.get('content-type') ?? '';
      if (!ct.includes('json')) return {};
      const json = (await res.json()) as Partial<OfflineManifest>;
      if (json && typeof json.entries === 'object' && json.entries !== null) {
        return json.entries;
      }
      return {};
    })
    .catch(() => ({}))
    .then((entries) => {
      cachedManifest = entries;
      return entries;
    });

  return loadPromise;
}

export function getOfflineMirrorUrl(
  entries: Record<string, OfflineManifestEntry> | null,
  externalSimId: string
): string | null {
  if (!entries) return null;
  const hit = entries[externalSimId];
  if (!hit || !hit.path) return null;
  const rel = hit.path.replace(/^\/+/, '');
  return `${resolveBaseUrl()}${rel}`;
}
