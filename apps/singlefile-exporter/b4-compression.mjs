import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { gzipSync, gunzipSync } from 'node:zlib';

const require = createRequire(import.meta.url);
const wasmHeader = Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]);
const decoderId = 'virtual:physforge-b4-gunzip';

// Printable ASCII with no quotes, backslash, markup delimiters, or template
// interpolation. Every encoded character stays one byte in minified HTML.
const __pfB4Alphabet85 = '!#%()*+,-.0123456789:;=?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_abcdefghijklmnopqrstuvwxyz{|}~';

export function encodeB4Radix85(bytes) {
  const groups = new Array(Math.ceil(bytes.length / 4));
  for (let i = 0; i < bytes.length; i += 4) {
    let value = bytes[i] * 0x1000000 + (bytes[i + 1] ?? 0) * 0x10000 +
      (bytes[i + 2] ?? 0) * 0x100 + (bytes[i + 3] ?? 0);
    let group = '';
    for (let digit = 0; digit < 5; digit++) {
      group = __pfB4Alphabet85[value % 85] + group;
      value = Math.floor(value / 85);
    }
    groups[i / 4] = group;
  }
  return groups.join('');
}

// This same implementation is emitted into the B4-only module, without a
// second decoder, a platform text decoder, or an external browser resource.
function __pfB4Decode85(encoded, byteLength) {
  if (typeof encoded !== 'string' || !Number.isSafeInteger(byteLength) || byteLength < 0 ||
      encoded.length !== 5 * Math.ceil(byteLength / 4)) {
    throw new Error('Invalid B4 radix85 length');
  }
  const digits = new Int8Array(128).fill(-1);
  for (let i = 0; i < __pfB4Alphabet85.length; i++) digits[__pfB4Alphabet85.charCodeAt(i)] = i;
  const bytes = new Uint8Array(byteLength);
  let written = 0;
  for (let i = 0; i < encoded.length; i += 5) {
    let value = 0;
    for (let j = 0; j < 5; j++) {
      const digit = digits[encoded.charCodeAt(i + j)];
      if (!(digit >= 0)) throw new Error('Invalid B4 radix85 digit');
      value = value * 85 + digit;
    }
    if (value > 0xffffffff) throw new Error('B4 radix85 group exceeds 32 bits');
    const count = Math.min(4, byteLength - written);
    if (count < 4 && value % (2 ** (8 * (4 - count))) !== 0) {
      throw new Error('Non-canonical B4 radix85 tail');
    }
    for (let j = 0; j < count; j++) bytes[written++] = value >>> (24 - 8 * j);
  }
  return bytes;
}

