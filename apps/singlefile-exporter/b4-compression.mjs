import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { gzipSync, gunzipSync } from 'node:zlib';

const require = createRequire(import.meta.url);
const wasmHeader = Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]);
const decoderId = 'virtual:physforge-b4-gunzip';

// Match the pinned upstream initializer, never rewrite arbitrary generated identifiers.
export function compressRapierInitializer(code) {
  const pattern = /module_or_path:([A-Za-z_$][\w$]*)\.toByteArray\("(AGFzbQEA[A-Za-z0-9+/=]{10000,})"\)\.buffer/g;
  const matches = [...code.matchAll(pattern)];
  if (matches.length !== 1 || code.includes('__pfB4Gunzip')) {
    throw new Error('Unexpected Rapier initializer; review B4 compression for upstream changes');
  }
  const [, decoder, base64] = matches[0];
  const wasm = Buffer.from(base64, 'base64');
  const compressed = gzipSync(wasm, { level: 9 });
  if (!wasm.subarray(0, 8).equals(wasmHeader) ||
      wasm.toString('base64') !== base64 ||
      !gunzipSync(compressed).equals(wasm)) {
    throw new Error('B4 WASM byte roundtrip failed');
  }
  return `import { gunzipSync as __pfB4Gunzip } from '${decoderId}';\n` +
    code.replace(matches[0][0], `module_or_path:__pfB4Gunzip(${decoder}.toByteArray("${compressed.toString('base64')}")).buffer`);
}

export function b4CompressionPlugin() {
  const packageDir = path.dirname(require.resolve('fflate/package.json'));
  const pkg = JSON.parse(fs.readFileSync(path.join(packageDir, 'package.json'), 'utf8'));
  if (pkg.version !== '0.8.3' || pkg.license !== 'MIT') {
    throw new Error('Unexpected B4 decoder version or license');
  }
  // Resolve from the exporter's direct dependency, not the Rapier package or workspace vault.
  const browserEntry = path.join(packageDir, 'esm/browser.js');
  let transforms = 0;
  return {
    name: 'physforge-b4-compressed-wasm',
    enforce: 'pre',
    resolveId(id) {
      if (id === decoderId) return browserEntry;
    },
    transform(code, id) {
      const normalized = id.replace(/\\/g, '/');
      if (!normalized.endsWith('/@dimforge/rapier2d-compat/dist/rapier.mjs')) return null;
      const rapierPackage = JSON.parse(fs.readFileSync(path.resolve(path.dirname(id), '../package.json'), 'utf8'));
      if (rapierPackage.version !== '0.21.0' || ++transforms !== 1) {
        this.error('Unexpected Rapier version or duplicate B4 transform');
      }
      return { code: compressRapierInitializer(code), map: null };
    },
    generateBundle() {
      if (transforms !== 1) this.error('B4 requires exactly one Rapier compression transform');
    }
  };
}

// Vite/Tailwind can inline imported CSS before a source transform runs. Reduce only
// canonical KaTeX font-source lists in the resulting B4 HTML, retaining every descriptor.
export function reduceB4FontFallbacks(html) {
  let count = 0;
  const families = new Set();
  const result = html.replace(/@font-face\{[^}]+\}/g, face => {
    const family = /font-family:([^;]+)/.exec(face)?.[1];
    if (!family?.startsWith('KaTeX_')) return face;
    const pattern = /src:url\(data:font\/woff2;base64,([A-Za-z0-9+/=]+)\)format\("woff2"\),url\(data:font\/woff;base64,([A-Za-z0-9+/=]+)\)format\("woff"\),url\(data:font\/ttf;base64,([A-Za-z0-9+/=]+)\)format\("truetype"\)/;
    const match = pattern.exec(face);
    if (!match || Buffer.from(match[1], 'base64').subarray(0, 4).toString() !== 'wOF2') {
      throw new Error('Unexpected KaTeX fallback structure in B4 export');
    }
    count++;
    families.add(family);
    return face.replace(match[0], `src:url(data:font/woff2;base64,${match[1]})format("woff2")`);
  });
  if (count !== 20 || families.size < 10) throw new Error('Unexpected KaTeX face inventory in B4 export');
  return result;
}

export function finalizeB4Html(html) {
  const packageDir = path.dirname(require.resolve('fflate/package.json'));
  const license = fs.readFileSync(path.join(packageDir, 'LICENSE'), 'utf8');
  if (license.includes('--') || !license.includes('MIT License')) throw new Error('Unexpected decoder license text');
  return reduceB4FontFallbacks(html) + '\n<!-- fflate 0.8.3 (MIT)\n' + license + '\n-->\n';
}
