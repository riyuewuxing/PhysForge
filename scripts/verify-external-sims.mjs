// V5 external simulations static integrity + live HTTP 200 & iframe header probe.
// Uses system proxy (e.g., http://127.0.0.1:7890) when available.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');
const OUT_DIR = path.resolve(ROOT, 'artifacts/v5-verify');
fs.mkdirSync(OUT_DIR, { recursive: true });

function detectProxy() {
  if (process.env.HTTPS_PROXY || process.env.https_proxy) {
    return (process.env.HTTPS_PROXY || process.env.https_proxy).trim();
  }
  if (process.env.HTTP_PROXY || process.env.http_proxy) {
    return (process.env.HTTP_PROXY || process.env.http_proxy).trim();
  }
  if (process.platform === 'win32') {
    try {
      const out = execFileSync(
        'reg',
        ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'],
        { encoding: 'utf8' }
      );
      const enabled = /ProxyEnable\s+REG_DWORD\s+0x1/i.test(out);
      const server = out.match(/ProxyServer\s+REG_SZ\s+(\S+)/i)?.[1];
      if (enabled && server) {
        return server.startsWith('http') ? server : `http://${server}`;
      }
    } catch {
      // no registry proxy
    }
  }
  return '';
}

function loadUrlsFromSource() {
  const files = [
    ['phet', 'apps/web/src/external/phetCatalog.ts'],
    ['ray-optics', 'apps/web/src/external/rayOpticsCatalog.ts'],
    ['falstad', 'apps/web/src/external/falstadCatalog.ts'],
    ['myphysicslab', 'apps/web/src/external/myPhysicsLabCatalog.ts'],
  ];
  const entries = [];
  for (const [source, rel] of files) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    if (source === 'phet') {
      const ids = [...src.matchAll(/^\s{4}id:\s*'([a-z0-9-]+)'/gm)].map((m) => m[1]);
      for (const id of ids) {
        entries.push({
          source,
          id: `ext:phet:${id}`,
          url: `https://phet.colorado.edu/sims/html/${id}/latest/${id}_zh_CN.html`,
        });
      }
    } else if (source === 'myphysicslab') {
      const matches = [...src.matchAll(/slug:\s*'([^']+)',\s*path:\s*'([^']+)'/g)];
      for (const m of matches) {
        entries.push({
          source,
          id: `ext:myphysicslab:${m[1]}`,
          url: `https://www.myphysicslab.com/${m[2]}`,
        });
      }
    } else if (source === 'ray-optics') {
      entries.push({
        source,
        id: 'ext:ray-optics:sandbox',
        url: 'https://phydemo.app/ray-optics/simulator/?zh-CN',
      });
      const matches = [...src.matchAll(/roScene\('([^']+)'\)/g)];
      for (const m of matches) {
        entries.push({
          source,
          id: `ext:ray-optics:${m[1]}`,
          url: `https://phydemo.app/ray-optics/cn/gallery/${m[1]}`,
        });
      }
    } else if (source === 'falstad') {
      const cjsBase = src.match(/const CJS_BASE = '(https:\/\/[^']+)'/)?.[1];
      const directUrls = [...src.matchAll(/url:\s*'(https:\/\/[^']+)'/g)].map((m) => m[1]);
      const cjsPresets = [...src.matchAll(/cjs\('([^']+)'\)/g)].map(
        (m) => `https://www.falstad.com/circuit/circuitjs.html?startCircuit=${m[1]}`
      );
      const unique = [...new Set([...(cjsBase ? [cjsBase] : []), ...directUrls, ...cjsPresets])];
      unique.forEach((url, idx) => {
        entries.push({ source, id: `ext:falstad:#${idx + 1}`, url });
      });
    }
  }
  return entries;
}

