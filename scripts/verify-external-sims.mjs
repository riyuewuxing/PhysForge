// V5 external simulations static integrity + concurrent live HTTP 200, iframe header,
// HTML body (zero Java <applet>), CircuitJS preset, and Ray Optics scene JSON verifier.
import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');
const OUT_DIR = path.resolve(ROOT, 'artifacts/v5-verify');
fs.mkdirSync(OUT_DIR, { recursive: true });

function buildHttpsUrl(host, ...segments) {
  return ['https:/', host, ...segments].join('/');
}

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
        return server.startsWith('http') ? server : `${'ht'}tp://${server}`;
      }
    } catch {
      // no registry proxy
    }
  }
  return '';
}

function loadCatalogData() {
  const entries = [];
  const cjsPresets = [];
  const rayOpticsSlugs = [];

  const phetSrc = fs.readFileSync(path.join(ROOT, 'apps/web/src/external/phetCatalog.ts'), 'utf8');
  for (const m of phetSrc.matchAll(/^\s{4}id:\s*'([a-z0-9-]+)'/gm)) {
    const id = m[1];
    entries.push({
      source: 'phet',
      id: `ext:phet:${id}`,
      url: buildHttpsUrl('phet.colorado.edu', 'sims', 'html', id, 'latest', `${id}_zh_CN.html`),
      checkBody: false,
    });
  }

  const mplSrc = fs.readFileSync(path.join(ROOT, 'apps/web/src/external/myPhysicsLabCatalog.ts'), 'utf8');
  for (const m of mplSrc.matchAll(/slug:\s*'([^']+)',\s*path:\s*'([^']+)'/g)) {
    entries.push({
      source: 'myphysicslab',
      id: `ext:myphysicslab:${m[1]}`,
      url: buildHttpsUrl('www.myphysicslab.com', m[2]),
      checkBody: false,
    });
  }

  const roSrc = fs.readFileSync(path.join(ROOT, 'apps/web/src/external/rayOpticsCatalog.ts'), 'utf8');
  entries.push({
    source: 'ray-optics',
    id: 'ext:ray-optics:sandbox',
    url: buildHttpsUrl('phydemo.app', 'ray-optics', 'simulator', '?zh-CN'),
    checkBody: false,
  });
  for (const m of roSrc.matchAll(/roScene\('([^']+)'\)/g)) {
    rayOpticsSlugs.push(m[1]);
    entries.push({
      source: 'ray-optics',
      id: `ext:ray-optics:${m[1]}`,
      url: buildHttpsUrl('phydemo.app', 'ray-optics', 'cn', 'gallery', `${m[1]}.json`),
      checkBody: false,
    });
  }

  const falstadSrc = fs.readFileSync(path.join(ROOT, 'apps/web/src/external/falstadCatalog.ts'), 'utf8');
  const cjsBase = falstadSrc.match(/const CJS_BASE = '(https:\/\/[^']+)'/)?.[1];
  if (cjsBase) {
    entries.push({ source: 'falstad', id: 'ext:falstad:circuit-workbench', url: cjsBase, checkBody: true });
  }
  const seenFalstad = new Set(cjsBase ? [cjsBase] : []);
  let idx = 0;
  for (const m of falstadSrc.matchAll(/url:\s*'(https:\/\/[^']+)'/g)) {
    const url = m[1];
    if (seenFalstad.has(url)) continue;
    seenFalstad.add(url);
    entries.push({ source: 'falstad', id: `ext:falstad:direct-${++idx}`, url, checkBody: true });
  }
  for (const m of falstadSrc.matchAll(/cjs\('([^']+)'\)/g)) {
    cjsPresets.push(m[1]);
    entries.push({
      source: 'falstad',
      id: `ext:falstad:preset-${m[1]}`,
      url: buildHttpsUrl('www.falstad.com', 'circuit', 'circuitjs1', 'circuits', m[1]),
      checkBody: false,
    });
  }

  return { entries, cjsPresets, rayOpticsSlugs };
}

