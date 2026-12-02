import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  compressRapierInitializer,
  reduceB4FontFallbacks,
} from '../apps/singlefile-exporter/b4-compression.mjs';

const wasmBytes = Buffer.concat([
  Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]),
  Buffer.alloc(12_000, 42),
]);
const initializer = `init({module_or_path:decoder.toByteArray("${wasmBytes.toString('base64')}").buffer})`;
const woff2 = Buffer.from('wOF2fixture').toString('base64');
const woff = Buffer.from('wOFFfixture').toString('base64');
const ttf = Buffer.from('ttf-fixture').toString('base64');
const source = `src:url(data:font/woff2;base64,${woff2})format("woff2"),url(data:font/woff;base64,${woff})format("woff"),url(data:font/ttf;base64,${ttf})format("truetype")`;
const face = (index: number) =>
  `@font-face{font-family:KaTeX_Fixture${index};font-style:normal;font-weight:400;font-display:swap;${source}}`;
const unrelated = '@font-face{font-family:Other;src:url(other.woff)}';
const fixture = Array.from({ length: 20 }, (_, i) => face(i)).join('') + unrelated;

describe('B4 singlefile compression boundary', () => {
  it('preserves the exact WASM bytes and uses the original upstream decoder', () => {
    const result = compressRapierInitializer(initializer);
    expect(result).toContain("import { gunzipSync as __pfB4Gunzip } from 'virtual:physforge-b4-gunzip'");
    const compressed = /__pfB4Gunzip\(decoder\.toByteArray\("([A-Za-z0-9+/=]+)"\)\)\.buffer/.exec(result)?.[1];
    expect(compressed).toBeDefined();
    expect(gunzipSync(Buffer.from(compressed!, 'base64'))).toEqual(wasmBytes);
  });

  it('rejects absent, duplicated or already rewritten initializer shapes', () => {
    expect(() => compressRapierInitializer('init({})')).toThrow('Unexpected Rapier initializer');
    expect(() => compressRapierInitializer(initializer + initializer)).toThrow('Unexpected Rapier initializer');
    expect(() => compressRapierInitializer(initializer + '__pfB4Gunzip')).toThrow('Unexpected Rapier initializer');
  });

  it('removes only redundant KaTeX font alternatives, retaining the descriptors and WOFF2 bytes', () => {
    const result = reduceB4FontFallbacks(fixture);
    expect(result).toBe(fixture.replaceAll(source, `src:url(data:font/woff2;base64,${woff2})format("woff2")`));
    expect(result.endsWith(unrelated)).toBe(true);
  });

  it('fails closed for missing or malformed KaTeX faces', () => {
    expect(() => reduceB4FontFallbacks(fixture.replace(face(0), ''))).toThrow('Unexpected KaTeX face inventory');
    expect(() => reduceB4FontFallbacks(fixture.replace(woff2, 'AAAA'))).toThrow('Unexpected KaTeX fallback structure');
    expect(() => reduceB4FontFallbacks(fixture.replace('format("truetype")', 'format("other")'))).toThrow('Unexpected KaTeX fallback structure');
  });
});