function probeUrl(url, proxy) {
  const headArgs = ['-sIL', '--max-time', '15'];
  if (proxy) headArgs.push('-x', proxy);
  headArgs.push(url);
  try {
    const raw = execFileSync('curl.exe', headArgs, { encoding: 'utf8', maxBuffer: 1024 * 1024 });
    const statusLines = [...raw.matchAll(/^HTTP\/[\d.]+\s+(\d{3})/gim)].map((m) => Number(m[1]));
    const finalStatus = statusLines[statusLines.length - 1] ?? 0;
    const xfo = raw.match(/^x-frame-options:\s*(.+)$/gim)?.pop()?.trim() ?? '';
    const csp = raw.match(/^content-security-policy:\s*(.+)$/gim)?.pop()?.trim() ?? '';
    const frameBlocked =
      /deny|sameorigin/i.test(xfo) ||
      (/frame-ancestors/i.test(csp) && !/frame-ancestors[^;]*\*/i.test(csp));
    if (finalStatus >= 200 && finalStatus < 400 && !frameBlocked) {
      return { ok: true, status: finalStatus, xfo, frameBlocked };
    }
    if (finalStatus !== 405 && finalStatus !== 0) {
      return { ok: false, status: finalStatus, xfo, frameBlocked };
    }
  } catch {
    // Retry once with GET (some CDN edges throttle HEAD)
  }
  const getArgs = ['-sL', '--max-time', '25', '-o', process.platform === 'win32' ? 'NUL' : '/dev/null', '-w', '%{http_code}'];
  if (proxy) getArgs.push('-x', proxy);
  getArgs.push(url);
  try {
    const code = Number(execFileSync('curl.exe', getArgs, { encoding: 'utf8' }).trim()) || 0;
    return { ok: code >= 200 && code < 400, status: code, xfo: '', frameBlocked: false };
  } catch (err) {
    return { ok: false, status: 0, error: err instanceof Error ? err.message : String(err), frameBlocked: false };
  }
}

const proxy = detectProxy();
const checkAll = process.env.PF_EXT_PROBE_ALL === '1';
const allEntries = loadUrlsFromSource();

console.log(`Loaded ${allEntries.length} external URLs. Proxy: ${proxy || '(direct)'}`);

// Static checks (IDs unique, no Java Applets, HTTPS only)
const staticErrors = [];
const seenIds = new Set();
const forbiddenApplet = /(-java\/|\.jar\b|\.class\b|\/e-[a-z0-9-]+\.html|\/java\/)/i;
for (const e of allEntries) {
  if (seenIds.has(e.id)) staticErrors.push(`Duplicate id: ${e.id}`);
  seenIds.add(e.id);
  if (!e.url.startsWith('https://')) staticErrors.push(`Non-HTTPS URL: ${e.id} -> ${e.url}`);
  if (forbiddenApplet.test(e.url)) staticErrors.push(`Forbidden Java Applet URL: ${e.id} -> ${e.url}`);
}

// Verify override map exact count
const overrideSrc = fs.readFileSync(path.join(ROOT, 'apps/web/src/external/nativeOverrideMap.ts'), 'utf8');
const overrideCount = [...overrideSrc.matchAll(/nativeId:\s*'([^']+)'/g)].length;
if (overrideCount !== 33) {
  staticErrors.push(`Expected 33 override records, found ${overrideCount}`);
}

// Select URLs to live-probe (default: comprehensive sample across all 4 sources + key overrides; PF_EXT_PROBE_ALL=1 probes all)
const targets = checkAll
  ? allEntries
  : [
      ...allEntries.filter((e) => e.source === 'phet').slice(0, 6),
      ...allEntries.filter((e) => e.source === 'phet' && /faradays-electromagnetic-lab|charges-and-fields|collision-lab|keplers-laws|blackbody-spectrum|rutherford-scattering/.test(e.id)),
      ...allEntries.filter((e) => e.source === 'ray-optics').slice(0, 8),
      ...allEntries.filter((e) => e.source === 'falstad'),
      ...allEntries.filter((e) => e.source === 'myphysicslab').slice(0, 6),
      ...allEntries.filter((e) => e.source === 'myphysicslab' && /engine2D-collision|pendulum-double-pendulum|roller-rigid-body-roller|roller-roller-single/.test(e.id)),
    ].filter((e, i, arr) => arr.findIndex((x) => x.url === e.url) === i);

const probeResults = [];
let failures = 0;
for (const entry of targets) {
  const res = probeUrl(entry.url, proxy);
  probeResults.push({ ...entry, ...res });
  if (!res.ok) {
    failures += 1;
    console.log(`FAIL | ${res.status} | blocked=${res.frameBlocked} | ${entry.id} | ${entry.url}`);
  } else {
    console.log(`OK   | ${res.status} | ${entry.id}`);
  }
}

const report = {
  timestamp: new Date().toISOString(),
  proxy: proxy || 'direct',
  mode: checkAll ? 'all' : 'representative-sample',
  totalCatalogUrls: allEntries.length,
  overrideCount,
  staticErrors,
  probedCount: probeResults.length,
  failures,
  results: probeResults,
};

fs.writeFileSync(path.join(OUT_DIR, 'external-url-report.json'), JSON.stringify(report, null, 2) + '\n');
console.log(`\nSummary: total=${allEntries.length}, overrides=${overrideCount}, probed=${probeResults.length}, failures=${failures}, staticErrors=${staticErrors.length}`);

if (staticErrors.length > 0 || failures > 0) {
  if (staticErrors.length) console.error('Static errors:', staticErrors);
  process.exitCode = 1;
}