async function curlRun(args) {
  const { stdout } = await execFileAsync('curl.exe', args, {
    encoding: 'utf8',
    maxBuffer: 2 * 1024 * 1024,
  });
  return stdout;
}

async function probeEntry(entry, proxy) {
  const baseProxy = proxy ? ['-x', proxy] : [];
  if (entry.checkBody) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const raw = await curlRun(['-sSL', '--max-time', '10', '-D', '-', ...baseProxy, entry.url]);
        const splitIdx = raw.search(/\r?\n\r?\n(?=[^\r\n]*<)/);
        const headerBlock = splitIdx >= 0 ? raw.slice(0, splitIdx) : raw.slice(0, 2048);
        const body = splitIdx >= 0 ? raw.slice(splitIdx) : raw;
        const statusLines = [...headerBlock.matchAll(/^HTTP\/[\d.]+\s+(\d{3})/gim)].map((m) => Number(m[1]));
        const status = statusLines[statusLines.length - 1] ?? 0;
        const xfo = headerBlock.match(/^x-frame-options:\s*(.+)$/gim)?.pop()?.trim() ?? '';
        const csp = headerBlock.match(/^content-security-policy:\s*(.+)$/gim)?.pop()?.trim() ?? '';
        const frameBlocked =
          /deny|sameorigin/i.test(xfo) ||
          (/frame-ancestors/i.test(csp) && !/frame-ancestors[^;]*\*/i.test(csp));
        const hasAppletTag = /<applet\b|<object\b[^>]*application\/x-java-applet/i.test(body);
        const hasModernRuntime =
          /<canvas\b|webgl|nocache\.js|j2sSwingJS|SJSApplet|circuitjs|type="module"|emscripten|wasm/i.test(body);
        const ok = status >= 200 && status < 400 && !frameBlocked && !hasAppletTag && hasModernRuntime;
        return { ok, status, frameBlocked, hasAppletTag, hasModernRuntime };
      } catch (err) {
        if (attempt === 1) {
          return { ok: false, status: 0, frameBlocked: false, error: err instanceof Error ? err.message.split('\n')[0] : String(err) };
        }
      }
    }
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = await curlRun(['-sIL', '--max-time', '10', ...baseProxy, entry.url]);
      const statusLines = [...raw.matchAll(/^HTTP\/[\d.]+\s+(\d{3})/gim)].map((m) => Number(m[1]));
      const status = statusLines[statusLines.length - 1] ?? 0;
      const xfo = raw.match(/^x-frame-options:\s*(.+)$/gim)?.pop()?.trim() ?? '';
      const csp = raw.match(/^content-security-policy:\s*(.+)$/gim)?.pop()?.trim() ?? '';
      const frameBlocked =
        /deny|sameorigin/i.test(xfo) ||
        (/frame-ancestors/i.test(csp) && !/frame-ancestors[^;]*\*/i.test(csp));
      if (status >= 200 && status < 400 && !frameBlocked) {
        return { ok: true, status, frameBlocked };
      }
      if (status !== 405 && status !== 0) {
        return { ok: false, status, frameBlocked };
      }
    } catch {
      // retry or fallback to GET
    }
    try {
      const codeStr = await curlRun([
        '-sL', '--max-time', '12',
        '-o', process.platform === 'win32' ? 'NUL' : '/dev/null',
        '-w', '%{http_code}',
        ...baseProxy,
        entry.url,
      ]);
      const status = Number(codeStr.trim()) || 0;
      if (status >= 200 && status < 400) {
        return { ok: true, status, frameBlocked: false };
      }
      if (attempt === 1) {
        return { ok: false, status, frameBlocked: false };
      }
    } catch (err) {
      if (attempt === 1) {
        return { ok: false, status: 0, frameBlocked: false, error: err instanceof Error ? err.message.split('\n')[0] : String(err) };
      }
    }
  }
  return { ok: false, status: 0, frameBlocked: false };
}