// Match the pinned upstream initializer, never rewrite arbitrary generated identifiers.
export function compressRapierInitializer(code) {
  const pattern = /module_or_path:([A-Za-z_$][\w$]*)\.toByteArray\("(AGFzbQEA[A-Za-z0-9+/=]{10000,})"\)\.buffer/g;
  const matches = [...code.matchAll(pattern)];
  if (matches.length !== 1 || ['__pfB4Gunzip', '__pfB4Alphabet85', '__pfB4Decode85'].some(name => code.includes(name))) {
    throw new Error('Unexpected Rapier initializer; review B4 compression for upstream changes');
  }
  const [, , base64] = matches[0];
  const wasm = Buffer.from(base64, 'base64');
  const compressed = gzipSync(wasm, { level: 9 });
  if (!wasm.subarray(0, 8).equals(wasmHeader) ||
      wasm.toString('base64') !== base64 ||
      !gunzipSync(compressed).equals(wasm)) {
    throw new Error('B4 WASM byte roundtrip failed');
  }
  const encoded = encodeB4Radix85(compressed);
  if (!Buffer.from(__pfB4Decode85(encoded, compressed.length)).equals(compressed)) {
    throw new Error('B4 radix85 byte roundtrip failed');
  }
  return `import { gunzipSync as __pfB4Gunzip } from '${decoderId}';\n` +
    `const __pfB4Alphabet85 = ${JSON.stringify(__pfB4Alphabet85)};\n${__pfB4Decode85.toString()}\n` +
    code.replace(matches[0][0], `module_or_path:__pfB4Gunzip(__pfB4Decode85("${encoded}",${compressed.length})).buffer`);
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


/** Keep every KaTeX face and exact WOFF2 byte. The B4-only HTML encoding
 * uses the existing radix85 codec to avoid base64 expansion; reconstruct
 * the original CSS synchronously before the deferred application module.
 * No font is removed, no external URL or second network dependency. */
export function packB4KatexWoff2(html) {
  const faces = [];
  let katexCount = 0;
  let b4StandaloneHanCount = 0;
  const families = new Set();
  const stripped = html.replace(/@font-face\{[^}]+\}/g, face => {
    const family = /font-family:([^;]+)/.exec(face)?.[1];
    const isKatex = family?.startsWith('KaTeX_') ?? false;
    const isB4StandaloneHan = family?.replaceAll('"', '') === 'PhysForge B4 Standalone Han';
    if (!isKatex && !isB4StandaloneHan) return face;

    // Every packed face retains its complete CSS descriptors and exact WOFF2 bytes.
    const pattern = /data:font\/woff2;base64,([A-Za-z0-9+/=]+)/;
    const match = pattern.exec(face);
    if (!match || (isKatex && face.includes('data:font/woff;')) ||
        (isKatex && face.includes('data:font/ttf;')) ||
        (isB4StandaloneHan && (face.includes('data:font/woff;') || face.includes('data:font/ttf;')))) {
      throw new Error('Unexpected B4 WOFF2 face structure');
    }
    if (isKatex) {
      katexCount++;
      families.add(family);
    } else {
      b4StandaloneHanCount++;
      if (b4StandaloneHanCount > 1) throw new Error('Duplicate B4 standalone Han face');
    }

    const bytes = Buffer.from(match[1], 'base64');
    if (bytes.toString('base64') !== match[1] || bytes.subarray(0, 4).toString('ascii') !== 'wOF2') {
      throw new Error('Invalid canonical B4 WOFF2 payload');
    }
    const encoded = encodeB4Radix85(bytes);
    if (!Buffer.from(__pfB4Decode85(encoded, bytes.length)).equals(bytes)) {
      throw new Error('B4 WOFF2 byte roundtrip failed');
    }
    const start = match.index + 'data:font/woff2;base64,'.length;
    faces.push([face.slice(0, start), encoded, bytes.length, face.slice(start + match[1].length)]);
    return '';
  });
  if (katexCount !== 20 || families.size < 10 || b4StandaloneHanCount > 1) {
    throw new Error('Unexpected B4 font inventory');
  }
  const hasB4StandaloneHanStyle = html.includes('<style id="pf-b4-standalone-han-style">');
  if (hasB4StandaloneHanStyle !== (b4StandaloneHanCount === 1)) {
    throw new Error('B4 standalone Han style/face inventory mismatch');
  }
  const data = JSON.stringify(faces);
  if (/<\/script/i.test(data) || stripped.includes('pf-b4-katex-woff2-style')) {
    throw new Error('Unsafe or duplicate B4 packed font payload');
  }
  const head = stripped.split('</head>');
  if (head.length !== 2) throw new Error('Expected one generated B4 head');
  // Use bounded chunks for String.fromCharCode. Original WOFF2 bytes and every CSS descriptor
  // are recovered synchronously before the deferred application module and first paint.
  const script = '<script>(function(){const __pfB4Alphabet85=' +
    JSON.stringify(__pfB4Alphabet85) + ';\n' + __pfB4Decode85.toString() +
    '\nconst rows=' + data + ';\n' +
    'const css=rows.map(([a,b,n,z])=>{const bytes=__pfB4Decode85(b,n);let bin="";for(let i=0;i<bytes.length;i+=16384)bin+=String.fromCharCode(...bytes.subarray(i,i+16384));return a+btoa(bin)+z}).join("");' +
    'const el=document.createElement("style");el.id="pf-b4-katex-woff2-style";el.textContent=css;document.head.appendChild(el);})();</script>';
  const result = head[0] + script + '</head>' + head[1];
  if (Buffer.byteLength(result) >= Buffer.byteLength(html)) {
    throw new Error('B4 lossless WOFF2 packaging did not reduce size');
  }
  return result;
}

export function finalizeB4Html(html) {
  const packageDir = path.dirname(require.resolve('fflate/package.json'));
  const license = fs.readFileSync(path.join(packageDir, 'LICENSE'), 'utf8');
  if (license.includes('--') || !license.includes('MIT License')) throw new Error('Unexpected decoder license text');
  return packB4KatexWoff2(reduceB4FontFallbacks(html)) + '\n<!-- fflate 0.8.3 (MIT)\n' + license + '\n-->\n';
}
