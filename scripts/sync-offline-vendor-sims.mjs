// Offline classroom mirror downloader for PhysForge V5 external simulations.
// Usage:
//   pnpm sync:offline-sims [--source=phet] [--limit=N] [--ids=slug1,slug2] [--dry-run]
// Downloads single-file HTML5 simulations into apps/web/public/vendor-sims/<source>/<slug>.html
// and generates apps/web/public/vendor-sims/manifest.json for zero-latency offline loading.
import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');
const VENDOR_DIR = path.resolve(ROOT, 'apps/web/public/vendor-sims');
const MANIFEST_PATH = path.join(VENDOR_DIR, 'manifest.json');

const args = process.argv.slice(2);
const sourceArg = args.find((a) => a.startsWith('--source='))?.slice('--source='.length) ?? 'phet';
const limitRaw = args.find((a) => a.startsWith('--limit='))?.slice('--limit='.length);
const limit = limitRaw ? Math.max(0, Number(limitRaw) || 0) : Infinity;
const idsArg = args.find((a) => a.startsWith('--ids='))?.slice('--ids='.length);
const filterIds = idsArg ? new Set(idsArg.split(',').map((s) => s.trim()).filter(Boolean)) : null;
const dryRun = args.includes('--dry-run');
const concurrency = 10;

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
      // direct
    }
  }
  return '';
}

function collectTargets() {
  const list = [];
  if (sourceArg === 'all' || sourceArg === 'phet') {
    const phetSrc = fs.readFileSync(path.join(ROOT, 'apps/web/src/external/phetCatalog.ts'), 'utf8');
    for (const m of phetSrc.matchAll(/^\s{4}id:\s*'([a-z0-9-]+)'/gm)) {
      const slug = m[1];
      list.push({
        id: `ext:phet:${slug}`,
        source: 'phet',
        slug,
        url: `https://phet.colorado.edu/sims/html/${slug}/latest/${slug}_zh_CN.html`,
        relPath: `vendor-sims/phet/${slug}.html`,
      });
    }
  }
  if (sourceArg === 'all' || sourceArg === 'myphysicslab') {
    const mplSrc = fs.readFileSync(path.join(ROOT, 'apps/web/src/external/myPhysicsLabCatalog.ts'), 'utf8');
    for (const m of mplSrc.matchAll(/slug:\s*'([^']+)',\s*path:\s*'([^']+)'/g)) {
      const slug = m[1];
      list.push({
        id: `ext:myphysicslab:${slug}`,
        source: 'myphysicslab',
        slug,
        url: `https://www.myphysicslab.com/${m[2]}`,
        relPath: `vendor-sims/myphysicslab/${slug}.html`,
      });
    }
  }
  if (sourceArg === 'all' || sourceArg === 'ray-optics') {
    list.push({
      id: 'ext:ray-optics:sandbox',
      source: 'ray-optics',
      slug: 'sandbox',
      url: 'https://phydemo.app/ray-optics/simulator/?zh-CN',
      relPath: 'vendor-sims/ray-optics/sandbox.html',
    });
  }
  if (sourceArg === 'all' || sourceArg === 'falstad') {
    list.push({
      id: 'ext:falstad:circuit-workbench',
      source: 'falstad',
      slug: 'circuit-workbench',
      url: 'https://www.falstad.com/circuit/circuitjs.html',
      relPath: 'vendor-sims/falstad/circuit-workbench.html',
    });
  }

  let filtered = filterIds
    ? list.filter((item) => filterIds.has(item.id) || filterIds.has(item.slug))
    : list;
  if (Number.isFinite(limit)) {
    filtered = filtered.slice(0, limit);
  }
  return filtered;
}

async function downloadOne(item, proxy) {
  const outPath = path.resolve(ROOT, 'apps/web/public', item.relPath);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const proxyArgs = proxy ? ['-x', proxy] : [];
  await execFileAsync('curl.exe', ['-fsSL', '--max-time', '45', ...proxyArgs, '-o', outPath, item.url], {
    maxBuffer: 4 * 1024 * 1024,
  });
  const stat = fs.statSync(outPath);
  if (stat.size < 256) {
    fs.unlinkSync(outPath);
    throw new Error(`Downloaded file too small (${stat.size} bytes)`);
  }
  return { id: item.id, source: item.source, relPath: item.relPath, bytes: stat.size };
}

async function main() {
  const proxy = detectProxy();
  const targets = collectTargets();
  console.log(
    `[sync-offline-sims] source=${sourceArg} targets=${targets.length} dryRun=${dryRun} proxy=${proxy || '(direct)'}`
  );

  if (targets.length === 0) {
    console.log('[sync-offline-sims] No matching simulation targets.');
    return;
  }

  if (dryRun) {
    for (const t of targets) {
      console.log(`DRY-RUN | ${t.id} | ${t.url} -> apps/web/public/${t.relPath}`);
    }
    console.log(`[sync-offline-sims] Dry-run OK (${targets.length} targets verified, zero files written).`);
    return;
  }

  const manifest = fs.existsSync(MANIFEST_PATH)
    ? JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'))
    : { version: 1, updatedAt: '', entries: {} };
  manifest.entries = manifest.entries && typeof manifest.entries === 'object' ? manifest.entries : {};

  let cursor = 0;
  let okCount = 0;
  let failCount = 0;

  async function worker() {
    while (cursor < targets.length) {
      const idx = cursor++;
      const item = targets[idx];
      try {
        const res = await downloadOne(item, proxy);
        manifest.entries[res.id] = {
          path: res.relPath,
          source: res.source,
          bytes: res.bytes,
        };
        okCount++;
        console.log(`OK | ${res.id} | ${(res.bytes / 1024).toFixed(1)} KiB`);
      } catch (err) {
        failCount++;
        console.error(`FAIL | ${item.id} | ${err instanceof Error ? err.message.split('\n')[0] : String(err)}`);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, targets.length) }, () => worker()));
  manifest.version = 1;
  manifest.updatedAt = new Date().toISOString();
  fs.mkdirSync(VENDOR_DIR, { recursive: true });
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n');
  console.log(`[sync-offline-sims] Done: ${okCount} OK, ${failCount} failed. Manifest: ${MANIFEST_PATH}`);
  if (okCount === 0 && failCount > 0) process.exitCode = 1;
}

main();