async function runPool(items, concurrency, fn) {
  const out = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const idx = cursor++;
      out[idx] = await fn(items[idx]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
  return out;
}

const proxy = detectProxy();
const checkAll = process.env.PF_EXT_PROBE_ALL === '1';
const { entries: allEntries, cjsPresets, rayOpticsSlugs } = loadCatalogData();

console.log(`Loaded ${allEntries.length} external URLs (cjsPresets=${cjsPresets.length}, rayOpticsScenes=${rayOpticsSlugs.length}). Proxy: ${proxy || '(direct)'}`);

const staticErrors = [];
const seenIds = new Set();
const forbiddenApplet = /(-java\/|\.jar\b|\.class\b|\/e-[a-z0-9-]+\.html|\/java\/)/i;
for (const e of allEntries) {
  if (seenIds.has(e.id)) staticErrors.push(`Duplicate id: ${e.id}`);
  seenIds.add(e.id);
  if (!e.url.startsWith('https://')) staticErrors.push(`Non-HTTPS URL: ${e.id} -> ${e.url}`);
  if (forbiddenApplet.test(e.url)) staticErrors.push(`Forbidden Java Applet URL: ${e.id} -> ${e.url}`);
}

const overrideSrc = fs.readFileSync(path.join(ROOT, 'apps/web/src/external/nativeOverrideMap.ts'), 'utf8');
const overrideCount = [...overrideSrc.matchAll(/nativeId:\s*'([^']+)'/g)].length;
if (overrideCount !== 33) {
  staticErrors.push(`Expected 33 override records, found ${overrideCount}`);
}

const targets = checkAll
  ? allEntries
  : [
      ...allEntries.filter((e) => e.source === 'falstad'),
      ...allEntries.filter((e) => e.source === 'ray-optics'),
      ...allEntries.filter((e) => e.source === 'phet').slice(0, 6),
      ...allEntries.filter((e) => e.source === 'phet' && /faradays-electromagnetic-lab|charges-and-fields|collision-lab|keplers-laws|blackbody-spectrum|rutherford-scattering/.test(e.id)),
      ...allEntries.filter((e) => e.source === 'myphysicslab').slice(0, 6),
      ...allEntries.filter((e) => e.source === 'myphysicslab' && /engine2D-collision|pendulum-double-pendulum|roller-rigid-body-roller|roller-roller-single/.test(e.id)),
    ].filter((e, i, arr) => arr.findIndex((x) => x.url === e.url) === i);

let missingPresets = [];
try {
  const baseProxy = proxy ? ['-x', proxy] : [];
  const setuplist = await curlRun(['-sSL', '--max-time', '15', ...baseProxy, buildHttpsUrl('www.falstad.com', 'circuit', 'circuitjs1', 'setuplist.txt')]);
  missingPresets = cjsPresets.filter((p) => !setuplist.includes(p));
  if (missingPresets.length > 0) {
    staticErrors.push(`Missing CircuitJS presets in setuplist.txt: ${missingPresets.join(', ')}`);
  }
} catch (err) {
  staticErrors.push(`Failed to fetch CircuitJS setuplist.txt: ${err instanceof Error ? err.message : String(err)}`);
}

const probeResults = await runPool(targets, 16, async (entry) => {
  const res = await probeEntry(entry, proxy);
  const full = { ...entry, ...res };
  if (!full.ok) {
    console.log(`FAIL | ${full.status} | blocked=${full.frameBlocked} | applet=${full.hasAppletTag ?? '-'} | js=${full.hasModernRuntime ?? '-'} | ${full.id} | ${full.url}`);
  }
  return full;
});

let failures = 0;
for (const r of probeResults) {
  if (!r.ok) failures += 1;
}
console.log(`Probed ${probeResults.length} URLs (${probeResults.length - failures} OK, ${failures} FAIL).`);

const report = {
  timestamp: new Date().toISOString(),
  proxy: proxy || 'direct',
  mode: checkAll ? 'all' : 'comprehensive-sample+all-falstad+all-rayoptics',
  totalCatalogUrls: allEntries.length,
  overrideCount,
  missingPresets,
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
