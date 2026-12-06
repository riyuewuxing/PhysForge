import { runInNewContext } from 'node:vm';
import { gzipSync, gunzipSync } from 'node:zlib';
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

const fflateImport = "import { gunzipSync as __pfB4Gunzip } from 'virtual:physforge-b4-gunzip';\n";
const runEmitted = (transformed: string, expression = '') => {
  expect(transformed.startsWith(fflateImport)).toBe(true);
  return runInNewContext(transformed.slice(fflateImport.length) + ';\n' + expression, {
    __pfB4Gunzip: (incoming: Uint8Array) => Uint8Array.from(gunzipSync(incoming)),
    init: ({ module_or_path }: { module_or_path: ArrayBuffer }) => Buffer.from(module_or_path),
  });
};

describe('B4 singlefile compression boundary', () => {
  it('preserves the exact gzip and WASM bytes with printable, fixed-width B4 transport', () => {
    const result = compressRapierInitializer(initializer);
    const match = /__pfB4Gunzip\(__pfB4Decode85\("([^"]+)",(\d+)\)\)\.buffer/.exec(result);
    expect(match).not.toBeNull();
    const [, encoded, count] = match ?? [];
    if (encoded === undefined || count === undefined) throw Error('missing encoded gzip bytes or exact byte count');
    const expectedGzip = gzipSync(wasmBytes, { level: 9 });
    expect(Number(count)).toBe(expectedGzip.length);
    expect(Buffer.byteLength(encoded)).toBe(5 * Math.ceil(expectedGzip.length / 4));
    expect(result).not.toContain('module_or_path:decoder.toByteArray');
    expect(runEmitted(result)).toEqual(wasmBytes);
    const actual = runEmitted(result, '\n__pfB4Decode85(' + JSON.stringify(encoded) + ',' + count + ')');
    expect(Buffer.from(actual)).toEqual(expectedGzip);
  });

  it('uses 85 distinct statically delimiter-safe bytes and decodes every tail length', () => {
    const result = compressRapierInitializer(initializer);
    const { alphabet, decode } = runEmitted(result, '\n({alphabet:__pfB4Alphabet85,decode:__pfB4Decode85})') as {
      alphabet: string;
      decode: (text: string, byteLength: number) => Uint8Array;
    };
    expect(new Set(alphabet).size).toBe(85);
    expect(alphabet).toMatch(/^[\x21-\x7e]{85}$/);
    const excluded = String.fromCharCode(34, 39, 92, 60, 62, 96, 38, 47, 36);
    expect([...excluded].some(c => alphabet.includes(c))).toBe(false);

    // Distinct BigInt reference, not the production encoder, for known padded groups.
    const packGroup = (group: Uint8Array) => {
      const n = BigInt('0x' + Buffer.from(group).toString('hex').padEnd(8, '0'));
      return [4n, 3n, 2n, 1n, 0n].map(power => alphabet[Number(n / 85n ** power % 85n)]).join('');
    };
    const duplicate = Uint8Array.from([0, 255, 128, 42, 255, 255, 255, 255, 37, 9, 72, 255]);
    for (let size = 0; size <= duplicate.length; size++) {
      const bytes = duplicate.subarray(0, size);
      let encoded = '';
      for (let i = 0; i < size; i += 4) encoded += packGroup(bytes.subarray(i, i + 4));
      expect(Buffer.from(decode(encoded, size))).toEqual(Buffer.from(bytes));
    }
    const first = alphabet.charAt(0), last = alphabet.charAt(84);
    expect(first).toHaveLength(1);
    expect(last).toHaveLength(1);
    expect(() => decode(first.repeat(4), 4)).toThrow('Invalid B4 radix85 length');
    expect(() => decode('', -1)).toThrow('Invalid B4 radix85 length');
    expect(() => decode(first.repeat(4) + '中', 4)).toThrow('Invalid B4 radix85 digit');
    expect(() => decode(first.repeat(4) + ' ', 4)).toThrow('Invalid B4 radix85 digit');
    expect(() => decode(last.repeat(5), 4)).toThrow('B4 radix85 group exceeds 32 bits');
    const nonzeroTail = packGroup(Uint8Array.of(0, 0, 0, 1));
    for (const size of [1, 2, 3]) expect(() => decode(nonzeroTail, size)).toThrow('Non-canonical B4 radix85 tail');
  });

  it('rejects absent, duplicated or already rewritten initializer shapes', () => {
    expect(() => compressRapierInitializer('init({})')).toThrow('Unexpected Rapier initializer');
    expect(() => compressRapierInitializer(initializer + initializer)).toThrow('Unexpected Rapier initializer');
    for (const name of ['__pfB4Gunzip', '__pfB4Decode85', '__pfB4Alphabet85']) {
      expect(() => compressRapierInitializer(initializer + name)).toThrow('Unexpected Rapier initializer');
    }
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
