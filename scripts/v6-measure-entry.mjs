import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const distDir = path.resolve(process.cwd(), 'apps/web/dist');
const baseArg = process.argv[2] ?? '/';
const html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
const preloads = [...html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="([^"]+)"/g)].map((m) => m[1]);

const measure = (href) => {
  const rel = href.startsWith(baseArg) ? href.slice(baseArg.length) : href.replace(/^\//, '');
  const file = path.join(distDir, rel);
  const buf = fs.readFileSync(file);
  return { href, rawKB: +(buf.length / 1024).toFixed(1), gzBytes: zlib.gzipSync(buf).length, gzKB: +(zlib.gzipSync(buf).length / 1024).toFixed(1) };
};

const entry = scripts.map(measure);
const preload = preloads.map(measure);
const entryGzBytes = entry.reduce((s, x) => s + x.gzBytes, 0);
const totalGzBytes = entryGzBytes + preload.reduce((s, x) => s + x.gzBytes, 0);

console.log(JSON.stringify({
  base: baseArg,
  entry,
  preloadCount: preload.length,
  entryGzKB: +(entryGzBytes / 1024).toFixed(1),
  totalInitialJsGzKB: +(totalGzBytes / 1024).toFixed(1),
  under350KiB: entryGzBytes < 350 * 1024,
}, null, 2));

if (entryGzBytes >= 350 * 1024) {
  process.exitCode = 1;
}
